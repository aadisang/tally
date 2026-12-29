import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import schema from "./schema";
import type { Doc } from "./_generated/dataModel";
import { requireUser } from "./lib/authz";
import { requireOpenRecovery } from "./lib/config";
import { requireLedgerAccess } from "./lib/access";
import {
  currencyExponents,
  digest,
  net,
  operationId,
  text,
  zeroTotals,
} from "./lib/money";

export const create = mutation({
  args: {
    title: v.string(),
    currency: v.string(),
    participantNames: v.array(v.string()),
    operationId: v.string(),
    recoveryEpoch: v.string(),
  },
  returns: v.id("ledgers"),
  handler: async (ctx, args) => {
    const config = requireOpenRecovery();
    if (args.recoveryEpoch !== config.recoveryEpoch)
      throw new ConvexError("RECOVERY_EPOCH_CHANGED");
    const user = await requireUser(ctx);
    operationId(args.operationId);
    const title = text(args.title, 500);
    const names = args.participantNames.map((name) => text(name, 100));
    if (names.length < 1 || names.length > 49)
      throw new ConvexError("INVALID_PARTICIPANTS");
    const exponent = Object.hasOwn(currencyExponents, args.currency)
      ? currencyExponents[args.currency]
      : undefined;
    if (exponent === undefined) throw new ConvexError("UNSUPPORTED_CURRENCY");
    const requestDigest = await digest({
      title,
      currency: args.currency,
      participantNames: names,
      recoveryEpoch: args.recoveryEpoch,
    });
    const prior = await ctx.db
      .query("ledgers")
      .withIndex("by_createdBy_and_createOperationId", (q) =>
        q.eq("createdBy", user._id).eq("createOperationId", args.operationId),
      )
      .unique();
    if (prior) {
      await requireLedgerAccess(ctx, prior._id);
      if (prior.createRequestDigest !== requestDigest)
        throw new ConvexError("OPERATION_ID_REUSED");
      return prior._id;
    }
    const existing = await ctx.db
      .query("ledgerAccess")
      .withIndex("by_userId_and_status", (q) =>
        q.eq("userId", user._id).eq("status", "active"),
      )
      .take(50);
    if (existing.length >= 50) throw new ConvexError("LEDGER_LIMIT");
    const now = Date.now();
    const ledgerId = await ctx.db.insert("ledgers", {
      schemaVersion: 1,
      kind: "group",
      title,
      currency: args.currency,
      currencyExponent: exponent,
      currencyLocked: false,
      status: "active",
      createdBy: user._id,
      ownerId: user._id,
      updatedAt: now,
      createOperationId: args.operationId,
      createRequestDigest: requestDigest,
    });
    const ownerParticipantId = await ctx.db.insert("participants", {
      schemaVersion: 1,
      ledgerId,
      displayName: user.displayName,
      claimedUserId: user._id,
      activeForNewEntries: true,
      createdBy: user._id,
      updatedAt: now,
    });
    const participantIds = [ownerParticipantId];
    for (const displayName of names)
      participantIds.push(
        await ctx.db.insert("participants", {
          schemaVersion: 1,
          ledgerId,
          displayName,
          activeForNewEntries: true,
          createdBy: user._id,
          updatedAt: now,
        }),
      );
    for (const participantId of participantIds)
      await ctx.db.insert("balances", {
        schemaVersion: 1,
        ledgerId,
        participantId,
        projectionVersion: 1,
        ...zeroTotals(),
      });
    await ctx.db.insert("ledgerAccess", {
      schemaVersion: 1,
      ledgerId,
      userId: user._id,
      role: "owner",
      status: "active",
      participantId: ownerParticipantId,
      grantedBy: user._id,
      updatedAt: now,
    });
    await ctx.db.insert("ledgerState", {
      schemaVersion: 1,
      ledgerId,
      sequence: 1,
      maintenance: "normal",
      projectionVersion: 1,
      capabilityGeneration: 1,
    });
    await ctx.db.insert("ledgerEvents", {
      schemaVersion: 1,
      ledgerId,
      seq: 1,
      kind: "ledgerChanged",
      actor: { kind: "user", userId: user._id },
      at: now,
      payload: {
        type: "ledger",
        title,
        status: "active",
        currency: args.currency,
        currencyExponent: exponent,
      },
    });
    return ledgerId;
  },
});
export const list = query({
  args: {},
  returns: v.array(schema.doc("ledgers")),
  handler: async (ctx) => {
    requireOpenRecovery();
    const user = await requireUser(ctx);
    const grants = await ctx.db
      .query("ledgerAccess")
      .withIndex("by_userId_and_status", (q) =>
        q.eq("userId", user._id).eq("status", "active"),
      )
      .take(50);
    const ledgers = await Promise.all(
      grants.map((grant) => ctx.db.get("ledgers", grant.ledgerId)),
    );
    return ledgers.filter(
      (ledger): ledger is Doc<"ledgers"> =>
        ledger !== null &&
        (ledger.status === "active" || ledger.status === "archived"),
    );
  },
});
export const overview = query({
  args: {},
  returns: v.array(
    v.object({ ledger: schema.doc("ledgers"), netMinor: v.number() }),
  ),
  handler: async (ctx) => {
    requireOpenRecovery();
    const user = await requireUser(ctx);
    const grants = await ctx.db
      .query("ledgerAccess")
      .withIndex("by_userId_and_status", (q) =>
        q.eq("userId", user._id).eq("status", "active"),
      )
      .take(50);
    const rows = await Promise.all(
      grants.map(async (grant) => {
        const ledger = await ctx.db.get("ledgers", grant.ledgerId);
        if (
          !ledger ||
          (ledger.status !== "active" && ledger.status !== "archived")
        )
          return null;
        const participantId = grant.participantId;
        const state = await ctx.db
          .query("ledgerState")
          .withIndex("by_ledgerId", (q) => q.eq("ledgerId", ledger._id))
          .unique();
        const balance =
          state && participantId
            ? await ctx.db
                .query("balances")
                .withIndex(
                  "by_ledgerId_and_projectionVersion_and_participantId",
                  (q) =>
                    q
                      .eq("ledgerId", ledger._id)
                      .eq("projectionVersion", state.projectionVersion)
                      .eq("participantId", participantId),
                )
                .unique()
            : null;
        return { ledger, netMinor: balance ? net(balance) : 0 };
      }),
    );
    return rows.filter((row) => row !== null);
  },
});
export const summary = query({
  args: { ledgerId: v.id("ledgers") },
  returns: v.object({
    ledger: schema.doc("ledgers"),
    participants: v.array(schema.doc("participants")),
    balances: v.array(schema.doc("balances").extend({ netMinor: v.number() })),
    sequence: v.number(),
    recoveryEpoch: v.string(),
  }),
  handler: async (ctx, { ledgerId }) => {
    const { ledger, state, config } = await requireLedgerAccess(ctx, ledgerId);
    const participants = await ctx.db
      .query("participants")
      .withIndex("by_ledgerId", (q) => q.eq("ledgerId", ledgerId))
      .take(50);
    const balances = await ctx.db
      .query("balances")
      .withIndex("by_ledgerId_and_projectionVersion_and_participantId", (q) =>
        q
          .eq("ledgerId", ledgerId)
          .eq("projectionVersion", state.projectionVersion),
      )
      .take(50);
    return {
      ledger,
      participants,
      balances: balances.map((row) => ({ ...row, netMinor: net(row) })),
      sequence: state.sequence,
      recoveryEpoch: config.recoveryEpoch,
    };
  },
});
