import { v } from "convex/values";
import { query } from "./_generated/server";
import { authAvailability } from "./auth";
import { recoveryConfig } from "./lib/config";

export const get = query({
  args: {},
  returns: v.object({
    recoveryMode: v.union(v.literal("open"), v.literal("maintenance")),
    recoveryEpoch: v.string(),
    minimumCommandVersion: v.number(),
    maximumCommandVersion: v.number(),
    appleEnabled: v.boolean(),
    emailEnabled: v.boolean(),
  }),
  handler: async () => ({ ...recoveryConfig(), ...authAvailability() }),
});
