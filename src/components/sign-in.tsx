import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { authClient } from "../lib/auth-client";
import { fail } from "../lib/haptics";
import { Button, Notice, Text } from "./ui";
import { WelcomeScreen } from "./welcome-screen";

async function exchangeAppleIdentity(onName: (name: string) => void) {
  const rawNonce = Array.from(await Crypto.getRandomBytesAsync(32), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const nonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
  );
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce,
  });
  if (!credential.identityToken) throw new Error("Missing Apple token");
  const appleName = credential.fullName
    ? AppleAuthentication.formatFullName(credential.fullName)
    : "";
  onName(appleName);
  return authClient.signIn.social({
    provider: "apple",
    idToken: { token: credential.identityToken, nonce: rawNonce },
  });
}

export function SignIn({
  enabled,
  onName,
}: {
  enabled: boolean;
  onName: (name: string) => void;
}) {
  const { refetch } = authClient.useSession();
  const [available, setAvailable] = useState(Platform.OS === "ios");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    AppleAuthentication.isAvailableAsync()
      .then((value) => {
        if (active) setAvailable(value);
      })
      .catch(() => {
        if (active) setAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);
  function reject(message: string) {
    fail();
    setError(message);
  }
  async function signIn() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await exchangeAppleIdentity(onName);
      if (response.error)
        reject(
          response.error.code === "OAUTH_LINK_ERROR"
            ? "This email uses another sign-in method."
            : "Couldn’t sign in. Try again.",
        );
      else await refetch();
    } catch (failure: unknown) {
      if (
        !(
          failure &&
          typeof failure === "object" &&
          "code" in failure &&
          failure.code === "ERR_REQUEST_CANCELED"
        )
      )
        reject("Couldn’t sign in. Try again.");
    }
    setBusy(false);
  }
  const ready = available && enabled;
  return (
    <WelcomeScreen>
      {error ? (
        <Notice message={error} centered />
      ) : (
        !ready && (
          <Text className="text-center text-secondary text-muted">
            {enabled ? "Available on iPhone" : "Unavailable right now"}
          </Text>
        )
      )}
      <Button
        title={busy ? "Signing In…" : "Continue with Apple"}
        icon="apple.logo"
        variant="contrast"
        disabled={busy || !ready}
        onPress={() => {
          void signIn();
        }}
      />
    </WelcomeScreen>
  );
}
