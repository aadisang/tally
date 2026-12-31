import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { ConvexError, v } from "convex/values";
import { maxLength } from "../src/config/limits";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { userMutation, userQuery } from "./functions";
import {
  checked,
  entryEffects,
  normalizeInput,
  payloadFor,
  text,
  zeroTotals,
  type Entry,
  type Input,
  type Totals,
} from "./lib/money";
import { entryInput } from "./lib/validators";
import schema from "./schema";

type Ctx = Pick<MutationCtx, "db"> & { user: Doc<"users"> };
type EventKind = Doc<"entryEvents">["kind"];

/** The entry to change, refused if it was saved since the caller loaded it. */
async function loaded(ctx: Ctx, entryId: Id<"entries">, revision: number) {
  const entry = await ctx.db.get("entries", entryId);
  if (!entry) throw new ConvexError("ENTRY_NOT_FOUND");
  if (entry.revision !== revision) throw new ConvexError("REVISION_CONFLICT");
  return entry;
}

/** Checks the input against its group and turns it into entry fields. */
async function fields(ctx: Ctx, ledgerId: Id<"ledgers">, raw: Input) {
  const ledger = await ctx.db.get("ledgers", ledgerId);
  if (!ledger) throw new ConvexError("FORBIDDEN");
  const input = normalizeInput(raw);
  if (input.currency !== ledger.currency)
    throw new ConvexError("CURRENCY_CHANGED");
  const payload = payloadFor(input);
  const people =
    payload.type === "expense"
      ? [...payload.payers, ...payload.beneficiaries].map(
          (row) => row.participantId,
        )
      : [payload.senderId, payload.recipientId];
  for (const id of new Set(people)) {
    const person = await ctx.db.get("participants", id);
    if (person?.ledgerId !== ledgerId)
      throw new ConvexError("INVALID_PARTICIPANTS");
  }
  return {
    ledgerId,
    kind: input.kind,
    occurredOn: input.occurredOn,
    description: input.description,
    ...(input.note !== undefined ? { note: input.note } : {}),
    currency: input.currency,
    amountMinor: input.amountMinor,
    payload,
  };
}

/** Writes the entry, moves the balances by the difference, and logs it. */
async function save(
  ctx: Ctx,
  old: Doc<"entries"> | null,
  next: Entry,
  kind: EventKind,
) {
  const before = entryEffects(old);
  const after = entryEffects(next);
  for (const participantId of new Set([...before.keys(), ...after.keys()])) {
    const balance = await ctx.db
      .query("balances")
      .withIndex("by_ledgerId_and_participantId", (q) =>
        q.eq("ledgerId", next.ledgerId).eq("participantId", participantId),
      )
      .unique();
    if (!balance) throw new ConvexError("BALANCE_MISSING");
    const removed = before.get(participantId) ?? zeroTotals();
    const added = after.get(participantId) ?? zeroTotals();
    const totals = zeroTotals();
    for (const field of Object.keys(totals) as (keyof Totals)[])
      totals[field] = checked(balance[field] - removed[field] + added[field]);
    await ctx.db.patch("balances", balance._id, totals);
  }
  const entryId = old?._id ?? (await ctx.db.insert("entries", next));
  if (old) await ctx.db.replace("entries", old._id, next);
  await ctx.db.insert("entryEvents", {
    ledgerId: next.ledgerId,
    entryId,
    kind,
    userId: ctx.user._id,
    snapshot: next,
  });
  return entryId;
}

/** The stored entry as plain fields, one save later. */
function revised(old: Doc<"entries">): Entry {
  const { _id, _creationTime, ...entry } = old;
  return { ...entry, revision: old.revision + 1 };
}

export const create = userMutation({
  args: { ledgerId: v.id("ledgers"), input: entryInput },
  returns: v.id("entries"),
  handler: async (ctx, { ledgerId, input }) =>
    save(
      ctx,
      null,
      {
        ...(await fields(ctx, ledgerId, input)),
        revision: 1,
        state: "active",
        createdBy: ctx.user._id,
      },
      "entryCreated",
    ),
});

