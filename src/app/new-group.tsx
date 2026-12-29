import { useMutation } from "convex/react";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { useSubmit } from "../lib/use-submit";
import { Button, Card, Field, Label, Notice, Page } from "../components/ui";
import { defaults } from "../config/app";
import { maxLength } from "../config/limits";

export default function NewGroup() {
  const [title, setTitle] = useState("");
  const [currency, setCurrency] = useState<string>(defaults.currency);
  const [people, setPeople] = useState("");
  const [error, setError] = useState<string | null>(null);
  const intent = useSubmit(useMutation(api.ledgers.create));
  useEffect(() => {
    if (intent.result)
      router.replace({
        pathname: "/ledger/[id]",
        params: { id: intent.result },
      });
  }, [intent.result]);
  function save() {
    const participantNames = people
      .split("\n")
      .map((name) => name.trim())
      .filter(Boolean);
    if (!title.trim() || participantNames.length === 0) {
      setError("Add a group name and at least one other person.");
      return;
    }
    setError(null);
    void intent.submit({
      title,
      currency: currency.trim().toUpperCase(),
      participantNames,
    });
  }
  return (
    <Page>
      <Card>
        <Field
          label="Group name"
          value={title}
          onChangeText={setTitle}
          placeholder="Weekend away"
          maxLength={maxLength.title}
          editable={!intent.busy}
        />
        <Field
          label="Currency"
          value={currency}
          onChangeText={setCurrency}
          autoCapitalize="characters"
          maxLength={3}
          editable={!intent.busy}
        />
        <Label secondary>
          USD, EUR, GBP, CAD, AUD, NZD, INR, CHF, CNY, HKD, SGD, JPY, KRW, KWD,
          or BHD.
        </Label>
        <Field
          label="Other people, one per line"
          value={people}
          onChangeText={setPeople}
          multiline
          placeholder={"Alex\nSam"}
          editable={!intent.busy}
        />
        <Label secondary>
          You are added automatically. Other people do not need an account.
        </Label>
      </Card>
      <Notice message={error || intent.error} />
      <Button
        title={
          intent.busy ? "Creating…" : "Create group"
        }
        onPress={save}
        disabled={intent.busy}
      />
    </Page>
  );
}
