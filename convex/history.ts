import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v, ConvexError } from "convex/values";
import { query } from "./_generated/server";
import schema from "./schema";
import { requireLedgerAccess } from "./lib/access";
import { boundedPagination } from "./lib/pagination";
export const list = query({
  args: {
    ledgerId: v.id("ledgers"),
    entryId: v.optional(v.id("entries")),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(schema.doc("ledgerEvents")),
  handler: async (ctx, args) => {
    await requireLedgerAccess(ctx, args.ledgerId);
    if (args.entryId) {
      const entry = await ctx.db.get("entries", args.entryId);
      if (!entry || entry.ledgerId !== args.ledgerId)
        throw new ConvexError("ENTRY_NOT_FOUND");
      return ctx.db
        .query("ledgerEvents")
        .withIndex("by_entryId_and_revision", (q) =>
          q.eq("entryId", args.entryId),
        )
        .order("desc")
        .paginate(boundedPagination(args.paginationOpts));
    }
    return ctx.db
      .query("ledgerEvents")
      .withIndex("by_ledgerId_and_seq", (q) => q.eq("ledgerId", args.ledgerId))
      .order("desc")
      .paginate(boundedPagination(args.paginationOpts));
  },
});
