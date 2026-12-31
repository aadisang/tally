import { useMutation } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { decimalAmount, localDate, parseAmount } from "../../lib/money";
import { useSubmit } from "../../lib/use-submit";
import { Button, Card, Field, Heading, Label, Notice, Page } from "../ui";
import { space } from "../../config/layout";
import { maxLength } from "../../config/limits";

type Summary = FunctionReturnType<typeof api.ledgers.summary>;
type Input = Extract<
  FunctionArgs<typeof api.entries.create>["input"],
  { kind: "expense" | "payment" }
>;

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
}: {
  summary: Summary;
  kind: "expense" | "payment";
  initial?: Doc<"entries">;
}) {
  // Freeze the draft contract. Reactive updates must not reinterpret an amount or overwrite an edit.
  const [base] = useState(initial);
  const [currency] = useState(summary.ledger.currency);
  const [exponent] = useState(summary.ledger.currencyExponent);
  const [description, setDescription] = useState(
    base?.description ?? (kind === "payment" ? "Payment" : ""),
  );
  const [amount, setAmount] = useState(
    base
      ? decimalAmount(base.amountMinor, summary.ledger.currencyExponent)
      : "",
  );
  const [date, setDate] = useState(base?.occurredOn ?? localDate());
  const [note, setNote] = useState(base?.note ?? "");
  const [split, setSplit] = useState<"equal" | "exact">(
    base?.payload.type === "expense" ? base.payload.splitInput.method : "equal",
  );
  const [included, setIncluded] = useState<string[]>(
    base?.payload.type === "expense"
      ? base.payload.beneficiaries.map((row) => row.participantId)
      : summary.participants.map((person) => person._id),
  );
  const [payers, setPayers] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      base?.payload.type === "expense"
        ? base.payload.payers.map((row) => [
            row.participantId,
            decimalAmount(row.amountMinor, summary.ledger.currencyExponent),
          ])
        : [],
    ),
  );
  const [shares, setShares] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      base?.payload.type === "expense"
        ? base.payload.beneficiaries.map((row) => [
            row.participantId,
            decimalAmount(row.amountMinor, summary.ledger.currencyExponent),
          ])
        : [],
    ),
  );
  const [sender, setSender] = useState<Id<"participants">>(
    base?.payload.type === "payment"
      ? base.payload.senderId
      : summary.participants[0]._id,
  );
  const [recipient, setRecipient] = useState<Id<"participants">>(
    base?.payload.type === "payment"
      ? base.payload.recipientId
      : summary.participants[1]._id,
  );
  const [error, setError] = useState<string | null>(null);
  const creation = useSubmit(useMutation(api.entries.create));
  const revision = useSubmit(useMutation(api.entries.revise));
  const intent = base ? revision : creation;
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
        payers,
        included,
        shares,
        split,
      });
      setError(null);
      if (base)
        void revision.submit({
          entryId: base._id,
          expectedRevision: base.revision,
          input,
        });
      else void creation.submit({ ledgerId: summary.ledger._id, input });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Check the entry.");
    }
  }
  return (
    <Page>
      {base && initial?.revision !== base.revision && (
        <Notice message="This entry changed while you were editing. Your draft has been kept; reopen the entry before saving." />
      )}
      <Card>
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          maxLength={maxLength.description}
          editable={!intent.busy}
        />
        <Field
          label={`Amount (${currency})`}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          editable={!intent.busy}
        />
        <Field
          label="Date (YYYY-MM-DD)"
          value={date}
          onChangeText={setDate}
          keyboardType="numbers-and-punctuation"
          editable={!intent.busy}
        />
        <Field
          label="Note"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={maxLength.note}
          editable={!intent.busy}
        />
      </Card>
      {kind === "expense" ? (
        <>
          <Card>
            <Heading>Paid by</Heading>
            <Label secondary>
              Enter each contribution. Leave the others at zero.
            </Label>
            {summary.participants.map((person) => (
              <Field
                key={person._id}
                label={person.displayName}
                value={payers[person._id] ?? ""}
                placeholder="0"
                onChangeText={(value) =>
                  setPayers((current) => ({ ...current, [person._id]: value }))
                }
                keyboardType="decimal-pad"
                editable={!intent.busy}
              />
            ))}
          </Card>
          <Card>
            <Heading>Split</Heading>
            <View style={{ flexDirection: "row", gap: space.lg }}>
              <Button
                title={split === "equal" ? "✓ Equally" : "Equally"}
                onPress={() => setSplit("equal")}
                disabled={intent.busy}
              />
              <Button
                title={split === "exact" ? "✓ Exact amounts" : "Exact amounts"}
                onPress={() => setSplit("exact")}
                disabled={intent.busy}
              />
            </View>
            {summary.participants.map((person) => (
              <View key={person._id} style={{ gap: space.sm }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: space.md,
                  }}
                >
                  <Label>{person.displayName}</Label>
                  <Switch
                    accessibilityLabel={`Include ${person.displayName}`}
                    disabled={intent.busy}
                    value={included.includes(person._id)}
                    onValueChange={(value) =>
                      setIncluded((current) =>
                        value
                          ? [...current, person._id]
                          : current.filter((id) => id !== person._id),
                      )
                    }
                  />
                </View>
                {split === "exact" && included.includes(person._id) && (
                  <Field
                    label={`${person.displayName}'s share`}
                    value={shares[person._id] ?? ""}
                    placeholder="0"
                    onChangeText={(value) =>
                      setShares((current) => ({
                        ...current,
                        [person._id]: value,
                      }))
                    }
                    keyboardType="decimal-pad"
                    editable={!intent.busy}
                  />
                )}
              </View>
            ))}
          </Card>
        </>
      ) : (
        <>
          <Card>
            <Heading>Sent by</Heading>
            {summary.participants.map((person) => (
              <Button
                key={person._id}
                title={`${sender === person._id ? "✓ " : ""}${person.displayName}`}
                onPress={() => setSender(person._id)}
                disabled={intent.busy}
              />
            ))}
          </Card>
          <Card>
            <Heading>Received by</Heading>
            {summary.participants.map((person) => (
              <Button
                key={person._id}
                title={`${recipient === person._id ? "✓ " : ""}${person.displayName}`}
                onPress={() => setRecipient(person._id)}
                disabled={intent.busy}
              />
            ))}
            <Label secondary>
              This records a payment. It does not move money or verify a bank
              transfer.
            </Label>
          </Card>
        </>
      )}
      <Notice message={error || intent.error} />
      <Button
        title={
          intent.busy
            ? "Saving…"
            : base
                ? "Save correction"
                : kind === "payment"
                  ? "Record payment"
                  : "Save expense"
        }
        onPress={save}
        disabled={intent.busy}
      />
    </Page>
  );
}
