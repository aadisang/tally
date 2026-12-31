import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { entryFields, totalsFields } from "./lib/validators";

export default defineSchema({
  users: defineTable({
    authUserId: v.string(),
    displayName: v.string(),
    locale: v.string(),
    timeZone: v.string(),
  }).index("by_authUserId", ["authUserId"]),
  ledgers: defineTable({
    title: v.string(),
    currency: v.string(),
    currencyExponent: v.number(),
    createdBy: v.id("users"),
  }),
  // A person in a group. One claimed by a user makes that user a member.
  participants: defineTable({
    ledgerId: v.id("ledgers"),
    displayName: v.string(),
    claimedUserId: v.optional(v.id("users")),
  })
    .index("by_ledgerId", ["ledgerId"])
    .index("by_ledgerId_and_claimedUserId", ["ledgerId", "claimedUserId"])
    .index("by_claimedUserId", ["claimedUserId"]),
  entries: defineTable(entryFields).index("by_ledgerId_and_occurredOn", [
    "ledgerId",
    "occurredOn",
  ]),
  // One row per save of an entry, with the entry as it was saved.
  entryEvents: defineTable({
    ledgerId: v.id("ledgers"),
    entryId: v.id("entries"),
    kind: v.union(
      v.literal("entryCreated"),
      v.literal("entryRevised"),
      v.literal("entryVoided"),
      v.literal("entryRestored"),
      v.literal("paymentVerified"),
    ),
    userId: v.id("users"),
    snapshot: v.object(entryFields),
  }).index("by_entryId", ["entryId"]),
  // Running totals per person, kept in step with entries.
  balances: defineTable({
    ledgerId: v.id("ledgers"),
    participantId: v.id("participants"),
    ...totalsFields,
  }).index("by_ledgerId_and_participantId", ["ledgerId", "participantId"]),
});
