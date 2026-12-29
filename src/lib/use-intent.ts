import { ConvexError } from "convex/values";
import { usePreventRemove } from "expo-router/react-navigation";
import { useRef, useState } from "react";
import { errorMessage } from "./errors";
import { fail, success } from "./haptics";

// An uncertain response keeps the exact intent for retry. Durable restart recovery is Stage C.
export function useIntent<A, R>(mutate: (args: A) => Promise<R>) {
  const request = useRef<A | null>(null);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<R | null>(null);
  const [error, setError] = useState<string | null>(null);
  usePreventRemove(locked && result === null, () =>
    setError(
      "Keep this screen open until the save is confirmed. Retry the same request.",
    ),
  );
  async function submit(args: A) {
    if (running.current) return;
    if (request.current === null) request.current = args;
    running.current = true;
    setBusy(true);
    setLocked(true);
    setError(null);
    setResult(null);
    const pending = request.current;
    await Promise.resolve()
      .then(() => mutate(pending))
      .then(
        (response) => {
          request.current = null;
          setLocked(false);
          setResult(response);
          success();
        },
        (failure: unknown) => {
          if (failure instanceof ConvexError) {
            request.current = null;
            setLocked(false);
          }
          setError(errorMessage(failure));
          fail();
        },
      )
      .finally(() => {
        running.current = false;
        setBusy(false);
      });
  }
  return { submit, busy, locked, result, error };
}
