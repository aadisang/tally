import { v, ConvexError } from "convex/values";
import { query } from "./_generated/server";
import { requireLedgerAccess } from "./lib/access";
import { commandResult } from "./lib/validators";
import { operationId as validateOperationId } from "./lib/money";
export const status = query({
  args: {
    ledgerId: v.id("ledgers"),
    operationId: v.string(),
    acceptedEpoch: v.string(),
    currentRecoveryEpoch: v.string(),
  },
  returns: v.union(
    v.object({ state: v.literal("unknown"), currentRecoveryEpoch: v.string() }),
    v.object({
      state: v.literal("accepted"),
      result: commandResult,
      requestDigest: v.string(),
      commandVersion: v.number(),
      currentRecoveryEpoch: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const { user, config } = await requireLedgerAccess(ctx, args.ledgerId);
    validateOperationId(args.operationId);
    if (args.currentRecoveryEpoch !== config.recoveryEpoch)
      throw new ConvexError("RECOVERY_EPOCH_CHANGED");
    const row = await ctx.db
      .query("commandReceipts")
      .withIndex("by_actorKey_and_operationId", (q) =>
        q
          .eq("actorKey", `user:${user._id}`)
          .eq("operationId", args.operationId),
      )
      .unique();
    if (
      !row ||
      row.ledgerId !== args.ledgerId ||
      row.recoveryEpoch !== args.acceptedEpoch
    )
      return {
        state: "unknown" as const,
        currentRecoveryEpoch: config.recoveryEpoch,
      };
    return {
      state: "accepted" as const,
      result: row.result,
      requestDigest: row.requestDigest,
      commandVersion: row.commandVersion,
      currentRecoveryEpoch: config.recoveryEpoch,
    };
  },
});
