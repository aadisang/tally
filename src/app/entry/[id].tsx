import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { EntryForm } from "../../components/entries/entry-form";
import {
  Button,
  Card,
  Heading,
  Label,
  Loading,
  Notice,
  Page,
} from "../../components/ui";
import { formatMoney } from "../../lib/money";
import { useSubmit } from "../../lib/use-submit";
import { pageSize } from "../../config/pagination";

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
    "Participant";
  const author = (id: Id<"users">) =>
    summary.participants.find((person) => person.claimedUserId === id)
      ?.displayName ?? "Member";
  const money = (value: number) =>
    formatMoney(value, entry.currency, summary.ledger.currencyExponent);
  const recipientId =
    entry.payload.type === "payment" ? entry.payload.recipientId : null;
  const receivedByMe =
    summary.participants.find((person) => person._id === recipientId)
      ?.claimedUserId === user.id;
  function change(type: "void" | "restore" | "acknowledged" | "disputed") {
    const target = { entryId: entry._id, expectedRevision: entry.revision };
    if (type === "void" || type === "restore")
      void voiding.submit({ ...target, voided: type === "void" });
    else void verifying.submit({ ...target, verification: type });
  }
  if (editing)
    return (
      <>
        <Stack.Screen options={{ title: "Correct entry" }} />
        <EntryForm summary={summary} initial={entry} kind={entry.kind} />
      </>
    );
  return (
    <Page>
      <Stack.Screen options={{ title: entry.description }} />
      <Card>
        <Heading>{money(entry.amountMinor)}</Heading>
        <Label secondary>
          {entry.occurredOn} · Revision {entry.revision}
          {entry.state === "voided" ? " · Voided" : ""}
        </Label>
        <Label secondary>Entered by {author(entry.createdBy)}</Label>
        {entry.note && <Label>{entry.note}</Label>}
        {entry.payload.type === "expense" ? (
          <>
            <Heading>Paid</Heading>
            {entry.payload.payers.map((row) => (
              <Label key={row.participantId}>
                {label(row.participantId)} · {money(row.amountMinor)}
              </Label>
            ))}
            <Heading>Shares</Heading>
            {entry.payload.beneficiaries.map((row) => (
              <Label key={row.participantId}>
                {label(row.participantId)} · {money(row.amountMinor)}
              </Label>
            ))}
          </>
        ) : (
          <>
            <Label>
              {label(entry.payload.senderId)} →{" "}
              {label(entry.payload.recipientId)}
            </Label>
            <Label secondary>
              {entry.payload.verification === "acknowledged"
                ? "Receipt acknowledged"
                : entry.payload.verification === "disputed"
                  ? "Disputed"
                  : "Self-reported payment"}
              . This is not bank confirmation.
            </Label>
          </>
        )}
      </Card>
      <Card>
        {entry.state === "active" && (
          <Button
            title="Correct entry"
            onPress={() => setEditing(true)}
            disabled={busy}
          />
        )}
        <Button
          title={
            busy
              ? "Saving…"
              : entry.state === "active"
                  ? "Void entry"
                  : "Restore entry"
          }
          destructive={entry.state === "active"}
          onPress={() => change(entry.state === "active" ? "void" : "restore")}
          disabled={busy}
        />
        {entry.state === "active" && entry.payload.type === "payment" && (
          <>
            {receivedByMe && entry.payload.verification !== "acknowledged" && (
              <Button
                title="Acknowledge receipt"
                onPress={() => change("acknowledged")}
                disabled={busy}
              />
            )}
            {entry.payload.verification !== "disputed" && (
              <Button
                title="Flag as disputed"
                onPress={() => change("disputed")}
                disabled={busy}
              />
            )}
          </>
        )}
        <Notice message={error} />
      </Card>
      <Heading>History</Heading>
      {history.results.map((event) => (
        <Card key={event._id}>
          <Label>
            {event.kind === "entryCreated"
              ? "Created"
              : event.kind === "entryVoided"
                ? "Voided"
                : event.kind === "entryRestored"
                  ? "Restored"
                  : event.kind === "paymentVerified"
                    ? "Payment status changed"
                    : "Corrected"}
          </Label>
          <Label secondary>
            {new Date(event._creationTime).toLocaleString()} · {author(event.userId)}
          </Label>
          <Label>
            {money(event.snapshot.amountMinor)} · {event.snapshot.description}
          </Label>
        </Card>
      ))}
      {history.status === "CanLoadMore" && (
        <Button title="Earlier changes" onPress={() => history.loadMore(pageSize.history)} />
      )}
    </Page>
  );
}

export default function EntryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useQuery(api.entries.get, { entryId: id as Id<"entries"> });
  return entry ? <EntryDetail entry={entry} /> : <Loading />;
}
