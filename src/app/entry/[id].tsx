import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import * as Crypto from "expo-crypto";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { EntryForm } from "../../components/entry-form";
import { Avatar, Button, Hero, Loading, Notice, Page, Row, Section, Text } from "../../components/ui";
import { warn } from "../../lib/haptics";
import { formatDay, formatMoney } from "../../lib/money";
import { useIntent } from "../../lib/use-intent";

type Change = "void" | "restore" | "acknowledged" | "disputed";
const eventNames: Record<string, string> = {
  entryCreated: "Created",
  entryVoided: "Voided",
  entryRestored: "Restored",
  paymentVerified: "Status Changed",
};

function EntryDetail({ entry }: { entry: Doc<"entries"> }) {
  const summary = useQuery(api.ledgers.summary, { ledgerId: entry.ledgerId });
  const user = useQuery(api.users.me);
  const history = usePaginatedQuery(
    api.history.list,
    { ledgerId: entry.ledgerId, entryId: entry._id },
    { initialNumItems: 20 },
  );
  const [editing, setEditing] = useState(false);
  const [last, setLast] = useState<Change | null>(null);
  const intent = useIntent(useMutation(api.entries.execute));
  if (!summary || !user) return <Loading />;
  const label = (id: Id<"participants">) =>
    summary.participants.find((person) => person._id === id)?.displayName ??
    "Someone";
  const author = (id: Id<"users">) =>
    summary.participants.find((person) => person.claimedUserId === id)
      ?.displayName ?? "Member";
  const money = (value: number) =>
    formatMoney(value, entry.currency, summary.ledger.currencyExponent);
  const active = entry.state === "active";
  const payment = entry.payload.type === "payment" ? entry.payload : null;
  const receivedByMe =
    summary.participants.find((person) => person._id === payment?.recipientId)
      ?.claimedUserId === user.id;
  function change(type: Change) {
    setLast(type);
    void intent.submit({
      command: {
        ledgerId: entry.ledgerId,
        operationId: Crypto.randomUUID(),
        commandVersion: 1,
        recoveryEpoch: summary!.recoveryEpoch,
        operation:
          type === "void" || type === "restore"
            ? { type, entryId: entry._id, expectedRevision: entry.revision }
            : {
                type: "verifyPayment",
                entryId: entry._id,
                expectedRevision: entry.revision,
                verification: type,
              },
      },
    });
  }
  function confirmVoid() {
    warn();
    Alert.alert("Void this entry?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Void", style: "destructive", onPress: () => change("void") },
    ]);
  }
  if (editing)
    return (
      <EntryForm
        summary={summary}
        initial={entry}
        kind={entry.kind}
        userId={user.id}
      />
    );
  const people = (
    rows: { participantId: Id<"participants">; amountMinor: number }[],
  ) =>
    rows.map((row) => (
      <Row
        key={row.participantId}
        leading={
          <Avatar
            name={label(row.participantId)}
            seed={row.participantId}
            size={32}
          />
        }
        title={label(row.participantId)}
        value={money(row.amountMinor)}
        tone="foreground"
      />
    ));
  return (
    <Page>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon="ellipsis"
          accessibilityLabel="Actions"
          disabled={intent.locked}
        >
          <Stack.Toolbar.MenuAction
            icon="pencil"
            hidden={!active}
            onPress={() => setEditing(true)}
          >
            Edit
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="checkmark.circle"
            hidden={
              !active ||
              !payment ||
              !receivedByMe ||
              payment.verification === "acknowledged"
            }
            onPress={() => change("acknowledged")}
          >
            Confirm Receipt
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="exclamationmark.bubble"
            hidden={!active || !payment || payment.verification === "disputed"}
            onPress={() => change("disputed")}
          >
            Dispute
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="trash"
            destructive
            hidden={!active}
            onPress={confirmVoid}
          >
            Void
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="arrow.uturn.backward"
            hidden={active}
            onPress={() => change("restore")}
          >
            Restore
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Hero
        label={active ? entry.description : `${entry.description} · Voided`}
        tone={active ? "foreground" : "muted"}
        struck={!active}
        value={money(entry.amountMinor)}
      />
      {(intent.error || (intent.locked && !intent.busy)) && (
        <>
          <Notice message={intent.error} />
          {intent.locked && last && (
            <Button
              title={intent.busy ? "Saving…" : "Try Again"}
              variant="tinted"
              disabled={intent.busy}
              onPress={() => change(last)}
            />
          )}
        </>
      )}
      <Section>
        <Row title="Date" value={formatDay(entry.occurredOn)} />
        <Row title="Added by" value={author(entry.author.userId)} />
        {payment && (
          <Row
            title="Status"
            value={
              payment.verification === "acknowledged"
                ? "Confirmed"
                : payment.verification === "disputed"
                  ? "Disputed"
                  : "Unconfirmed"
            }
          />
        )}
        {entry.note ? (
          <Text selectable className="px-4 py-3.5 text-body text-foreground">
            {entry.note}
          </Text>
        ) : null}
      </Section>
      {entry.payload.type === "expense" ? (
        <>
          <Section title="Paid by">{people(entry.payload.payers)}</Section>
          <Section title="Split">{people(entry.payload.beneficiaries)}</Section>
        </>
      ) : (
        <Section>
          <Row title="From" value={label(entry.payload.senderId)} />
          <Row title="To" value={label(entry.payload.recipientId)} />
        </Section>
      )}
      <Section title="History">
        {history.results.map((event) => (
          <Row
            key={event._id}
            title={eventNames[event.kind] ?? "Edited"}
            value={new Date(event.at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          />
        ))}
      </Section>
      {history.status === "CanLoadMore" && (
        <Button title="Show More" onPress={() => history.loadMore(20)} />
      )}
    </Page>
  );
}

export default function EntryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useQuery(api.entries.get, { entryId: id as Id<"entries"> });
  return entry ? <EntryDetail entry={entry} /> : <Loading />;
}
