import { useQuery } from "convex/react";
import { router } from "expo-router";
import { api } from "../../convex/_generated/api";
import { authClient } from "../lib/auth-client";
import { Button, Card, Heading, Label, Loading, Page } from "../components/ui";

export default function Home() {
  const ledgers = useQuery(api.ledgers.list);
  const user = useQuery(api.users.me);
  if (!ledgers || !user) return <Loading />;
  return (
    <Page>
      <Card>
        <Label secondary>Welcome, {user.displayName}.</Label>
        <Button
          title="Create a group"
          variant="filled"
          onPress={() => router.push("/new-group")}
        />
      </Card>
      {ledgers.length === 0 ? (
        <Card>
          <Heading>A place for shared expenses</Heading>
          <Label secondary>
            Create a group for a trip, a household, or a meal. Add the people,
            then enter your first bill.
          </Label>
        </Card>
      ) : (
        ledgers.map((ledger) => (
          <Card key={ledger._id}>
            <Heading>{ledger.title}</Heading>
            <Label secondary>{ledger.currency}</Label>
            <Button
              title="Open group"
              onPress={() =>
                router.push({
                  pathname: "/ledger/[id]",
                  params: { id: ledger._id },
                })
              }
            />
          </Card>
        ))
      )}
      <Button
        title="Sign out"
        onPress={() => {
          void authClient.signOut();
        }}
      />
    </Page>
  );
}
