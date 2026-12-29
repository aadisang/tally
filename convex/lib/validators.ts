import { v } from "convex/values";

export const actor = v.object({
  kind: v.literal("user"),
  userId: v.id("users"),
});
export const allocation = v.object({
  participantId: v.id("participants"),
  amountMinor: v.number(),
});
export const splitInput = v.union(
  v.object({
    method: v.literal("equal"),
    participantIds: v.array(v.id("participants")),
  }),
  v.object({ method: v.literal("exact"), shares: v.array(allocation) }),
);
export const changeReason = v.object({
  kind: v.literal("undo"),
  eventId: v.id("ledgerEvents"),
});
export const paymentPayload = v.object({
  type: v.literal("payment"),
  senderId: v.id("participants"),
  recipientId: v.id("participants"),
  verification: v.union(
    v.literal("selfReported"),
    v.literal("acknowledged"),
    v.literal("disputed"),
  ),
  verifiedBy: v.optional(v.id("users")),
  verifiedAt: v.optional(v.number()),
  disputeNote: v.optional(v.string()),
});
export const moneyPayload = v.union(
  v.object({
    type: v.literal("expense"),
    payers: v.array(allocation),
    beneficiaries: v.array(allocation),
    splitInput,
    algorithmVersion: v.literal(1),
  }),
  paymentPayload,
);
export const entryFields = {
  schemaVersion: v.literal(1),
  ledgerId: v.id("ledgers"),
  kind: v.union(v.literal("expense"), v.literal("payment")),
  revision: v.number(),
  state: v.union(v.literal("active"), v.literal("voided")),
  occurredOn: v.string(),
  description: v.string(),
  category: v.optional(v.string()),
  note: v.optional(v.string()),
  currency: v.string(),
  amountMinor: v.number(),
  payload: moneyPayload,
  author: actor,
  lastActor: actor,
  createdAt: v.number(),
  updatedAt: v.number(),
  lastSeq: v.number(),
  changeReason: v.optional(changeReason),
  source: v.object({ kind: v.literal("manual") }),
};
const inputFields = {
  occurredOn: v.string(),
  description: v.string(),
  note: v.optional(v.string()),
  currency: v.string(),
  amountMinor: v.number(),
};
export const entryInput = v.union(
  v.object({
    ...inputFields,
    kind: v.literal("expense"),
    category: v.optional(v.string()),
    payers: v.array(allocation),
    split: splitInput,
  }),
  v.object({
    ...inputFields,
    kind: v.literal("payment"),
    senderId: v.id("participants"),
    recipientId: v.id("participants"),
  }),
);
export const entryCommand = v.object({
  ledgerId: v.id("ledgers"),
  operationId: v.string(),
  commandVersion: v.number(),
  recoveryEpoch: v.string(),
  changeReason: v.optional(changeReason),
  operation: v.union(
    v.object({ type: v.literal("create"), input: entryInput }),
    v.object({
      type: v.literal("revise"),
      entryId: v.id("entries"),
      expectedRevision: v.number(),
      input: entryInput,
    }),
    v.object({
      type: v.literal("void"),
      entryId: v.id("entries"),
      expectedRevision: v.number(),
    }),
    v.object({
      type: v.literal("restore"),
      entryId: v.id("entries"),
      expectedRevision: v.number(),
    }),
    v.object({
      type: v.literal("verifyPayment"),
      entryId: v.id("entries"),
      expectedRevision: v.number(),
      verification: v.union(v.literal("acknowledged"), v.literal("disputed")),
      disputeNote: v.optional(v.string()),
    }),
  ),
});
export const commandResult = v.object({
  entryId: v.id("entries"),
  revision: v.number(),
  seq: v.number(),
  recoveryEpoch: v.string(),
});
export const totalsFields = {
  paidMinor: v.number(),
  shareMinor: v.number(),
  sentMinor: v.number(),
  receivedMinor: v.number(),
};
