import { expo } from "@better-auth/expo";
import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import authConfig from "./auth.config";
import { bundleId, scheme } from "../src/config/app";


export const authComponent = createClient<DataModel>(components.betterAuth);

export const createAuth = (ctx: GenericCtx<DataModel>) =>
  betterAuth({
    trustedOrigins: [`${scheme}://`],
    database: authComponent.adapter(ctx),
    account: { accountLinking: { enabled: false } },
    socialProviders: {
      apple: {
        clientId: bundleId,
        appBundleIdentifier: bundleId,
        // Apple can leave the email out, and Better Auth needs one for the user.
        mapProfileToUser: (profile) =>
          profile.email ? {} : { email: `${profile.sub}@apple.tally.invalid` },
      },
    },
    plugins: [expo(), convex({ authConfig })],
  });
