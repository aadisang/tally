import { useQuery } from "convex/react";
import { useLocalSearchParams } from "expo-router";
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
  const user = useQuery(api.users.me);
  if (!summary || !user) return <Loading />;
  return <EntryForm summary={summary} kind={kind} userId={user.id} />;
}
