import { useQuery } from "convex/react";
import { Stack, router } from "expo-router";
import { Pressable, View } from "react-native";
import { api } from "../../convex/_generated/api";
import { authClient } from "../lib/auth-client";
import { formatBalance, formatMoney } from "../lib/money";
import { Avatar, Button, Empty, Hero, Loading, Money, Page, Text } from "../components/ui";

export default function Home() {
  const groups = useQuery(api.ledgers.overview);
  const user = useQuery(api.users.me);
  const newGroup = () => router.push("/new-group");
  // One total only makes sense when every group shares a currency.
  const first = groups?.[0]?.ledger;
  const total =
    first && groups.every((row) => row.ledger.currency === first.currency)
      ? groups.reduce((sum, row) => sum + row.netMinor, 0)
      : null;
  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Menu
          icon="person.crop.circle"
          accessibilityLabel="Account"
          title={user?.displayName}
        >
          <Stack.Toolbar.MenuAction
            icon="rectangle.portrait.and.arrow.right"
            destructive
            onPress={() => {
              void authClient.signOut();
            }}
          >
            Sign Out
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="plus"
          accessibilityLabel="New Group"
          onPress={newGroup}
        />
      </Stack.Toolbar>
      {!groups ? (
        <Loading />
      ) : groups.length === 0 ? (
        <Page centered>
          <Empty icon="person.2" title="No Groups">
            <Button title="New Group" variant="filled" onPress={newGroup} />
          </Empty>
        </Page>
      ) : (
        <Page>
          {total !== null && first ? (
            <Hero
              label={
                total > 0 ? "You’re owed" : total < 0 ? "You owe" : "Settled up"
              }
              tone={total > 0 ? "success" : total < 0 ? "foreground" : "muted"}
              value={formatMoney(
                Math.abs(total),
                first.currency,
                first.currencyExponent,
              )}
            />
          ) : (
            <Text
              accessibilityRole="header"
              className="pt-2 text-large font-bold text-foreground"
            >
              Groups
            </Text>
          )}
          <View className="-mx-3">
            {groups.map(({ ledger, netMinor }) => (
              <Pressable
                key={ledger._id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/ledger/[id]",
                    params: { id: ledger._id },
                  })
                }
                className="min-h-[68px] flex-row items-center gap-3.5 rounded-card px-3 active:bg-surface"
                style={{ borderCurve: "continuous" }}
              >
                <Avatar name={ledger.title} seed={ledger._id} />
                <Text
                  numberOfLines={1}
                  className="shrink grow text-body font-semibold text-foreground"
                >
                  {ledger.title}
                </Text>
                <Money
                  className={`text-body font-medium ${netMinor > 0 ? "text-success" : netMinor < 0 ? "text-foreground" : "text-muted"}`}
                >
                  {formatBalance(
                    netMinor,
                    ledger.currency,
                    ledger.currencyExponent,
                  )}
                </Money>
              </Pressable>
            ))}
          </View>
        </Page>
      )}
    </>
  );
}
