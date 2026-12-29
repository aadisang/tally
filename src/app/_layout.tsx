import { ConvexReactClient } from "convex/react";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { authClient } from "../lib/auth-client";
import { AuthBoundary, useAppAuth } from "../components/auth/auth-boundary";
import {
  Stack,
  ThemeProvider,
  type ErrorBoundaryProps,
} from "expo-router";
import { Button, Empty, Notice, Page, fontFamily } from "../components/ui";
import { errorMessage } from "../lib/errors";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useNavigationTheme } from "../lib/theme";
import { env } from "../env";
import "../globals.css";

SplashScreen.setOptions({ fade: true });

const convex = new ConvexReactClient(env.EXPO_PUBLIC_CONVEX_URL, {
  unsavedChangesWarning: false,
});

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const theme = useNavigationTheme();
  return (
    <ThemeProvider value={theme}>
      <Page centered>
        <Empty icon="exclamationmark.triangle" title="Unable to Open Tally">
          <Notice message={errorMessage(error)} />
          <Button title="Try Again" variant="filled" onPress={retry} />
          <Button
            title="Sign Out"
            onPress={async () => {
              await authClient.signOut();
              retry();
            }}
          />
        </Empty>
      </Page>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const theme = useNavigationTheme();

  return (
    <ConvexBetterAuthProvider client={convex} authClient={authClient}>
      <ThemeProvider value={theme}>
        <StatusBar style="auto" />
        <AuthBoundary>
          <RootNavigator />
        </AuthBoundary>
      </ThemeProvider>
    </ConvexBetterAuthProvider>
  );
}

function RootNavigator() {
  const { ready } = useAppAuth();
  const { colors } = useNavigationTheme();
  return (
    <Stack
      screenOptions={{
        title: "",
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily, fontWeight: "600" },
      }}
    >
      <Stack.Protected guard={ready}>
        <Stack.Screen name="index" />
        <Stack.Screen
          name="new-group"
          options={{ title: "New Group", presentation: "modal" }}
        />
        <Stack.Screen name="ledger/[id]" />
        <Stack.Screen name="entry/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="entry/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!ready}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
