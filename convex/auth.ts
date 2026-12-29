import { expo } from "@better-auth/expo";
import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { env } from "./_generated/server";
import authConfig from "./auth.config";
import { recoveryConfig } from "./lib/config";

export const APPLE_BUNDLE_ID = "com.aadisanghvi.tally";
export const authComponent = createClient<DataModel>(components.betterAuth);

export function authAvailability() {
  const configured = Boolean(
    env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET.length >= 32,
  );
  return {
    appleEnabled: configured && recoveryConfig().recoveryMode === "open",
    emailEnabled: false,
  };
}

export function trustedOrigins() {
  return ["tally://", ...(env.SITE_URL ? [new URL(env.SITE_URL).origin] : [])];
}

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error("Authentication is not configured.");
  }
  return betterAuth({
    appName: "Tally",
    baseURL: env.CONVEX_SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: authComponent.adapter(ctx),
    trustedOrigins: trustedOrigins(),
    account: { accountLinking: { enabled: false } },
    socialProviders: {
      apple: {
        clientId: APPLE_BUNDLE_ID,
        appBundleIdentifier: APPLE_BUNDLE_ID,
        mapProfileToUser: (profile) => {
          if (typeof profile.sub !== "string" || !profile.sub) {
            throw new APIError("UNAUTHORIZED", {
              message: "Apple did not return an account identifier.",
            });
          }
          if (profile.email) return {};
          // Better Auth requires email even when Apple omits it. The verified
          // Apple subject still identifies the account; this address cannot receive mail.
          return {
            email: `${profile.sub}@apple.tally.invalid`,
            emailVerified: false,
          };
        },
      },
    },
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
    hooks: {
      before: createAuthMiddleware(async (request) => {
        if (recoveryConfig().recoveryMode !== "open") {
          throw new APIError("SERVICE_UNAVAILABLE", {
            code: "RECOVERY_MAINTENANCE",
            message: "Tally is under maintenance. Try again later.",
          });
        }
        // Better Auth skips its browser origin guard for an identity-token exchange.
        // Still reject explicit origins outside this app's allowlist.
        const origin = request.headers?.get("origin");
        if (origin && !trustedOrigins().includes(origin)) {
          throw new APIError("FORBIDDEN", {
            message: "This origin is not allowed.",
          });
        }
        if (
          request.path === "/link-social" ||
          request.path === "/unlink-account"
        ) {
          throw new APIError("FORBIDDEN", {
            message: "Account linking is not available.",
          });
        }
        if (request.path === "/sign-in/social") {
          const body = request.body as
            { provider?: unknown; idToken?: { nonce?: unknown } } | undefined;
          if (
            body?.provider !== "apple" ||
            typeof body.idToken?.nonce !== "string" ||
            !/^[a-f0-9]{64}$/.test(body.idToken.nonce)
          ) {
            throw new APIError("BAD_REQUEST", {
              code: "APPLE_NONCE_REQUIRED",
              message: "Start a new Sign in with Apple request.",
            });
          }
        }
        if (request.path.startsWith("/callback/")) {
          throw new APIError("FORBIDDEN", {
            message: "Use native Sign in with Apple.",
          });
        }
      }),
    },
    plugins: [
      expo(),
      convex({ authConfig }),
      ...(env.SITE_URL ? [crossDomain({ siteUrl: env.SITE_URL })] : []),
    ],
  });
};