export const revise = userMutation({
  args: {
    entryId: v.id("entries"),
    expectedRevision: v.number(),
    input: entryInput,
  },
  returns: v.id("entries"),
  handler: async (ctx, args) => {
    const old = await loaded(ctx, args.entryId, args.expectedRevision);
    if (old.state !== "active") throw new ConvexError("INVALID_ENTRY_STATE");
    if (old.kind !== args.input.kind)
      throw new ConvexError("ENTRY_KIND_CHANGED");
    const next = {
      ...revised(old),
      ...(await fields(ctx, old.ledgerId, args.input)),
    };
    // Editing the words of a payment keeps its confirmation.
    if (
      next.payload.type === "payment" &&
      old.payload.type === "payment" &&
      old.amountMinor === next.amountMinor &&
      old.payload.senderId === next.payload.senderId &&
      old.payload.recipientId === next.payload.recipientId
    )
      next.payload = old.payload;
    if (args.input.note === undefined) delete next.note;
    return save(ctx, old, next, "entryRevised");
  },
});

/** Voids an entry, or restores a voided one. Either way it stays in history. */
export const setVoided = userMutation({
  args: {
    entryId: v.id("entries"),
    expectedRevision: v.number(),
    voided: v.boolean(),
  },
  returns: v.id("entries"),
  handler: async (ctx, args) => {
    const old = await loaded(ctx, args.entryId, args.expectedRevision);
    if ((old.state === "voided") === args.voided)
      throw new ConvexError("INVALID_ENTRY_STATE");
    return save(
      ctx,
      old,
      { ...revised(old), state: args.voided ? "voided" : "active" },
      args.voided ? "entryVoided" : "entryRestored",
    );
  },
});

/** The recipient confirms a payment, or anyone in the group disputes it. */
export const verifyPayment = userMutation({
  args: {
    entryId: v.id("entries"),
    expectedRevision: v.number(),
    verification: v.union(v.literal("acknowledged"), v.literal("disputed")),
    disputeNote: v.optional(v.string()),
  },
  returns: v.id("entries"),
  handler: async (ctx, args) => {
    const old = await loaded(ctx, args.entryId, args.expectedRevision);
    if (old.state !== "active") throw new ConvexError("INVALID_ENTRY_STATE");
    if (old.payload.type !== "payment") throw new ConvexError("NOT_A_PAYMENT");
    const { senderId, recipientId } = old.payload;
    if (args.verification === "acknowledged") {
      const recipient = await ctx.db.get("participants", recipientId);
      if (recipient?.claimedUserId !== ctx.user._id)
        throw new ConvexError("FORBIDDEN");
    }
    return save(
      ctx,
      old,
      {
        ...revised(old),
        payload: {
          type: "payment",
          senderId,
          recipientId,
          verification: args.verification,
          ...(args.verification === "disputed" && args.disputeNote !== undefined
            ? {
                disputeNote: text(
                  args.disputeNote,
                  maxLength.disputeNote,
                  true,
                ),
              }
            : {}),
        },
      },
      "paymentVerified",
    );
  },
});

export const get = userQuery({
  args: { entryId: v.id("entries") },
  returns: schema.doc("entries"),
  handler: async (ctx, args) => {
    const entry = await ctx.db.get("entries", args.entryId);
    if (!entry) throw new ConvexError("ENTRY_NOT_FOUND");
    return entry;
  },
});

/** A group's entries, most recent day first. */
export const list = userQuery({
  args: { ledgerId: v.id("ledgers"), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(schema.doc("entries")),
  handler: async (ctx, args) =>
    ctx.db
      .query("entries")
      .withIndex("by_ledgerId_and_occurredOn", (q) =>
        q.eq("ledgerId", args.ledgerId),
      )
      .order("desc")
      .paginate(args.paginationOpts),
});

/** Every save of one entry, newest first. */
export const history = userQuery({
  args: { entryId: v.id("entries"), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(schema.doc("entryEvents")),
  handler: async (ctx, args) =>
    ctx.db
      .query("entryEvents")
      .withIndex("by_entryId", (q) => q.eq("entryId", args.entryId))
      .order("desc")
      .paginate(args.paginationOpts),
});
