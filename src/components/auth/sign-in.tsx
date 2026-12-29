import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { useUniwind } from "uniwind";
import { authClient } from "../../lib/auth-client";
import { Field, Notice } from "../ui";
import { WelcomeScreen } from "./welcome-screen";
import { appleButton, busyOpacity } from "../../config/layout";
import { maxLength, nonceBytes } from "../../config/limits";

async function exchangeAppleIdentity(
  name: string,
  onName: (name: string) => void,
) {
  const rawNonce = Array.from(await Crypto.getRandomBytesAsync(nonceBytes), (byte) =>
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
  onName(name.trim() || appleName);
  return authClient.signIn.social({
    provider: "apple",
    idToken: { token: credential.identityToken, nonce: rawNonce },
  });
}

export function SignIn({ onName }: { onName: (name: string) => void }) {
  const { refetch } = authClient.useSession();
  const [available, setAvailable] = useState(false);
  const [name, setName] = useState("");
  const [showName, setShowName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { theme } = useUniwind();
  const dark = theme === "dark";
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
  async function signIn() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await exchangeAppleIdentity(name, onName);
      if (response.error)
        setError(
          response.error.code === "OAUTH_LINK_ERROR"
            ? "This email belongs to an account with another sign-in method."
            : "Apple sign-in could not be completed. Please try again.",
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
        setError("Apple sign-in could not be completed. Please try again.");
    }
    setBusy(false);
  }
  return (
    <WelcomeScreen>
      {showName && (
        <Field
          label="Your name (optional)"
          placeholder="How your group knows you"
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
          returnKeyType="done"
          maxLength={maxLength.name}
          editable={!busy}
        />
      )}
      <Notice message={error} />
      {busy && (
        <View accessibilityLiveRegion="polite" className="flex-row items-center justify-center gap-2">
          <ActivityIndicator colorClassName="accent-muted" />
          <Text className="text-secondary text-muted">Signing in…</Text>
        </View>
      )}
      {Platform.OS === "ios" && available ? (
        <View
          pointerEvents={busy ? "none" : "auto"}
          accessibilityState={{ busy, disabled: busy }}
          style={{ opacity: busy ? busyOpacity : 1 }}
        >
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={dark
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={appleButton.cornerRadius}
            style={{ width: "100%", height: appleButton.height }}
            onPress={signIn}
          />
        </View>
      ) : (
        <View className="gap-3">
          <View accessibilityRole="button" accessibilityState={{ disabled: true }} className="min-h-14 items-center justify-center rounded-full bg-foreground px-5 py-4 opacity-40">
            <Text className="text-body font-semibold text-background">Continue with Apple</Text>
          </View>
          <Text className="text-center text-secondary text-muted">
            Apple sign-in is available in the iPhone app.
          </Text>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showName, disabled: busy }}
        disabled={busy}
        onPress={() => {
          if (showName) setName("");
          setShowName((value) => !value);
        }}
        className="min-h-11 items-center justify-center active:opacity-60 disabled:opacity-40"
      >
        <Text className="text-secondary text-muted">
          {showName ? "Use my Apple name" : "Add a name for your groups"}
        </Text>
      </Pressable>
    </WelcomeScreen>
  );
}
