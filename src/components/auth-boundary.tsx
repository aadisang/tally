import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import { api } from "../../convex/_generated/api";
import { authClient } from "../lib/auth-client";
import { errorMessage } from "../lib/errors";
import { SignIn } from "./sign-in";
import { Button, Empty, Loading, Notice, Page } from "./ui";

const AuthContext = createContext<{ ready: boolean; screen: ReactNode } | null>(
  null,
);

export function useAppAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthBoundary is missing");
  return value;
}

type BootstrapState = {
  key: string;
  status: "ready" | "error";
  error?: string;
} | null;

function useBootstrap(key: string | null, displayName: string) {
  const ensure = useMutation(api.users.ensure);
  const [state, setState] = useState<BootstrapState>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    let active = true;
    const timeout = setTimeout(() => {
      if (active)
        setState({
          key,
          status: "error",
          error:
            "Setup is taking longer than expected. Check your connection and try again.",
        });
    }, 20_000);
    // Capture setup failures as well as mutation errors.
    Promise.resolve()
      .then(() => {
        const options = Intl.DateTimeFormat().resolvedOptions();
        return ensure({
          displayName: displayName || undefined,
          locale: options.locale,
          timeZone: options.timeZone,
        });
      })
      .then(
        () => {
          if (active) setState({ key, status: "ready" });
        },
        (error: unknown) => {
          if (active)
            setState({ key, status: "error", error: errorMessage(error) });
        },
      )
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [key, displayName, ensure, attempt]);
  return {
    ready: key !== null && state?.key === key && state.status === "ready",
    error: state?.key === key && state?.status === "error" ? state.error : null,
    retry: () => {
      setState(null);
      setAttempt((value) => value + 1);
    },
  };
}

export function AuthBoundary({ children }: PropsWithChildren) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const config = useQuery(api.clientConfig.get);
  const session = authClient.useSession();
  const [name, setName] = useState("");
  const { isPending, isRefetching, refetch } = session;
  useEffect(() => {
    // Recover an initial session check interrupted before React committed the screen.
    if (isPending && !isRefetching) void refetch();
  }, [isPending, isRefetching, refetch]);
  const key =
    isAuthenticated && session.data?.user.id && config?.recoveryMode === "open"
      ? `${session.data.user.id}:${config.recoveryEpoch}`
      : null;
  // A session re-check mid-attempt reports loading. Follow the signed-out
  // state only once it settles, so the sign-in screen is not remounted.
  const [signedOut, setSignedOut] = useState(false);
  if (config && !isLoading && signedOut === isAuthenticated)
    setSignedOut(!isAuthenticated);
  const bootstrap = useBootstrap(key, name);
  const ready = !!config && !session.error && !isLoading && bootstrap.ready;
  let screen: ReactNode = <Loading />;
  if (session.error) {
    screen = (
      <Page centered>
        <Empty icon="wifi.slash" title="Can’t Reach Tally">
          <Button
            title="Try Again"
            variant="filled"
            onPress={() => {
              void refetch();
            }}
          />
        </Empty>
      </Page>
    );
  } else if (config?.recoveryMode && config.recoveryMode !== "open") {
    screen = (
      <Page centered>
        <Empty icon="wrench.and.screwdriver" title="Back Soon" />
      </Page>
    );
  } else if (config && signedOut) {
    screen = <SignIn enabled={config.appleEnabled} onName={setName} />;
  } else if (bootstrap.error) {
    screen = (
      <Page centered>
        <Empty icon="exclamationmark.triangle" title="Something Went Wrong">
          <Notice message={bootstrap.error} />
          <Button
            title="Try Again"
            variant="filled"
            onPress={bootstrap.retry}
          />
          <Button
            title="Sign Out"
            onPress={() => {
              void authClient.signOut();
            }}
          />
        </Empty>
      </Page>
    );
  }
  // Keep the navigator mounted. Its protected routes own the screen transition.
  return (
    <AuthContext.Provider value={{ ready, screen }}>
      {children}
    </AuthContext.Provider>
  );
}
