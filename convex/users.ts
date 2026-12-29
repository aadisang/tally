import { ConvexError, v } from "convex/values";
import { authComponent } from "./auth";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/authz";
import { requireOpenRecovery } from "./lib/config";

const profile = v.object({
  id: v.id("users"),
  displayName: v.string(),
  locale: v.string(),
  timeZone: v.string(),
});

export const ensure = mutation({
  args: {
    displayName: v.optional(v.string()),
    locale: v.optional(v.string()),
    timeZone: v.optional(v.string()),
  },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    requireOpenRecovery();
    const authUser = await authComponent.safeGetAuthUser(ctx);
    if (!authUser) throw new ConvexError({ code: "UNAUTHENTICATED" });
    const existing = await ctx.db
      .query("users")
      .withIndex("by_authUserId", (q) => q.eq("authUserId", authUser._id))
      .unique();
    if (existing) {
      if (existing.status !== "active")
        throw new ConvexError({ code: "ACCOUNT_UNAVAILABLE" });
      return existing._id;
    }
    const displayName =
      (args.displayName ?? authUser.name).trim().normalize("NFC") ||
      "Tally member";
    const locale = args.locale ?? "en-US";
    const timeZone = args.timeZone ?? "UTC";
    if (
      displayName.length > 100 ||
      locale.length > 64 ||
      timeZone.length > 100 ||
      authUser._id.length > 128
    ) {
      throw new ConvexError({ code: "INVALID_PROFILE" });
    }
    try {
      new Intl.DateTimeFormat(locale, { timeZone }).format(0);
    } catch {
      throw new ConvexError({ code: "INVALID_PROFILE" });
    }
    return await ctx.db.insert("users", {
      schemaVersion: 1,
      authUserId: authUser._id,
      displayName,
      locale,
      timeZone,
      status: "active",
      updatedAt: Date.now(),
    });
  },
});

export const me = query({
  args: {},
  returns: profile,
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return {
      id: user._id,
      displayName: user.displayName,
      locale: user.locale,
      timeZone: user.timeZone,
    };
  },
});
