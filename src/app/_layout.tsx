import { ConvexReactClient } from "convex/react";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { authClient } from "../lib/auth-client";
import { AuthBoundary, useAppAuth } from "../components/auth/auth-boundary";
import {
  Stack,
  ThemeProvider,
  type ErrorBoundaryProps,
} from "expo-router";
import { Button, Card, Heading, Notice, Page } from "../components/ui";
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
      <Page>
        <Card>
          <Heading>Unable to open Tally</Heading>
          <Notice message={errorMessage(error)} />
          <Button title="Try again" onPress={retry} />
          <Button
            title="Sign in again"
            onPress={async () => {
              await authClient.signOut();
              retry();
            }}
          />
        </Card>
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
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal" }}>
      <Stack.Protected guard={ready}>
        <Stack.Screen
          name="index"
          options={{ title: "Groups", headerLargeTitle: true }}
        />
        <Stack.Screen
          name="new-group"
          options={{ title: "New group", presentation: "modal" }}
        />
        <Stack.Screen name="ledger/[id]" options={{ title: "Group" }} />
        <Stack.Screen
          name="entry/new"
          options={{ title: "New entry", presentation: "modal" }}
        />
        <Stack.Screen name="entry/[id]" options={{ title: "Entry" }} />
      </Stack.Protected>
      <Stack.Protected guard={!ready}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
