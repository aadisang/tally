import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  actor,
  commandResult,
  entryFields,
  totalsFields,
} from "./lib/validators";

const version = { schemaVersion: v.literal(1) };
export default defineSchema({
  tasks: defineTable({ text: v.string() }),
  users: defineTable({
    ...version,
    authUserId: v.string(),
    displayName: v.string(),
    status: v.union(
      v.literal("active"),
      v.literal("deleting"),
      v.literal("deleted"),
      v.literal("disabled"),
    ),
    locale: v.string(),
    timeZone: v.string(),
    updatedAt: v.number(),
    deletionRequestedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
  })
    .index("by_authUserId", ["authUserId"])
    .index("by_status", ["status"]),
  ledgers: defineTable({
    ...version,
    kind: v.union(v.literal("group"), v.literal("direct")),
    title: v.string(),
    currency: v.string(),
    currencyExponent: v.number(),
    currencyLocked: v.boolean(),
    status: v.union(
      v.literal("active"),
      v.literal("archived"),
      v.literal("importing"),
      v.literal("deleting"),
    ),
    createdBy: v.id("users"),
    ownerId: v.id("users"),
    updatedAt: v.number(),
    archivedAt: v.optional(v.number()),
    createOperationId: v.optional(v.string()),
    createRequestDigest: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_ownerId", ["ownerId"])
    .index("by_createdBy_and_createOperationId", [
      "createdBy",
      "createOperationId",
    ]),
  participants: defineTable({
    ...version,
    ledgerId: v.id("ledgers"),
    displayName: v.string(),
    claimedUserId: v.optional(v.id("users")),
    activeForNewEntries: v.boolean(),
    createdBy: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_ledgerId", ["ledgerId"])
    .index("by_ledgerId_and_claimedUserId", ["ledgerId", "claimedUserId"]),
  ledgerAccess: defineTable({
    ...version,
    ledgerId: v.id("ledgers"),
    userId: v.id("users"),
    role: v.union(v.literal("owner"), v.literal("editor"), v.literal("viewer")),
    status: v.union(v.literal("active"), v.literal("revoked")),
    participantId: v.optional(v.id("participants")),
    grantedBy: v.id("users"),
    updatedAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index("by_ledgerId_and_userId", ["ledgerId", "userId"])
    .index("by_userId_and_status", ["userId", "status"])
    .index("by_ledgerId_and_status", ["ledgerId", "status"]),
  entries: defineTable(entryFields)
    .index("by_ledgerId_and_state_and_occurredOn", [
      "ledgerId",
      "state",
      "occurredOn",
    ])
    .index("by_ledgerId_and_lastSeq", ["ledgerId", "lastSeq"]),
  ledgerEvents: defineTable({
    ...version,
    ledgerId: v.id("ledgers"),
    seq: v.number(),
    kind: v.union(
      v.literal("entryCreated"),
      v.literal("entryRevised"),
      v.literal("entryVoided"),
      v.literal("entryRestored"),
      v.literal("paymentVerified"),
      v.literal("ledgerChanged"),
      v.literal("participantChanged"),
    ),
    actor,
    at: v.number(),
    entryId: v.optional(v.id("entries")),
    revision: v.optional(v.number()),
    payload: v.union(
      v.object({ type: v.literal("entry"), snapshot: v.object(entryFields) }),
      v.object({
        type: v.literal("ledger"),
        title: v.string(),
        status: v.string(),
        currency: v.string(),
        currencyExponent: v.number(),
      }),
      v.object({
        type: v.literal("participant"),
        participantId: v.id("participants"),
        displayName: v.string(),
        claimedUserId: v.optional(v.id("users")),
        activeForNewEntries: v.boolean(),
      }),
    ),
  })
    .index("by_ledgerId_and_seq", ["ledgerId", "seq"])
    .index("by_entryId_and_revision", ["entryId", "revision"]),
  balances: defineTable({
    ...version,
    ledgerId: v.id("ledgers"),
    participantId: v.id("participants"),
    projectionVersion: v.number(),
    ...totalsFields,
  }).index("by_ledgerId_and_projectionVersion_and_participantId", [
    "ledgerId",
    "projectionVersion",
    "participantId",
  ]),
  ledgerState: defineTable({
    ...version,
    ledgerId: v.id("ledgers"),
    sequence: v.number(),
    maintenance: v.union(
      v.literal("normal"),
      v.literal("rebuilding"),
      v.literal("deleting"),
    ),
    projectionVersion: v.number(),
    capabilityGeneration: v.number(),
  }).index("by_ledgerId", ["ledgerId"]),
  commandReceipts: defineTable({
    ...version,
    ledgerId: v.id("ledgers"),
    actorKey: v.string(),
    operationId: v.string(),
    commandVersion: v.number(),
    recoveryEpoch: v.string(),
    requestDigest: v.string(),
    result: commandResult,
    acceptedAt: v.number(),
  })
    .index("by_actorKey_and_operationId", ["actorKey", "operationId"])
    .index("by_ledgerId", ["ledgerId"]),
});
