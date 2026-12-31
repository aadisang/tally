import { ConvexError, v } from "convex/values";
import { defaults } from "../src/config/app";
import { maxLength } from "../src/config/limits";
import { mutation } from "./_generated/server";
import { authComponent } from "./auth";
import { userQuery } from "./functions";
import { text } from "./lib/money";

/** Creates the signed-in person's profile on first use. */
export const ensure = mutation({
  args: {
    displayName: v.optional(v.string()),
    locale: v.optional(v.string()),
    timeZone: v.optional(v.string()),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const authUser = await authComponent.safeGetAuthUser(ctx);
    if (!authUser) throw new ConvexError("UNAUTHENTICATED");
    const existing = await ctx.db
      .query("users")
      .withIndex("by_authUserId", (q) => q.eq("authUserId", authUser._id))
      .unique();
    if (existing) return existing._id;
    const locale = args.locale ?? defaults.locale;
    const timeZone = args.timeZone ?? defaults.timeZone;
    try {
      new Intl.DateTimeFormat(locale, { timeZone }).format(0);
    } catch {
      throw new ConvexError("INVALID_PROFILE");
    }
    return await ctx.db.insert("users", {
      authUserId: authUser._id,
      displayName: text(
        (args.displayName ?? authUser.name) || defaults.displayName,
        maxLength.name,
      ),
      locale,
      timeZone,
    });
  },
});

export const me = userQuery({
  args: {},
  returns: v.object({
    id: v.id("users"),
    displayName: v.string(),
    locale: v.string(),
    timeZone: v.string(),
  }),
  handler: async ({ user }) => ({
    id: user._id,
    displayName: user.displayName,
    locale: user.locale,
    timeZone: user.timeZone,
  }),
});
