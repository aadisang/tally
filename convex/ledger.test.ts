/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import betterAuthTest from "@convex-dev/better-auth/test";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, components } from "./_generated/api";
import schema from "./schema";
import type { Command } from "./lib/money";
import { boundedPagination } from "./lib/pagination";
const modules = import.meta.glob("./**/*.ts");
beforeEach(() => {
  vi.stubEnv("TALLY_RECOVERY_MODE", "open");
  vi.stubEnv("TALLY_RECOVERY_EPOCH", "test-epoch");
  vi.stubEnv("CONVEX_SITE_URL", "https://test.convex.site");
});
async function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  const now = Date.now();
  const authUser = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      model: "user",
      data: {
        name: "Owner",
        email: "owner@example.com",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      },
    },
  });
  const session = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      model: "session",
      data: {
        userId: authUser._id,
        token: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
        expiresAt: now + 3600000,
      },
    },
  });
  const owner = t.withIdentity({
    subject: authUser._id,
    sessionId: session._id,
  });
  await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      schemaVersion: 1,
      authUserId: authUser._id,
      displayName: "Owner",
      status: "active",
      locale: "en-US",
      timeZone: "UTC",
      updatedAt: now,
    });
  });
  const ledgerId = await owner.mutation(api.ledgers.create, {
    title: "Trip",
    currency: "USD",
    participantNames: ["Alex", "Sam"],
    recoveryEpoch: "test-epoch",
    operationId: crypto.randomUUID(),
  });
  const summary = await owner.query(api.ledgers.summary, { ledgerId });
  const ids = summary.participants.map((p) => p._id);
  function expense(amountMinor = 100): Command {
    return {
      ledgerId,
      operationId: crypto.randomUUID(),
      commandVersion: 1,
      recoveryEpoch: "test-epoch",
      operation: {
        type: "create",
        input: {
          kind: "expense",
          occurredOn: "2026-10-07",
          description: "Dinner",
          currency: "USD",
          amountMinor,
          payers: [{ participantId: ids[0], amountMinor }],
          split: { method: "equal", participantIds: [...ids].reverse() },
        },
      },
    };
  }
  return { t, owner, ledgerId, ids, expense, session };
}
describe("transactional ledger", () => {
  test("equal split uses stable IDs and sums to the exact amount", async () => {
    const { owner, ledgerId, ids, expense } = await setup();
    const result = await owner.mutation(api.entries.execute, {
      command: expense(),
    });
    const entry = await owner.query(api.entries.get, {
      entryId: result.entryId,
    });
    expect(entry.payload.type).toBe("expense");
    if (entry.payload.type !== "expense") throw new Error("wrong payload");
    expect(entry.payload.beneficiaries).toEqual(
      [...ids].sort().map((participantId, i) => ({
        participantId,
        amountMinor: i === 0 ? 34 : 33,
      })),
    );
    const summary = await owner.query(api.ledgers.summary, { ledgerId });
    expect(summary.balances.reduce((s, b) => s + b.netMinor, 0)).toBe(0);
  });
  test("overview reports the signed-in person's balance per group", async () => {
    const { owner, ledgerId, expense } = await setup();
    await owner.mutation(api.entries.execute, { command: expense(90) });
    const summary = await owner.query(api.ledgers.summary, { ledgerId });
    const mine = summary.participants.find((p) => p.claimedUserId);
    const expected = summary.balances.find(
      (b) => b.participantId === mine?._id,
    )?.netMinor;
    expect(expected).not.toBe(0);
    expect(await owner.query(api.ledgers.overview, {})).toMatchObject([
      { ledger: { _id: ledgerId }, netMinor: expected },
    ]);
  });
  test("canonical retry adds one event and receipt; changed intent is rejected", async () => {
    const { t, owner, ledgerId, expense } = await setup();
    const command = expense();
    const first = await owner.mutation(api.entries.execute, { command });
    if (
      command.operation.type !== "create" ||
      command.operation.input.kind !== "expense" ||
      command.operation.input.split.method !== "equal"
    )
      throw new Error("bad fixture");
    command.operation.input.split.participantIds.reverse();
    command.operation.input.description = " Dinner\r\n";
    expect(await owner.mutation(api.entries.execute, { command })).toEqual(
      first,
    );
    command.operation.input.description = "Changed";
    await expect(
      owner.mutation(api.entries.execute, { command }),
    ).rejects.toThrow("OPERATION_ID_REUSED");
    const receipts = await t.run((ctx) =>
      ctx.db
        .query("commandReceipts")
        .withIndex("by_ledgerId", (q) => q.eq("ledgerId", ledgerId))
        .take(10),
    );
    expect(receipts).toHaveLength(1);
    const history = await owner.query(api.history.list, {
      ledgerId,
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(history.page).toHaveLength(2);
  });
  test("revise, void, restore preserve exact totals and reject stale changes", async () => {
    const { owner, ledgerId, expense } = await setup();
    let result = await owner.mutation(api.entries.execute, {
      command: expense(),
    });
    const newer = expense(207);
    if (newer.operation.type !== "create") throw new Error("bad fixture");
    const revise: Command = {
      ...newer,
      operation: {
        type: "revise",
        entryId: result.entryId,
        expectedRevision: 1,
        input: newer.operation.input,
      },
    };
    result = await owner.mutation(api.entries.execute, { command: revise });
    await expect(
      owner.mutation(api.entries.execute, {
        command: { ...revise, operationId: crypto.randomUUID() },
      }),
    ).rejects.toThrow("REVISION_CONFLICT");
    const command: Command = {
      ...expense(),
      operation: { type: "void", entryId: result.entryId, expectedRevision: 2 },
    };
    result = await owner.mutation(api.entries.execute, { command });
    let summary = await owner.query(api.ledgers.summary, { ledgerId });
    expect(
      summary.balances.every(
        (b) => b.paidMinor === 0 && b.shareMinor === 0 && b.netMinor === 0,
      ),
    ).toBe(true);
    await expect(
      owner.mutation(api.entries.execute, {
        command: {
          ...command,
          operationId: crypto.randomUUID(),
          operation: {
            type: "void",
            entryId: result.entryId,
            expectedRevision: 3,
          },
        },
      }),
    ).rejects.toThrow("INVALID_ENTRY_STATE");
    result = await owner.mutation(api.entries.execute, {
      command: {
        ...command,
        operationId: crypto.randomUUID(),
        operation: {
          type: "restore",
          entryId: result.entryId,
          expectedRevision: 3,
        },
      },
    });
    summary = await owner.query(api.ledgers.summary, { ledgerId });
    expect(summary.balances.reduce((s, b) => s + b.paidMinor, 0)).toBe(207);
    expect(result.revision).toBe(4);
  });
  test("rejects fractional amounts, invalid date, duplicate people, foreign IDs and currency without writes", async () => {
    const { owner, ledgerId, ids, expense } = await setup();
    for (const amount of [0, 0.1, Number.MAX_SAFE_INTEGER, NaN, Infinity])
      await expect(
        owner.mutation(api.entries.execute, { command: expense(amount) }),
      ).rejects.toThrow();
    for (const override of [
      { currency: "EUR" },
      { occurredOn: "2026-02-30" },
      { split: { method: "equal" as const, participantIds: [ids[0], ids[0]] } },
    ]) {
      const command = expense();
      if (command.operation.type !== "create") throw new Error("fixture");
      Object.assign(command.operation.input, override);
      await expect(
        owner.mutation(api.entries.execute, { command }),
      ).rejects.toThrow();
    }
    const otherId = await owner.mutation(api.ledgers.create, {
      title: "Other",
      currency: "USD",
      participantNames: ["Else"],
      recoveryEpoch: "test-epoch",
      operationId: crypto.randomUUID(),
    });
    const other = await owner.query(api.ledgers.summary, { ledgerId: otherId });
    const command = expense();
    if (
      command.operation.type !== "create" ||
      command.operation.input.kind !== "expense"
    )
      throw new Error("fixture");
    command.operation.input.payers = [
      { participantId: other.participants[0]._id, amountMinor: 100 },
    ];
    await expect(
      owner.mutation(api.entries.execute, { command }),
    ).rejects.toThrow("INVALID_PARTICIPANTS");
    const summary = await owner.query(api.ledgers.summary, { ledgerId });
    expect(summary.sequence).toBe(1);
    expect(summary.ledger.currencyLocked).toBe(false);
  });
  test("payments affect sender/recipient and acknowledgement adds no money", async () => {
    const { owner, ledgerId, ids, expense } = await setup();
    const summary = await owner.query(api.ledgers.summary, { ledgerId });
    const claimed = summary.participants.find((p) => p.claimedUserId)!;
    const other = ids.find((id) => id !== claimed._id)!;
    const command: Command = {
      ...expense(),
      operation: {
        type: "create",
        input: {
          kind: "payment",
          occurredOn: "2026-10-07",
          description: "Paid",
          currency: "USD",
          amountMinor: 150,
          senderId: other,
          recipientId: claimed._id,
        },
      },
    };
    let result = await owner.mutation(api.entries.execute, { command });
    const before = (await owner.query(api.ledgers.summary, { ledgerId }))
      .balances;
    result = await owner.mutation(api.entries.execute, {
      command: {
        ...command,
        operationId: crypto.randomUUID(),
        operation: {
          type: "verifyPayment",
          entryId: result.entryId,
          expectedRevision: 1,
          verification: "acknowledged",
        },
      },
    });
    const after = (await owner.query(api.ledgers.summary, { ledgerId }))
      .balances;
    expect(after).toEqual(before);
    expect(after.find((b) => b.participantId === other)?.netMinor).toBe(150);
    expect(after.find((b) => b.participantId === claimed._id)?.netMinor).toBe(
      -150,
    );
  });
  test("revoked grants block reads and retries; recovery epochs reject stale writes", async () => {
    const { t, owner, ledgerId, expense } = await setup();
    const command = expense();
    await owner.mutation(api.entries.execute, { command });
    await expect(t.query(api.ledgers.summary, { ledgerId })).rejects.toThrow();
    await expect(
      owner.mutation(api.entries.execute, {
        command: { ...command, recoveryEpoch: "old" },
      }),
    ).rejects.toThrow("RECOVERY_EPOCH_CHANGED");
    await t.run(async (ctx) => {
      const grant = await ctx.db
        .query("ledgerAccess")
        .withIndex("by_ledgerId_and_status", (q) =>
          q.eq("ledgerId", ledgerId).eq("status", "active"),
        )
        .unique();
      await ctx.db.patch("ledgerAccess", grant!._id, {
        status: "revoked",
        revokedAt: Date.now(),
      });
    });
    await expect(
      owner.query(api.ledgers.summary, { ledgerId }),
    ).rejects.toThrow("FORBIDDEN");
    await expect(
      owner.mutation(api.entries.execute, { command }),
    ).rejects.toThrow("FORBIDDEN");
  });
  test("exact allocations validate both vectors and receipt lookup is actor scoped", async () => {
    const { owner, ledgerId, ids, expense } = await setup();
    const command = expense();
    if (
      command.operation.type !== "create" ||
      command.operation.input.kind !== "expense"
    )
      throw new Error("fixture");
    command.operation.input.split = {
      method: "exact",
      shares: [
        { participantId: ids[0], amountMinor: 1 },
        { participantId: ids[1], amountMinor: 99 },
      ],
    };
    const result = await owner.mutation(api.entries.execute, { command });
    expect(
      await owner.query(api.commands.status, {
        ledgerId,
        operationId: command.operationId,
        acceptedEpoch: "test-epoch",
        currentRecoveryEpoch: "test-epoch",
      }),
    ).toMatchObject({ state: "accepted", result });
    expect(
      await owner.query(api.commands.status, {
        ledgerId,
        operationId: command.operationId,
        acceptedEpoch: "old",
        currentRecoveryEpoch: "test-epoch",
      }),
    ).toMatchObject({ state: "unknown" });
  });
  test("parallel duplicate commands commit exactly once", async () => {
    const { t, owner, ledgerId, expense } = await setup();
    const command = expense();
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        owner.mutation(api.entries.execute, { command }),
      ),
    );
    expect(new Set(results.map((result) => result.entryId)).size).toBe(1);
    const summary = await owner.query(api.ledgers.summary, { ledgerId });
    expect(summary.sequence).toBe(2);
    expect(summary.balances.reduce((sum, row) => sum + row.paidMinor, 0)).toBe(
      100,
    );
    const receipts = await t.run((ctx) =>
      ctx.db
        .query("commandReceipts")
        .withIndex("by_ledgerId", (q) => q.eq("ledgerId", ledgerId))
        .take(20),
    );
    expect(receipts).toHaveLength(1);
  });
  test("concurrent corrections accept one revision and keep history consistent", async () => {
    const { owner, ledgerId, expense } = await setup();
    const first = await owner.mutation(api.entries.execute, {
      command: expense(),
    });
    const corrections = [201, 305].map((amount) => {
      const command = expense(amount);
      if (command.operation.type !== "create") throw new Error("fixture");
      return {
        ...command,
        operation: {
          type: "revise" as const,
          entryId: first.entryId,
          expectedRevision: 1,
          input: command.operation.input,
        },
      };
    });
    const results = await Promise.allSettled(
      corrections.map((command) =>
        owner.mutation(api.entries.execute, { command }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const entry = await owner.query(api.entries.get, {
      entryId: first.entryId,
    });
    const summary = await owner.query(api.ledgers.summary, { ledgerId });
    expect(entry.revision).toBe(2);
    expect(summary.sequence).toBe(3);
    expect(summary.balances.reduce((sum, row) => sum + row.paidMinor, 0)).toBe(
      entry.amountMinor,
    );
    expect(summary.balances.reduce((sum, row) => sum + row.shareMinor, 0)).toBe(
      entry.amountMinor,
    );
  });
  test("authenticated outsiders cannot read entries or histories", async () => {
    const { t, owner, ledgerId, expense } = await setup();
    const first = await owner.mutation(api.entries.execute, {
      command: expense(),
    });
    const now = Date.now();
    const user = await t.mutation(components.betterAuth.adapter.create, {
      input: {
        model: "user",
        data: {
          name: "Outsider",
          email: "outsider@example.com",
          emailVerified: true,
          createdAt: now,
          updatedAt: now,
        },
      },
    });
    const session = await t.mutation(components.betterAuth.adapter.create, {
      input: {
        model: "session",
        data: {
          userId: user._id,
          token: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
          expiresAt: now + 3600000,
        },
      },
    });
    const outsider = t.withIdentity({
      subject: user._id,
      sessionId: session._id,
    });
    await t.run((ctx) =>
      ctx.db.insert("users", {
        schemaVersion: 1,
        authUserId: user._id,
        displayName: "Outsider",
        status: "active",
        locale: "en-US",
        timeZone: "UTC",
        updatedAt: now,
      }),
    );
    await expect(
      outsider.query(api.entries.get, { entryId: first.entryId }),
    ).rejects.toThrow("FORBIDDEN");
    await expect(
      outsider.query(api.history.list, {
        ledgerId,
        paginationOpts: { cursor: null, numItems: 20 },
      }),
    ).rejects.toThrow("FORBIDDEN");
    await expect(
      outsider.mutation(api.entries.execute, { command: expense() }),
    ).rejects.toThrow("FORBIDDEN");
  });
  test("owner cannot acknowledge another represented person's receipt", async () => {
    const { owner, ids, expense } = await setup();
    const command: Command = {
      ...expense(),
      operation: {
        type: "create",
        input: {
          kind: "payment",
          occurredOn: "2026-10-07",
          description: "Paid",
          currency: "USD",
          amountMinor: 150,
          senderId: ids[0],
          recipientId: ids[1],
        },
      },
    };
    const result = await owner.mutation(api.entries.execute, { command });
    await expect(
      owner.mutation(api.entries.execute, {
        command: {
          ...command,
          operationId: crypto.randomUUID(),
          operation: {
            type: "verifyPayment",
            entryId: result.entryId,
            expectedRevision: 1,
            verification: "acknowledged",
          },
        },
      }),
    ).rejects.toThrow("FORBIDDEN");
  });
  test("ledger creation retries return the same group and detect changed input", async () => {
    const { owner } = await setup();
    const input = {
      title: "Second",
      currency: "USD",
      participantNames: ["Peer"],
      recoveryEpoch: "test-epoch",
      operationId: crypto.randomUUID(),
    };
    const first = await owner.mutation(api.ledgers.create, input);
    expect(await owner.mutation(api.ledgers.create, input)).toBe(first);
    await expect(
      owner.mutation(api.ledgers.create, { ...input, title: "Third" }),
    ).rejects.toThrow("OPERATION_ID_REUSED");
  });
  test("old recovery epochs cannot create a group", async () => {
    const { owner } = await setup();
    await expect(
      owner.mutation(api.ledgers.create, {
        title: "Stale",
        currency: "USD",
        participantNames: ["Peer"],
        operationId: crypto.randomUUID(),
        recoveryEpoch: "old",
      }),
    ).rejects.toThrow("RECOVERY_EPOCH_CHANGED");
    expect(await owner.query(api.ledgers.list, {})).toHaveLength(1);
  });
  test("uppercase operation IDs cannot create duplicate commands or groups", async () => {
    const { owner, expense } = await setup();
    const command = expense();
    command.operationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    await owner.mutation(api.entries.execute, { command });
    await expect(
      owner.mutation(api.entries.execute, {
        command: { ...command, operationId: command.operationId.toUpperCase() },
      }),
    ).rejects.toThrow("INVALID_OPERATION_ID");
    await expect(
      owner.mutation(api.ledgers.create, {
        title: "Invalid",
        currency: "USD",
        participantNames: ["Peer"],
        operationId: command.operationId.toUpperCase(),
        recoveryEpoch: "test-epoch",
      }),
    ).rejects.toThrow("INVALID_OPERATION_ID");
  });
  test("pagination caps scans even with client end cursors and large limits", async () => {
    expect(
      boundedPagination({
        numItems: 20,
        cursor: "start",
        endCursor: "end",
        id: 4,
        maximumRowsRead: 1000000,
        maximumBytesRead: 100000000,
      }),
    ).toEqual({
      numItems: 20,
      cursor: "start",
      endCursor: "end",
      id: 4,
      maximumRowsRead: 50,
      maximumBytesRead: 2097152,
    });
    expect(
      boundedPagination({
        numItems: 20,
        cursor: null,
        maximumRowsRead: 10,
        maximumBytesRead: 1000,
      }),
    ).toMatchObject({ maximumRowsRead: 10, maximumBytesRead: 1000 });
    const { owner, ledgerId } = await setup();
    for (const paginationOpts of [
      { numItems: 51, cursor: null },
      { numItems: 20, cursor: null, maximumRowsRead: NaN },
      { numItems: 20, cursor: null, maximumBytesRead: -1 },
    ]) {
      await expect(
        owner.query(api.entries.list, { ledgerId, paginationOpts }),
      ).rejects.toThrow();
      await expect(
        owner.query(api.history.list, { ledgerId, paginationOpts }),
      ).rejects.toThrow();
    }
  });
  test("entry history reads only its own revisions and rejects a foreign entry scope", async () => {
    const { owner, ledgerId, expense } = await setup();
    const first = await owner.mutation(api.entries.execute, {
      command: expense(),
    });
    await owner.mutation(api.entries.execute, { command: expense(200) });
    const history = await owner.query(api.history.list, {
      ledgerId,
      entryId: first.entryId,
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(history.page).toHaveLength(1);
    expect(history.page[0].entryId).toBe(first.entryId);
    const otherLedger = await owner.mutation(api.ledgers.create, {
      title: "Else",
      currency: "USD",
      participantNames: ["Peer"],
      operationId: crypto.randomUUID(),
      recoveryEpoch: "test-epoch",
    });
    await expect(
      owner.query(api.history.list, {
        ledgerId: otherLedger,
        entryId: first.entryId,
        paginationOpts: { numItems: 20, cursor: null },
      }),
    ).rejects.toThrow("ENTRY_NOT_FOUND");
  });
});
