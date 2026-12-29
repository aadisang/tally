import { usePaginatedQuery, useQuery } from "convex/react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  Button,
  Card,
  Heading,
  Label,
  Loading,
  Page,
} from "../../components/ui";
import { formatMoney } from "../../lib/money";
import { pageSize } from "../../config/pagination";

export default function Ledger() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ledgerId = id as Id<"ledgers">;
  const summary = useQuery(api.ledgers.summary, { ledgerId });
  const entries = usePaginatedQuery(
    api.entries.list,
    { ledgerId },
    { initialNumItems: pageSize.entries },
  );
  if (!summary) return <Loading />;
  const { ledger, participants, balances } = summary;
  return (
    <Page>
      <Stack.Screen options={{ title: ledger.title }} />
      <Card>
        <Heading>Balances</Heading>
        <Label secondary>
          Positive amounts are owed to that person. Negative amounts are what
          they owe.
        </Label>
        {participants.map((person) => (
          <Label key={person._id}>
            {person.displayName}
            {"  "}
            {formatMoney(
              balances.find((balance) => balance.participantId === person._id)
                ?.netMinor ?? 0,
              ledger.currency,
              ledger.currencyExponent,
            )}
          </Label>
        ))}
      </Card>
      <Card>
        <Button
          title="Add expense"
          onPress={() =>
            router.push({
              pathname: "/entry/new",
              params: { ledgerId, kind: "expense" },
            })
          }
        />
        <Button
          title="Record payment"
          onPress={() =>
            router.push({
              pathname: "/entry/new",
              params: { ledgerId, kind: "payment" },
            })
          }
        />
      </Card>
      <Heading>Entries</Heading>
      {entries.results.length === 0 ? (
        <Label secondary>No entries yet.</Label>
      ) : (
        entries.results.map((entry) => (
          <Card key={entry._id}>
            <Label>{entry.description}</Label>
            <Label secondary>
              {entry.occurredOn} ·{" "}
              {entry.kind === "payment" ? "Payment" : "Expense"}
              {entry.state === "voided" ? " · Voided" : ""}
            </Label>
            <Label>
              {formatMoney(
                entry.amountMinor,
                ledger.currency,
                ledger.currencyExponent,
              )}
            </Label>
            <Button
              title="View entry"
              onPress={() =>
                router.push({
                  pathname: "/entry/[id]",
                  params: { id: entry._id },
                })
              }
            />
          </Card>
        ))
      )}
      {entries.status === "CanLoadMore" && (
        <Button title="Load more" onPress={() => entries.loadMore(pageSize.entries)} />
      )}
      {entries.status === "LoadingMore" && <Label secondary>Loading…</Label>}
    </Page>
  );
}
