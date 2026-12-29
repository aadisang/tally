import { useMutation, useQuery } from "convex/react";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActionSheetIOS } from "react-native";
import { api } from "../../convex/_generated/api";
import { fail, select } from "../lib/haptics";
import { useIntent } from "../lib/use-intent";
import {
  Avatar,
  Button,
  Icon,
  InputRow,
  Notice,
  Page,
  Row,
  Section,
} from "../components/ui";

const currencies = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "NZD",
  "INR",
  "CHF",
  "CNY",
  "HKD",
  "SGD",
  "JPY",
  "KRW",
  "KWD",
  "BHD",
];

export default function NewGroup() {
  const config = useQuery(api.clientConfig.get);
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState("USD");
  // The last field is always empty: typing in it adds the next one.
  const [people, setPeople] = useState([""]);
  const [error, setError] = useState<string | null>(null);
  const intent = useIntent(useMutation(api.ledgers.create));
  useEffect(() => {
    if (intent.result)
      router.replace({
        pathname: "/ledger/[id]",
        params: { id: intent.result },
      });
  }, [intent.result]);
  function rename(index: number, name: string) {
    const next = people.map((person, i) => (i === index ? name : person));
    setPeople(next.at(-1) ? [...next, ""] : next);
  }
  function chooseCurrency() {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...currencies, "Cancel"], cancelButtonIndex: currencies.length },
      (index) => {
        if (index >= currencies.length) return;
        select();
        setCurrency(currencies[index]);
      },
    );
  }
  function save() {
    if (!config) return;
    const participantNames = people.map((name) => name.trim()).filter(Boolean);
    if (!title.trim() || participantNames.length === 0) {
      fail();
      setError(
        title.trim() ? "Add at least one other person." : "Name the group.",
      );
      return;
    }
    setError(null);
    void intent.submit({
      title,
      currency,
      participantNames,
      operationId: Crypto.randomUUID(),
      recoveryEpoch: config.recoveryEpoch,
    });
  }
  return (
    <Page>
      <Section>
        <InputRow
          value={title}
          onChangeText={setTitle}
          placeholder="Name"
          autoFocus
          autoCapitalize="words"
          returnKeyType="next"
          maxLength={500}
          editable={!intent.locked}
        />
        <Row
          title="Currency"
          value={currency}
          trailing={
            <Icon
              name="chevron.up.chevron.down"
              size={13}
              color="muted"
              weight="semibold"
            />
          }
          onPress={chooseCurrency}
          disabled={intent.locked}
        />
      </Section>
      <Section title="People">
        {people.map((person, index) => (
          <InputRow
            // Fields keep their position, so the index is a stable identity.
            key={index}
            leading={
              person.trim() ? (
                <Avatar name={person} seed={String(index)} size={28} />
              ) : (
                <Icon name="plus.circle.fill" size={28} color="accent" />
              )
            }
            value={person}
            onChangeText={(name) => rename(index, name)}
            placeholder="Add Person"
            autoCapitalize="words"
            autoComplete="off"
            maxLength={100}
            editable={!intent.locked}
          />
        ))}
      </Section>
      <Notice message={error || intent.error} />
      <Button
        title={
          intent.busy ? "Creating…" : intent.locked ? "Try Again" : "Create Group"
        }
        variant="filled"
        onPress={save}
        disabled={intent.busy || !config}
      />
    </Page>
  );
}
