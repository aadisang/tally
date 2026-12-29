import { ConvexError, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { entryFields, entryInput, entryCommand } from "./validators";
import { v } from "convex/values";
const entryValidator = v.object(entryFields);
export type Entry = Infer<typeof entryValidator>;
export type Input = Infer<typeof entryInput>;
export type Command = Infer<typeof entryCommand>;
export type Totals = {
  paidMinor: number;
  shareMinor: number;
  sentMinor: number;
  receivedMinor: number;
};
export const zeroTotals = (): Totals => ({
  paidMinor: 0,
  shareMinor: 0,
  sentMinor: 0,
  receivedMinor: 0,
});
export const currencyExponents: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  CAD: 2,
  AUD: 2,
  NZD: 2,
  INR: 2,
  CHF: 2,
  CNY: 2,
  HKD: 2,
  SGD: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3,
};
export function checked(value: number) {
  if (!Number.isSafeInteger(value)) throw new ConvexError("INVALID_AMOUNT");
  return value;
}
export function amount(value: number) {
  checked(value);
  if (value < 0 || value > 1e12) throw new ConvexError("INVALID_AMOUNT");
  return value;
}
export function text(value: string, max: number, allowEmpty = false) {
  const result = value.replace(/\r\n?/g, "\n").trim();
  if (
    (!allowEmpty && !result) ||
    result.length > max ||
    new TextEncoder().encode(result).length > max * 4
  )
    throw new ConvexError("INVALID_TEXT");
  return result;
}
export function operationId(value: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      value,
    )
  )
    throw new ConvexError("INVALID_OPERATION_ID");
}
function unique(ids: Id<"participants">[]) {
  if (ids.length < 1 || ids.length > 50 || new Set(ids).size !== ids.length)
    throw new ConvexError("INVALID_PARTICIPANTS");
}
function allocations(
  rows: { participantId: Id<"participants">; amountMinor: number }[],
  total: number,
) {
  unique(rows.map((r) => r.participantId));
  const normalized = rows
    .map((r) => ({ ...r, amountMinor: amount(r.amountMinor) }))
    .sort((a, b) =>
      a.participantId < b.participantId
        ? -1
        : a.participantId > b.participantId
          ? 1
          : 0,
    );
  if (normalized.reduce((sum, r) => checked(sum + r.amountMinor), 0) !== total)
    throw new ConvexError("ALLOCATION_MISMATCH");
  return normalized;
}
export function normalizeInput(input: Input): Input {
  amount(input.amountMinor);
  if (!input.amountMinor) throw new ConvexError("INVALID_AMOUNT");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.occurredOn) ||
    !Number.isFinite(Date.parse(input.occurredOn)) ||
    new Date(input.occurredOn).toISOString().slice(0, 10) !== input.occurredOn
  )
    throw new ConvexError("INVALID_DATE");
  const base = {
    ...input,
    description: text(input.description, 500),
    ...(input.note !== undefined ? { note: text(input.note, 4000, true) } : {}),
  };
  if (base.kind === "payment") {
    if (base.senderId === base.recipientId)
      throw new ConvexError("INVALID_PARTICIPANTS");
    return base;
  }
  if (
    base.category !== undefined &&
    !["food", "travel", "transport", "home", "entertainment", "other"].includes(
      base.category,
    )
  )
    throw new ConvexError("INVALID_CATEGORY");
  const payers = allocations(base.payers, base.amountMinor);
  if (base.split.method === "exact")
    return {
      ...base,
      payers,
      split: {
        method: "exact",
        shares: allocations(base.split.shares, base.amountMinor),
      },
    };
  unique(base.split.participantIds);
  return {
    ...base,
    payers,
    split: {
      method: "equal",
      participantIds: [...base.split.participantIds].sort(),
    },
  };
}
export function payloadFor(input: Input): Entry["payload"] {
  if (input.kind === "payment")
    return {
      type: "payment",
      senderId: input.senderId,
      recipientId: input.recipientId,
      verification: "selfReported",
    };
  const split = input.split;
  const beneficiaries =
    split.method === "exact"
      ? split.shares
      : split.participantIds.map((participantId, index) => ({
          participantId,
          amountMinor:
            Math.floor(input.amountMinor / split.participantIds.length) +
            (index < input.amountMinor % split.participantIds.length ? 1 : 0),
        }));
  return {
    type: "expense",
    payers: input.payers,
    beneficiaries,
    splitInput: input.split,
    algorithmVersion: 1,
  };
}
export function entryEffects(
  entry: Entry | null,
): Map<Id<"participants">, Totals> {
  const result = new Map<Id<"participants">, Totals>();
  if (!entry || entry.state === "voided") return result;
  const add = (id: Id<"participants">, field: keyof Totals, value: number) => {
    const total = result.get(id) ?? zeroTotals();
    total[field] = checked(total[field] + value);
    result.set(id, total);
  };
  if (entry.payload.type === "expense") {
    for (const row of entry.payload.payers)
      add(row.participantId, "paidMinor", row.amountMinor);
    for (const row of entry.payload.beneficiaries)
      add(row.participantId, "shareMinor", row.amountMinor);
  } else {
    add(entry.payload.senderId, "sentMinor", entry.amountMinor);
    add(entry.payload.recipientId, "receivedMinor", entry.amountMinor);
  }
  return result;
}
export function net(total: Totals) {
  return checked(
    checked(checked(total.paidMinor - total.shareMinor) + total.sentMinor) -
      total.receivedMinor,
  );
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
export async function digest(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(value)));
  if (bytes.byteLength > 65536) throw new ConvexError("COMMAND_TOO_LARGE");
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
