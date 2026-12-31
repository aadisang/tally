import { useState } from "react";
import { errorMessage } from "./errors";
import { fail, success } from "./haptics";

/** Runs one save at a time and reports how it went. */
export function useSubmit<A, R>(mutate: (args: A) => Promise<R>) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<R | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit(args: A) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await mutate(args));
      success();
    } catch (failure) {
      setError(errorMessage(failure));
      fail();
    } finally {
      setBusy(false);
    }
  }
  return { submit, busy, result, error };
}
