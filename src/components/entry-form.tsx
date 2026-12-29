import { useMutation } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { DatePicker, Host, Picker, Text as NativeText } from "@expo/ui/swift-ui";
import {
  datePickerStyle,
  disabled as nativeDisabled,
  labelsHidden,
  pickerStyle,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect, useState } from "react";
import { Switch, TextInput, View } from "react-native";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { fail, select } from "../lib/haptics";
import { decimalAmount, localDate, parseAmount } from "../lib/money";
import { useIntent } from "../lib/use-intent";
import { Avatar, Button, InputRow, Notice, Page, Row, Section, Text, fontFamily } from "./ui";

type Summary = FunctionReturnType<typeof api.ledgers.summary>;
type Input = Extract<
  FunctionArgs<typeof api.entries.execute>["command"]["operation"],
  { type: "create" }
>["input"];

type DraftInput = {
  amount: string;
  exponent: number;
  description: string;
  date: string;
  note: string;
  currency: string;
  kind: "expense" | "payment";
  sender: Id<"participants">;
  recipient: Id<"participants">;
  summary: Summary;
  payers: Record<string, string>;
  included: string[];
  shares: Record<string, string>;
  split: "equal" | "exact";
  category?: string;
};
function buildInput({
  amount,
  exponent,
  description,
  date,
  note,
  currency,
  kind,
  sender,
  recipient,
  summary,
  payers,
  included,
  shares,
  split,
  category,
}: DraftInput): Input {
  const amountMinor = parseAmount(amount, exponent);
  if (!amountMinor || !description.trim())
    throw new Error("Add a description and a positive amount.");
  const common = {
    description,
    occurredOn: date,
    note: note || undefined,
    currency,
    amountMinor,
  };
  let input: Input;
  if (kind === "payment") {
    if (sender === recipient) throw new Error("Choose two different people.");
    input = { ...common, kind, senderId: sender, recipientId: recipient };
  } else {
    const paid = summary.participants
      .map((person) => ({
        participantId: person._id,
        amountMinor: parseAmount(payers[person._id] || "0", exponent),
      }))
      .filter((row) => row.amountMinor > 0);
    if (paid.reduce((sum, row) => sum + row.amountMinor, 0) !== amountMinor)
      throw new Error("Paid amounts must add up to the total.");
    if (!included.length)
      throw new Error("Choose at least one person to split with.");
    const exact = included.map((id) => ({
      participantId: id as Id<"participants">,
      amountMinor: parseAmount(shares[id] || "0", exponent),
    }));
    if (
      split === "exact" &&
      exact.reduce((sum, row) => sum + row.amountMinor, 0) !== amountMinor
    )
      throw new Error("Exact shares must add up to the total.");
    input = {
      ...common,
      kind,
      category: category,
      payers: paid,
      split:
        split === "equal"
          ? {
              method: "equal",
              participantIds: included as Id<"participants">[],
            }
          : { method: "exact", shares: exact },
    };
  }
  return input;
}

