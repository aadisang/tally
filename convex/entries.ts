import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import schema from "./schema";
import { requireLedgerAccess } from "./lib/access";
import { boundedPagination } from "./lib/pagination";
import {
  checked,
  digest,
  entryEffects,
  net,
  normalizeInput,
  operationId,
  payloadFor,
  text,
  zeroTotals,
  type Entry,
  type Command,
  type Totals,
} from "./lib/money";
import { commandResult, entryCommand } from "./lib/validators";

export const execute = mutation({
  args: { command: entryCommand },
  returns: commandResult,
  handler: async (ctx, { command: raw }) => {
    const { user, ledger, access, state, config } = await requireLedgerAccess(
      ctx,
      raw.ledgerId,
    );
    operationId(raw.operationId);
    if (raw.recoveryEpoch !== config.recoveryEpoch)
      throw new ConvexError("RECOVERY_EPOCH_CHANGED");
    const command: Command = {
      ...raw,
      operation:
        raw.operation.type === "create" || raw.operation.type === "revise"
          ? { ...raw.operation, input: normalizeInput(raw.operation.input) }
          : raw.operation.type === "verifyPayment" &&
              raw.operation.disputeNote !== undefined
            ? {
                ...raw.operation,
                disputeNote: text(raw.operation.disputeNote, 500, true),
              }
            : raw.operation,
    };
    const { operationId: _operationId, ...digestInput } = command;
    const requestDigest = await digest(digestInput);
    const actorKey = `user:${user._id}`;
    const receipt = await ctx.db
      .query("commandReceipts")
      .withIndex("by_actorKey_and_operationId", (q) =>
        q.eq("actorKey", actorKey).eq("operationId", command.operationId),
      )
      .unique();
    if (receipt) {
      if (
        receipt.requestDigest !== requestDigest ||
        receipt.ledgerId !== ledger._id
      )
        throw new ConvexError("OPERATION_ID_REUSED");
      return receipt.result;
    }
    if (command.commandVersion !== 1)
      throw new ConvexError("UNSUPPORTED_COMMAND_VERSION");
    const op = command.operation;
    if (
      ledger.status !== "active" ||
      state.maintenance !== "normal" ||
      (access.role === "viewer" && op.type !== "verifyPayment")
    )
      throw new ConvexError("LEDGER_READ_ONLY");
    let old: Doc<"entries"> | null = null;
    if (op.type !== "create") {
      old = await ctx.db.get("entries", op.entryId);
      if (!old || old.ledgerId !== ledger._id)
        throw new ConvexError("ENTRY_NOT_FOUND");
      if (
        !Number.isSafeInteger(op.expectedRevision) ||
        old.revision !== op.expectedRevision
      )
        throw new ConvexError("REVISION_CONFLICT");
      if ((op.type === "restore") !== (old.state === "voided"))
        throw new ConvexError("INVALID_ENTRY_STATE");
    }
    if (command.changeReason) {
      if (!old || op.type === "verifyPayment")
        throw new ConvexError("INVALID_UNDO");
      const event = await ctx.db.get(
        "ledgerEvents",
        command.changeReason.eventId,
      );
      if (!event || event.ledgerId !== ledger._id || event.entryId !== old._id)
        throw new ConvexError("INVALID_UNDO");
    }
    const now = Date.now();
    const seq = checked(state.sequence + 1);
    const actor = { kind: "user" as const, userId: user._id };
    let next: Entry;
    let eventKind: Doc<"ledgerEvents">["kind"];
    if (op.type === "create" || op.type === "revise") {
      const input = op.input;
      if (input.currency !== ledger.currency)
        throw new ConvexError("CURRENCY_CHANGED");
      if (old && old.kind !== input.kind)
        throw new ConvexError("ENTRY_KIND_CHANGED");
      const payload = payloadFor(input);
      const ids =
        payload.type === "expense"
          ? [...payload.payers, ...payload.beneficiaries].map(
              (row) => row.participantId,
            )
          : [payload.senderId, payload.recipientId];
      for (const id of new Set(ids)) {
        const participant = await ctx.db.get("participants", id);
        if (
          !participant ||
          participant.ledgerId !== ledger._id ||
          !participant.activeForNewEntries
        )
          throw new ConvexError("INVALID_PARTICIPANTS");
      }
      if (
        payload.type === "payment" &&
        old?.payload.type === "payment" &&
        old.amountMinor === input.amountMinor &&
        old.payload.senderId === payload.senderId &&
        old.payload.recipientId === payload.recipientId
      )
        Object.assign(payload, old.payload);
      next = {
        schemaVersion: 1,
        ledgerId: ledger._id,
        kind: input.kind,
        revision: old ? checked(old.revision + 1) : 1,
        state: "active",
        occurredOn: input.occurredOn,
        description: input.description,
        ...(input.kind === "expense" && input.category !== undefined
          ? { category: input.category }
          : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        currency: input.currency,
        amountMinor: input.amountMinor,
        payload,
        author: old?.author ?? actor,
        lastActor: actor,
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
        lastSeq: seq,
        ...(command.changeReason ? { changeReason: command.changeReason } : {}),
        source: old?.source ?? { kind: "manual" },
      };
      eventKind = old ? "entryRevised" : "entryCreated";
    } else {
      if (!old) throw new ConvexError("ENTRY_NOT_FOUND");
      const { _id, _creationTime, changeReason: _reason, ...snapshot } = old;
      next = {
        ...snapshot,
        revision: checked(old.revision + 1),
        lastActor: actor,
        updatedAt: now,
        lastSeq: seq,
        ...(command.changeReason ? { changeReason: command.changeReason } : {}),
      };
      if (op.type === "verifyPayment") {
        if (old.payload.type !== "payment")
          throw new ConvexError("NOT_A_PAYMENT");
        const sender = await ctx.db.get("participants", old.payload.senderId);
        const recipient = await ctx.db.get(
          "participants",
          old.payload.recipientId,
        );
        if (
          op.verification === "acknowledged" &&
          (recipient?.claimedUserId !== user._id ||
            access.participantId !== recipient._id)
        )
          throw new ConvexError("FORBIDDEN");
        if (
          op.verification === "disputed" &&
          access.role === "viewer" &&
          !(
            sender?.claimedUserId === user._id &&
            access.participantId === sender._id
          ) &&
          !(
            recipient?.claimedUserId === user._id &&
            access.participantId === recipient._id
          )
        )
          throw new ConvexError("FORBIDDEN");
        if (op.verification === "acknowledged" && op.disputeNote !== undefined)
          throw new ConvexError("INVALID_VERIFICATION");
        next.payload = {
          type: "payment",
          senderId: old.payload.senderId,
          recipientId: old.payload.recipientId,
          verification: op.verification,
          ...(op.verification === "acknowledged"
            ? { verifiedBy: user._id, verifiedAt: now }
            : op.disputeNote !== undefined
              ? { disputeNote: op.disputeNote }
              : {}),
        };
        eventKind = "paymentVerified";
      } else {
        next.state = op.type === "void" ? "voided" : "active";
        eventKind = op.type === "void" ? "entryVoided" : "entryRestored";
      }
    }
    const before = entryEffects(old);
    const after = entryEffects(next);
    for (const participantId of new Set<Id<"participants">>([
      ...before.keys(),
      ...after.keys(),
    ])) {
      const balance = await ctx.db
        .query("balances")
        .withIndex("by_ledgerId_and_projectionVersion_and_participantId", (q) =>
          q
            .eq("ledgerId", ledger._id)
            .eq("projectionVersion", state.projectionVersion)
            .eq("participantId", participantId),
        )
        .unique();
      if (!balance) throw new ConvexError("BALANCE_MISSING");
      const previous = before.get(participantId) ?? zeroTotals();
      const current = after.get(participantId) ?? zeroTotals();
      const totals = zeroTotals();
      for (const field of Object.keys(totals) as (keyof Totals)[])
        totals[field] = checked(
          checked(balance[field] - previous[field]) + current[field],
        );
      if (Object.values(totals).some((value) => value < 0))
        throw new ConvexError("BALANCE_CORRUPT");
      net(totals);
      await ctx.db.patch("balances", balance._id, totals);
    }
    const entryId = old?._id ?? (await ctx.db.insert("entries", next));
    if (old) await ctx.db.replace("entries", old._id, next);
    await ctx.db.patch("ledgerState", state._id, { sequence: seq });
    if (!ledger.currencyLocked)
      await ctx.db.patch("ledgers", ledger._id, { currencyLocked: true });
    await ctx.db.insert("ledgerEvents", {
      schemaVersion: 1,
      ledgerId: ledger._id,
      seq,
      kind: eventKind,
      actor,
      at: now,
      entryId,
      revision: next.revision,
      payload: { type: "entry", snapshot: next },
    });
    const result = {
      entryId,
      revision: next.revision,
      seq,
      recoveryEpoch: config.recoveryEpoch,
    };
    await ctx.db.insert("commandReceipts", {
      schemaVersion: 1,
      ledgerId: ledger._id,
      actorKey,
      operationId: command.operationId,
      commandVersion: command.commandVersion,
      recoveryEpoch: config.recoveryEpoch,
      requestDigest,
      result,
      acceptedAt: now,
    });
    return result;
  },
});
export const get = query({
  args: { entryId: v.id("entries") },
  returns: schema.doc("entries"),
  handler: async (ctx, { entryId }) => {
    const entry = await ctx.db.get("entries", entryId);
    if (!entry) throw new ConvexError("ENTRY_NOT_FOUND");
    await requireLedgerAccess(ctx, entry.ledgerId);
    return entry;
  },
});
export const list = query({
  args: { ledgerId: v.id("ledgers"), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(schema.doc("entries")),
  handler: async (ctx, args) => {
    await requireLedgerAccess(ctx, args.ledgerId);
    return ctx.db
      .query("entries")
      .withIndex("by_ledgerId_and_lastSeq", (q) =>
        q.eq("ledgerId", args.ledgerId),
      )
      .order("desc")
      .paginate(boundedPagination(args.paginationOpts));
  },
});
