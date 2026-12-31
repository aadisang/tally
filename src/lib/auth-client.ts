import { expoClient } from "@better-auth/expo/client";
import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { env } from "../env";
import { scheme } from "../config/app";
import { authRequestTimeout } from "../config/timing";

export const authClient = createAuthClient({
  baseURL: env.EXPO_PUBLIC_CONVEX_SITE_URL,
  fetchOptions: { timeout: authRequestTimeout },
  plugins: [
    expoClient({ scheme, storagePrefix: scheme, storage: SecureStore }),
    convexClient(),
  ],
});
