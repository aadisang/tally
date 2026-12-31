import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { EntryForm } from "../../components/entries/entry-form";
import { Avatar, Button, Hero, Loading, Notice, Page, Row, Section, Text } from "../../components/ui";
import { warn } from "../../lib/haptics";
import { formatDay, formatMoney } from "../../lib/money";
import { useSubmit } from "../../lib/use-submit";
import { avatarSize } from "../../config/layout";
import { pageSize } from "../../config/pagination";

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
    api.entries.history,
    { entryId: entry._id },
    { initialNumItems: pageSize.history },
  );
  const [editing, setEditing] = useState(false);
  const voiding = useSubmit(useMutation(api.entries.setVoided));
  const verifying = useSubmit(useMutation(api.entries.verifyPayment));
  const busy = voiding.busy || verifying.busy;
  const error = voiding.error ?? verifying.error;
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
    const target = { entryId: entry._id, expectedRevision: entry.revision };
    if (type === "void" || type === "restore")
      void voiding.submit({ ...target, voided: type === "void" });
    else void verifying.submit({ ...target, verification: type });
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
            size={avatarSize.md}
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
          disabled={busy}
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
      <Notice message={error} />
      <Section>
        <Row title="Date" value={formatDay(entry.occurredOn)} />
        <Row title="Added by" value={author(entry.createdBy)} />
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
            value={new Date(event._creationTime).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          />
        ))}
      </Section>
      {history.status === "CanLoadMore" && (
        <Button title="Show More" onPress={() => history.loadMore(pageSize.history)} />
      )}
    </Page>
  );
}

export default function EntryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useQuery(api.entries.get, { entryId: id as Id<"entries"> });
  return entry ? <EntryDetail entry={entry} /> : <Loading />;
}
