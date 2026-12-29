import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { requireUser } from "./authz";
import { requireOpenRecovery } from "./config";
export async function requireLedgerAccess(
  ctx: QueryCtx,
  ledgerId: Id<"ledgers">,
  write = false,
) {
  const config = requireOpenRecovery();
  const user = await requireUser(ctx);
  const ledger = await ctx.db.get("ledgers", ledgerId);
  const access = await ctx.db
    .query("ledgerAccess")
    .withIndex("by_ledgerId_and_userId", (q) =>
      q.eq("ledgerId", ledgerId).eq("userId", user._id),
    )
    .unique();
  if (
    !ledger ||
    ledger.status === "deleting" ||
    ledger.status === "importing" ||
    !access ||
    access.status !== "active"
  )
    throw new ConvexError("FORBIDDEN");
  const state = await ctx.db
    .query("ledgerState")
    .withIndex("by_ledgerId", (q) => q.eq("ledgerId", ledgerId))
    .unique();
  if (!state) throw new ConvexError("LEDGER_STATE_MISSING");
  if (
    write &&
    (access.role === "viewer" ||
      ledger.status !== "active" ||
      state.maintenance !== "normal")
  )
    throw new ConvexError("LEDGER_READ_ONLY");
  return { user, ledger, access, state, config };
}
