import { v } from "convex/values";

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
export const verification = v.union(
  v.literal("selfReported"),
  v.literal("acknowledged"),
  v.literal("disputed"),
);
export const payload = v.union(
  v.object({
    type: v.literal("expense"),
    payers: v.array(allocation),
    beneficiaries: v.array(allocation),
    splitInput,
  }),
  v.object({
    type: v.literal("payment"),
    senderId: v.id("participants"),
    recipientId: v.id("participants"),
    verification,
    disputeNote: v.optional(v.string()),
  }),
);
export const entryFields = {
  ledgerId: v.id("ledgers"),
  kind: v.union(v.literal("expense"), v.literal("payment")),
  /** Counts saves, so a stale edit can be refused. */
  revision: v.number(),
  state: v.union(v.literal("active"), v.literal("voided")),
  occurredOn: v.string(),
  description: v.string(),
  note: v.optional(v.string()),
  currency: v.string(),
  amountMinor: v.number(),
  payload,
  createdBy: v.id("users"),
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
export const totalsFields = {
  paidMinor: v.number(),
  shareMinor: v.number(),
  sentMinor: v.number(),
  receivedMinor: v.number(),
};
