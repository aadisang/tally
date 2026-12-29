import betterAuth from "@convex-dev/better-auth/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    BETTER_AUTH_SECRET: v.optional(v.string()),
    SITE_URL: v.optional(v.string()),
    TALLY_RECOVERY_EPOCH: v.optional(v.string()),
    TALLY_RECOVERY_MODE: v.optional(
      v.union(v.literal("open"), v.literal("maintenance")),
    ),
  },
});
app.use(betterAuth);
export default app;
