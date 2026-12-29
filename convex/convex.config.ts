import betterAuth from "@convex-dev/better-auth/convex.config";
import { defineApp } from "convex/server";
import { v } from "convex/values";

// Convex checks this at deploy time, so a deployment missing it never goes live.
const app = defineApp({ env: { BETTER_AUTH_SECRET: v.string() } });
app.use(betterAuth);
export default app;
