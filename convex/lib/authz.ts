import { ConvexError } from "convex/values";
import { authComponent } from "../auth";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { requireOpenRecovery } from "./config";

export async function requireUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"users">> {
  requireOpenRecovery();
  const authUser = await authComponent.safeGetAuthUser(ctx);
  if (!authUser) throw new ConvexError({ code: "UNAUTHENTICATED" });
  const user = await ctx.db
    .query("users")
    .withIndex("by_authUserId", (q) => q.eq("authUserId", authUser._id))
    .unique();
  if (!user) throw new ConvexError({ code: "NOT_BOOTSTRAPPED" });
  if (user.status !== "active")
    throw new ConvexError({ code: "ACCOUNT_UNAVAILABLE" });
  return user;
}
