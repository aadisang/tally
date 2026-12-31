import { useQuery } from "convex/react";
import { Stack, useLocalSearchParams } from "expo-router";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { EntryForm } from "../../components/entries/entry-form";
import { Loading } from "../../components/ui";

export default function NewEntry() {
  const { ledgerId, kind: requestedKind } = useLocalSearchParams<{
    ledgerId: string;
    kind?: string;
  }>();
  const kind = requestedKind === "payment" ? "payment" : "expense";
  const summary = useQuery(api.ledgers.summary, {
    ledgerId: ledgerId as Id<"ledgers">,
  });
  if (!summary) return <Loading />;
  return (
    <>
      <Stack.Screen
        options={{
          title: kind === "payment" ? "Record payment" : "Add expense",
        }}
      />
      <EntryForm summary={summary} kind={kind} />
    </>
  );
}
