import { usePaginatedQuery, useQuery } from "convex/react";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  Actions,
  Avatar,
  Button,
  Empty,
  Hero,
  Icon,
  Loading,
  Page,
  Row,
  Section,
} from "../../components/ui";
import { formatBalance, formatDay, formatMoney } from "../../lib/money";
import { avatarSize, iconSize } from "../../config/layout";
import { pageSize } from "../../config/pagination";

export default function Ledger() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ledgerId = id as Id<"ledgers">;
  const summary = useQuery(api.ledgers.summary, { ledgerId });
  const user = useQuery(api.users.me);
  const entries = usePaginatedQuery(
    api.entries.list,
    { ledgerId },
    { initialNumItems: pageSize.entries },
  );
  if (!summary || !user) return <Loading />;
  const { ledger, participants, balances } = summary;
  const money = (value: number) =>
    formatMoney(value, ledger.currency, ledger.currencyExponent);
  const net = (participantId: Id<"participants">) =>
    balances.find((balance) => balance.participantId === participantId)
      ?.netMinor ?? 0;
  const me = participants.find((person) => person.claimedUserId === user.id);
  const mine = me ? net(me._id) : 0;
  const add = (kind: "expense" | "payment") =>
    router.push({ pathname: "/entry/new", params: { ledgerId, kind } });
  // Consecutive entries on the same day share one dated section.
  const days: { day: string; rows: typeof entries.results }[] = [];
  for (const entry of entries.results) {
    const last = days.at(-1);
    if (last?.day === entry.occurredOn) last.rows.push(entry);
    else days.push({ day: entry.occurredOn, rows: [entry] });
  }
  return (
    <Page>
      <Hero
        label={ledger.title}
        tone={mine > 0 ? "success" : mine < 0 ? "foreground" : "muted"}
        value={formatBalance(mine, ledger.currency, ledger.currencyExponent)}
      />
      <Actions>
        <Button
          title="Expense"
          icon="plus"
          variant="filled"
          onPress={() => add("expense")}
        />
        <Button
          title="Payment"
          icon="arrow.up.right"
          variant="tinted"
          onPress={() => add("payment")}
        />
      </Actions>
      <Section>
        {participants.map((person) => (
          <Row
            key={person._id}
            leading={
              <Avatar name={person.displayName} seed={person._id} size={avatarSize.md} />
            }
            title={person.displayName}
            tone={
              net(person._id) > 0
                ? "success"
                : net(person._id) < 0
                  ? "foreground"
                  : "muted"
            }
            value={formatBalance(
              net(person._id),
              ledger.currency,
              ledger.currencyExponent,
            )}
          />
        ))}
      </Section>
      {entries.status !== "LoadingFirstPage" && days.length === 0 && (
        <Empty icon="tray" title="No Activity" />
      )}
      {days.map(({ day, rows }) => (
        <Section key={`${day}:${rows[0]._id}`} title={formatDay(day)}>
          {rows.map((entry) => (
            <Row
              key={entry._id}
              leading={
                <Icon
                  name={
                    entry.kind === "payment"
                      ? "arrow.up.right.circle.fill"
                      : "cart.circle.fill"
                  }
                  size={iconSize.lg}
                  color={entry.state === "voided" ? "muted" : "accent"}
                />
              }
              title={entry.description}
              value={money(entry.amountMinor)}
              tone="foreground"
              struck={entry.state === "voided"}
              chevron
              onPress={() =>
                router.push({
                  pathname: "/entry/[id]",
                  params: { id: entry._id },
                })
              }
            />
          ))}
        </Section>
      ))}
      {entries.status === "CanLoadMore" && (
        <Button title="Show More" onPress={() => entries.loadMore(pageSize.entries)} />
      )}
    </Page>
  );
}