export function EntryForm({
  summary,
  kind,
  initial,
  userId,
}: {
  summary: Summary;
  kind: "expense" | "payment";
  initial?: Doc<"entries">;
  userId?: Id<"users">;
}) {
  // Freeze the draft contract. Reactive updates must not reinterpret an amount or overwrite an edit.
  const [base] = useState(initial);
  const [people] = useState(summary.participants);
  const [currency] = useState(summary.ledger.currency);
  const [exponent] = useState(summary.ledger.currencyExponent);
  const expense = base?.payload.type === "expense" ? base.payload : null;
  const payment = base?.payload.type === "payment" ? base.payload : null;
  const me =
    people.find((person) => person.claimedUserId === userId) ?? people[0];
  const [description, setDescription] = useState(
    base?.description ?? (kind === "payment" ? "Payment" : ""),
  );
  const [amount, setAmount] = useState(
    base ? decimalAmount(base.amountMinor, exponent) : "",
  );
  const [date, setDate] = useState(base?.occurredOn ?? localDate());
  const [note, setNote] = useState(base?.note ?? "");
  const [split, setSplit] = useState<"equal" | "exact">(
    expense?.splitInput.method ?? "equal",
  );
  const [included, setIncluded] = useState<string[]>(
    expense
      ? expense.beneficiaries.map((row) => row.participantId)
      : people.map((person) => person._id),
  );
  // One payer covers the whole amount; several each enter their part.
  const [several, setSeveral] = useState((expense?.payers.length ?? 1) > 1);
  const [payer, setPayer] = useState<string>(
    expense?.payers[0]?.participantId ?? me._id,
  );
  const [payers, setPayers] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (expense?.payers ?? []).map((row) => [
        row.participantId,
        decimalAmount(row.amountMinor, exponent),
      ]),
    ),
  );
  const [shares, setShares] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (expense?.beneficiaries ?? []).map((row) => [
        row.participantId,
        decimalAmount(row.amountMinor, exponent),
      ]),
    ),
  );
  const [sender, setSender] = useState<Id<"participants">>(
    payment?.senderId ?? me._id,
  );
  const [recipient, setRecipient] = useState<Id<"participants">>(
    payment?.recipientId ??
      (people.find((person) => person._id !== me._id) ?? me)._id,
  );
  const [error, setError] = useState<string | null>(null);
  const intent = useIntent(useMutation(api.entries.execute));
  const locked = intent.locked;
  useEffect(() => {
    if (intent.result) router.back();
  }, [intent.result]);
  function save() {
    try {
      const input = buildInput({
        amount,
        exponent,
        description,
        date,
        note,
        currency,
        kind,
        sender,
        recipient,
        summary,
        payers: several ? payers : { [payer]: amount },
        // An exact split includes whoever has a share entered.
        included:
          split === "exact"
            ? people
                .map((person) => person._id as string)
                .filter((id) => Number(shares[id]) > 0)
            : included,
        shares,
        split,
        category: base?.category,
      });
      setError(null);
      void intent.submit({
        command: {
          ledgerId: summary.ledger._id,
          operationId: Crypto.randomUUID(),
          commandVersion: 1,
          recoveryEpoch: summary.recoveryEpoch,
          operation: base
            ? {
                type: "revise",
                entryId: base._id,
                expectedRevision: base.revision,
                input,
              }
            : { type: "create", input },
        },
      });
    } catch (failure) {
      fail();
      setError(failure instanceof Error ? failure.message : "Check the entry.");
    }
  }
  const [year, month, day] = date.split("-").map(Number);
  const avatar = (person: (typeof people)[number]) => (
    <Avatar name={person.displayName} seed={person._id} size={32} />
  );
  const choice = (
    selected: string,
    choose: (id: Id<"participants">) => void,
  ) =>
    people.map((person) => (
      <Row
        key={person._id}
        leading={avatar(person)}
        title={person.displayName}
        selected={selected === person._id}
        disabled={locked}
        onPress={() => {
          select();
          choose(person._id);
        }}
      />
    ));
  const amounts = (
    values: Record<string, string>,
    update: (change: (current: Record<string, string>) => Record<string, string>) => void,
  ) =>
    people.map((person) => (
      <InputRow
        key={person._id}
        leading={avatar(person)}
        label={person.displayName}
        value={values[person._id] ?? ""}
        placeholder="0"
        onChangeText={(value) =>
          update((current) => ({ ...current, [person._id]: value }))
        }
        keyboardType="decimal-pad"
        editable={!locked}
      />
    ));
  return (
    <Page>
      {base && initial?.revision !== base.revision && (
        <Notice message="This entry changed while you were editing. Reopen it before saving." />
      )}
      <View className="items-center gap-1 pt-4 pb-2">
        <Text className="text-secondary font-medium text-muted">{currency}</Text>
        <TextInput
          accessibilityLabel="Amount"
          value={amount}
          onChangeText={setAmount}
          placeholder="0"
          keyboardType="decimal-pad"
          autoFocus={!base}
          editable={!locked}
          placeholderTextColorClassName="accent-muted"
          selectionColorClassName="accent-accent"
          className="min-w-24 text-center font-bold text-foreground"
          style={{
            fontFamily,
            fontSize: 64,
            fontVariant: ["tabular-nums"],
          }}
        />
      </View>
      <Section>
        <InputRow
          value={description}
          onChangeText={setDescription}
          placeholder="Description"
          maxLength={500}
          editable={!locked}
        />
        <Row
          title="Date"
          trailing={
            <Host matchContents>
              <DatePicker
                selection={new Date(year, month - 1, day)}
                displayedComponents={["date"]}
                onDateChange={(value) => setDate(localDate(value))}
                modifiers={[
                  datePickerStyle("compact"),
                  labelsHidden(),
                  nativeDisabled(locked),
                ]}
              />
            </Host>
          }
        />
        <InputRow
          value={note}
          onChangeText={setNote}
          placeholder="Note"
          multiline
          maxLength={4000}
          editable={!locked}
        />
      </Section>
      {kind === "expense" ? (
        <>
          <Section
            title="Paid by"
            action={
              <Button
                title={several ? "One Person" : "Several"}
                disabled={locked}
                onPress={() => {
                  select();
                  setSeveral(!several);
                }}
              />
            }
          >
            {several ? amounts(payers, setPayers) : choice(payer, setPayer)}
          </Section>
          <Section title="Split">
            <View className="px-4 py-3">
              <Host style={{ height: 32 }}>
                <Picker
                  selection={split}
                  onSelectionChange={(value: "equal" | "exact") => {
                    select();
                    setSplit(value);
                  }}
                  modifiers={[
                    pickerStyle("segmented"),
                    nativeDisabled(locked),
                  ]}
                >
                  <NativeText modifiers={[tag("equal")]}>Equally</NativeText>
                  <NativeText modifiers={[tag("exact")]}>By Amount</NativeText>
                </Picker>
              </Host>
            </View>
            {split === "exact"
              ? amounts(shares, setShares)
              : people.map((person) => (
                  <Row
                    key={person._id}
                    leading={avatar(person)}
                    title={person.displayName}
                    trailing={
                      <Switch
                        accessibilityLabel={`Include ${person.displayName}`}
                        disabled={locked}
                        value={included.includes(person._id)}
                        onValueChange={(value) =>
                          setIncluded((current) =>
                            value
                              ? [...current, person._id]
                              : current.filter((id) => id !== person._id),
                          )
                        }
                      />
                    }
                  />
                ))}
          </Section>
        </>
      ) : (
        <>
          <Section title="From">{choice(sender, setSender)}</Section>
          <Section title="To">{choice(recipient, setRecipient)}</Section>
        </>
      )}
      <Notice message={error || intent.error} />
      <Button
        title={intent.busy ? "Saving…" : locked ? "Try Again" : "Save"}
        variant="filled"
        onPress={save}
        disabled={intent.busy}
      />
    </Page>
  );
}
