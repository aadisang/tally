import { useMutation } from "convex/react";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActionSheetIOS } from "react-native";
import { api } from "../../convex/_generated/api";
import { fail, select } from "../lib/haptics";
import { useSubmit } from "../lib/use-submit";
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
import { defaults } from "../config/app";
import { currencyExponents } from "../config/currencies";
import { avatarSize, iconSize } from "../config/layout";
import { maxLength } from "../config/limits";

const currencies = Object.keys(currencyExponents);

export default function NewGroup() {
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState<string>(defaults.currency);
  // The last field is always empty: typing in it adds the next one.
  const [people, setPeople] = useState([""]);
  const [error, setError] = useState<string | null>(null);
  const intent = useSubmit(useMutation(api.ledgers.create));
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
          maxLength={maxLength.title}
          editable={!intent.busy}
        />
        <Row
          title="Currency"
          value={currency}
          trailing={
            <Icon
              name="chevron.up.chevron.down"
              size={iconSize.sm}
              color="muted"
              weight="semibold"
            />
          }
          onPress={chooseCurrency}
          disabled={intent.busy}
        />
      </Section>
      <Section title="People">
        {people.map((person, index) => (
          <InputRow
            // Fields keep their position, so the index is a stable identity.
            key={index}
            leading={
              person.trim() ? (
                <Avatar name={person} seed={String(index)} size={avatarSize.sm} />
              ) : (
                <Icon name="plus.circle.fill" size={iconSize.lg} color="accent" />
              )
            }
            value={person}
            onChangeText={(name) => rename(index, name)}
            placeholder="Add Person"
            autoCapitalize="words"
            autoComplete="off"
            maxLength={maxLength.name}
            editable={!intent.busy}
          />
        ))}
      </Section>
      <Notice message={error || intent.error} />
      <Button
        title={
          intent.busy ? "Creating…" : "Create Group"
        }
        variant="filled"
        onPress={save}
        disabled={intent.busy}
      />
    </Page>
  );
}
