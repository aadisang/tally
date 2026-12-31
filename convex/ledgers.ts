import { ConvexError, v } from "convex/values";
import { currencyExponents } from "../src/config/currencies";
import { maxCount, maxLength, minCount } from "../src/config/limits";
import type { Doc } from "./_generated/dataModel";
import { userMutation, userQuery } from "./functions";
import { net, text, zeroTotals } from "./lib/money";
import schema from "./schema";

export const create = userMutation({
  args: {
    title: v.string(),
    currency: v.string(),
    participantNames: v.array(v.string()),
  },
  returns: v.id("ledgers"),
  handler: async (ctx, args) => {
    const { user } = ctx;
    const names = [
      user.displayName,
      ...args.participantNames.map((name) => text(name, maxLength.name)),
    ];
    if (
      names.length < minCount.peoplePerGroup ||
      names.length > maxCount.peoplePerGroup
    )
      throw new ConvexError("INVALID_PARTICIPANTS");
    if (!Object.hasOwn(currencyExponents, args.currency))
      throw new ConvexError("UNSUPPORTED_CURRENCY");
    const mine = await ctx.db
      .query("participants")
      .withIndex("by_claimedUserId", (q) => q.eq("claimedUserId", user._id))
      .take(maxCount.groupsPerPerson);
    if (mine.length >= maxCount.groupsPerPerson)
      throw new ConvexError("LEDGER_LIMIT");
    const ledgerId = await ctx.db.insert("ledgers", {
      title: text(args.title, maxLength.title),
      currency: args.currency,
      currencyExponent: currencyExponents[args.currency],
      createdBy: user._id,
    });
    for (const [index, displayName] of names.entries()) {
      const participantId = await ctx.db.insert("participants", {
        ledgerId,
        displayName,
        ...(index === 0 ? { claimedUserId: user._id } : {}),
      });
      await ctx.db.insert("balances", {
        ledgerId,
        participantId,
        ...zeroTotals(),
      });
    }
    return ledgerId;
  },
});

export const list = userQuery({
  args: {},
  returns: v.array(schema.doc("ledgers")),
  handler: async (ctx) => {
    const mine = await ctx.db
      .query("participants")
      .withIndex("by_claimedUserId", (q) => q.eq("claimedUserId", ctx.user._id))
      .take(maxCount.groupsPerPerson);
    const ledgers = await Promise.all(
      mine.map((person) => ctx.db.get("ledgers", person.ledgerId)),
    );
    return ledgers.filter(
      (ledger): ledger is Doc<"ledgers"> => ledger !== null,
    );
  },
});

/** Each of the person's groups, with their own balance in it. */
export const overview = userQuery({
  args: {},
  returns: v.array(
    v.object({ ledger: schema.doc("ledgers"), netMinor: v.number() }),
  ),
  handler: async (ctx) => {
    const mine = await ctx.db
      .query("participants")
      .withIndex("by_claimedUserId", (q) => q.eq("claimedUserId", ctx.user._id))
      .take(maxCount.groupsPerPerson);
    const rows = await Promise.all(
      mine.map(async (person) => {
        const ledger = await ctx.db.get("ledgers", person.ledgerId);
        const balance = await ctx.db
          .query("balances")
          .withIndex("by_ledgerId_and_participantId", (q) =>
            q.eq("ledgerId", person.ledgerId).eq("participantId", person._id),
          )
          .unique();
        return ledger && { ledger, netMinor: balance ? net(balance) : 0 };
      }),
    );
    return rows.filter((row) => row !== null);
  },
});

export const summary = userQuery({
  args: { ledgerId: v.id("ledgers") },
  returns: v.object({
    ledger: schema.doc("ledgers"),
    participants: v.array(schema.doc("participants")),
    balances: v.array(schema.doc("balances").extend({ netMinor: v.number() })),
  }),
  handler: async (ctx, { ledgerId }) => {
    const ledger = await ctx.db.get("ledgers", ledgerId);
    if (!ledger) throw new ConvexError("FORBIDDEN");
    const participants = await ctx.db
      .query("participants")
      .withIndex("by_ledgerId", (q) => q.eq("ledgerId", ledgerId))
      .take(maxCount.peoplePerGroup);
    const balances = await ctx.db
      .query("balances")
      .withIndex("by_ledgerId_and_participantId", (q) =>
        q.eq("ledgerId", ledgerId),
      )
      .take(maxCount.peoplePerGroup);
    return {
      ledger,
      participants,
      balances: balances.map((row) => ({ ...row, netMinor: net(row) })),
    };
  },
});
