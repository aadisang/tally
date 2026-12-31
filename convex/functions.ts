import {
  customCtx,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import {
  wrapDatabaseReader,
  wrapDatabaseWriter,
  type Rules,
} from "convex-helpers/server/rowLevelSecurity";
import { ConvexError } from "convex/values";
import type { DataModel, Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";

// Every public function is a `userQuery` or `userMutation`. Both require a
// signed-in person, and their `ctx.db` only reads and writes rows that person
// may touch, so handlers carry no access checks of their own.

async function signedIn(ctx: QueryCtx) {
  const authUser = await authComponent.safeGetAuthUser(ctx);
  if (!authUser) throw new ConvexError("UNAUTHENTICATED");
  const user = await ctx.db
    .query("users")
    .withIndex("by_authUserId", (q) => q.eq("authUserId", authUser._id))
    .unique();
  if (!user) throw new ConvexError("NOT_BOOTSTRAPPED");
  return user;
}

function rules({ db }: QueryCtx, user: Doc<"users">) {
  // A member of a group is a user who has claimed one of its participants.
  const joined = new Set<Id<"ledgers">>();
  const member = async (ledgerId: Id<"ledgers">) => {
    if (joined.has(ledgerId)) return true;
    const mine = await db
      .query("participants")
      .withIndex("by_ledgerId_and_claimedUserId", (q) =>
        q.eq("ledgerId", ledgerId).eq("claimedUserId", user._id),
      )
      .first();
    if (mine) joined.add(ledgerId);
    return mine !== null;
  };
  const inLedger = async (_: QueryCtx, row: { ledgerId: Id<"ledgers"> }) =>
    member(row.ledgerId);
  const ledgerRows = { read: inLedger, insert: inLedger, modify: inLedger };

  return {
    users: {
      read: async (_, row) => row._id === user._id,
      modify: async (_, row) => row._id === user._id,
      insert: async () => false,
    },
    ledgers: {
      read: async (_, row) => member(row._id),
      modify: async (_, row) => member(row._id),
      insert: async (_, row) => row.createdBy === user._id,
    },
    participants: {
      ...ledgerRows,
      // The creator adds the first people, themself included.
      insert: async (_, row) =>
        (await member(row.ledgerId)) ||
        (await db.get("ledgers", row.ledgerId))?.createdBy === user._id,
    },
    entries: ledgerRows,
    entryEvents: ledgerRows,
    balances: ledgerRows,
  } satisfies Rules<QueryCtx, DataModel>;
}

const deny = { defaultPolicy: "deny" } as const;

export const userQuery = customQuery(
  query,
  customCtx(async (ctx) => {
    const user = await signedIn(ctx);
    return {
      user,
      db: wrapDatabaseReader(ctx, ctx.db, rules(ctx, user), deny),
    };
  }),
);

export const userMutation = customMutation(
  mutation,
  customCtx(async (ctx) => {
    const user = await signedIn(ctx);
    return {
      user,
      db: wrapDatabaseWriter(ctx, ctx.db, rules(ctx, user), deny),
    };
  }),
);
