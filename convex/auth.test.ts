/// <reference types="vite/client" />
import betterAuthTest from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, components } from "./_generated/api";
import { APPLE_BUNDLE_ID } from "./auth";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  return t;
}

async function identity(
  t: ReturnType<typeof setup>,
  expiresAt = Date.now() + 3_600_000,
) {
  const now = Date.now();
  const user = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      model: "user",
      data: {
        name: "Alex",
        email: "alex@example.test",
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
        expiresAt,
        createdAt: now,
        updatedAt: now,
      },
    },
  });
  return {
    user,
    session,
    client: t.withIdentity({ subject: user._id, sessionId: session._id }),
  };
}

beforeEach(() => {
  vi.stubEnv("CONVEX_SITE_URL", "https://tally-test.convex.site");
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    "test-only-secret-with-at-least-32-characters",
  );
  vi.stubEnv("SITE_URL", "http://localhost:8081");
  vi.stubEnv("TALLY_RECOVERY_MODE", "open");
  vi.stubEnv("TALLY_RECOVERY_EPOCH", "test-epoch");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Tally user authentication", () => {
  test("requires a live component session, not a JWT identity alone", async () => {
    const t = setup();
    await expect(t.mutation(api.users.ensure, {})).rejects.toThrow(
      "UNAUTHENTICATED",
    );
    const { user } = await identity(t);
    await expect(
      t
        .withIdentity({ subject: user._id, sessionId: "missing" })
        .mutation(api.users.ensure, {}),
    ).rejects.toThrow("UNAUTHENTICATED");
  });

  test("bootstrap is idempotent and returns only an app profile", async () => {
    const t = setup();
    const { client } = await identity(t);
    await expect(client.query(api.users.me)).rejects.toThrow(
      "NOT_BOOTSTRAPPED",
    );
    const userId = await client.mutation(api.users.ensure, {
      displayName: " Alex ",
    });
    expect(
      await client.mutation(api.users.ensure, { displayName: "Overwrite" }),
    ).toBe(userId);
    expect(await client.query(api.users.me)).toEqual({
      id: userId,
      displayName: "Alex",
      locale: "en-US",
      timeZone: "UTC",
    });
    expect(await t.run((ctx) => ctx.db.query("users").take(2))).toHaveLength(1);
  });

  test("bootstrap does not restore a disabled or deleted mapping", async () => {
    const t = setup();
    const { client } = await identity(t);
    const userId = await client.mutation(api.users.ensure, {});
    for (const status of ["disabled", "deleting", "deleted"] as const) {
      await t.run((ctx) => ctx.db.patch("users", userId, { status }));
      await expect(client.mutation(api.users.ensure, {})).rejects.toThrow(
        "ACCOUNT_UNAVAILABLE",
      );
      await expect(client.query(api.users.me)).rejects.toThrow(
        "ACCOUNT_UNAVAILABLE",
      );
    }
  });

  test("expired and revoked sessions cannot access an existing profile", async () => {
    const t = setup();
    const { client, session } = await identity(t);
    await client.mutation(api.users.ensure, {});
    await t.mutation(components.betterAuth.adapter.updateOne, {
      input: {
        model: "session",
        where: [{ field: "_id", value: session._id }],
        update: { expiresAt: Date.now() - 1 },
      },
    });
    await expect(client.query(api.users.me)).rejects.toThrow("UNAUTHENTICATED");
    await t.mutation(components.betterAuth.adapter.deleteOne, {
      input: {
        model: "session",
        where: [{ field: "_id", value: session._id }],
      },
    });
    await expect(client.mutation(api.users.ensure, {})).rejects.toThrow(
      "UNAUTHENTICATED",
    );
  });

  test("recovery gate blocks private data but leaves public status available", async () => {
    const t = setup();
    const { client } = await identity(t);
    vi.stubEnv("TALLY_RECOVERY_MODE", "maintenance");
    await expect(client.mutation(api.users.ensure, {})).rejects.toThrow(
      "RECOVERY_MAINTENANCE",
    );
    expect(await t.query(api.clientConfig.get)).toMatchObject({
      recoveryMode: "maintenance",
      appleEnabled: false,
      emailEnabled: false,
    });
  });

  test("invalid profile locale and oversized names are rejected", async () => {
    const t = setup();
    const { client } = await identity(t);
    await expect(
      client.mutation(api.users.ensure, { timeZone: "Not/AZone" }),
    ).rejects.toThrow("INVALID_PROFILE");
    await expect(
      client.mutation(api.users.ensure, { displayName: "x".repeat(101) }),
    ).rejects.toThrow("INVALID_PROFILE");
  });
});

describe("native Apple token exchange", () => {
  async function appleFixture() {
    const t = setup();
    const keys = await generateKeyPair("RS256");
    const jwk = {
      ...(await exportJWK(keys.publicKey)),
      kid: "test-apple-key",
      alg: "RS256",
    };
    const realFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) === "https://appleid.apple.com/auth/keys")
          return Response.json({ keys: [jwk] });
        return realFetch(input, init);
      }),
    );
    const rawNonce = "a".repeat(64);
    const nonceBytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(rawNonce),
    );
    const nonce = Array.from(new Uint8Array(nonceBytes), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    const now = Math.floor(Date.now() / 1000);
    async function token(overrides: Record<string, unknown> = {}) {
      return new SignJWT({
        sub: "apple-subject",
        email: "alex@example.test",
        email_verified: true,
        nonce,
        iss: "https://appleid.apple.com",
        aud: APPLE_BUNDLE_ID,
        iat: now,
        exp: now + 600,
        ...overrides,
      })
        .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
        .sign(keys.privateKey);
    }
    async function signIn(idToken: { token: string; nonce?: string }) {
      return t.fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "tally://" },
        body: JSON.stringify({ provider: "apple", idToken }),
      });
    }
    return { t, rawNonce, token, signIn };
  }

  test("rejects missing nonce before verifying a token", async () => {
    const { signIn } = await appleFixture();
    const response = await signIn({ token: "not-a-token" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "APPLE_NONCE_REQUIRED",
    });
  });

  test.each([
    { nonce: "wrong" },
    { aud: "another.app" },
    { iss: "https://attacker.example" },
    { exp: 1 },
    { iat: 1 },
    { sub: undefined },
    { sub: "" },
    { email: undefined, nonce: "wrong" },
  ])("rejects invalid Apple claims %j", async (overrides) => {
    const { token, signIn, rawNonce } = await appleFixture();
    expect(
      (await signIn({ token: await token(overrides), nonce: rawNonce })).status,
    ).toBe(401);
  });

  test("rejects a changed token signature", async () => {
    const { token, signIn, rawNonce } = await appleFixture();
    const parts = (await token()).split(".");
    parts[2] = (parts[2][0] === "A" ? "B" : "A") + parts[2].slice(1);
    expect(
      (await signIn({ token: parts.join("."), nonce: rawNonce })).status,
    ).toBe(401);
  });

  test("accepts the native exchange and documents valid bearer replay", async () => {
    const { token, signIn, rawNonce } = await appleFixture();
    const idToken = { token: await token(), nonce: rawNonce };
    const first = await signIn(idToken);
    expect(first.status).toBe(200);
    const replay = await signIn(idToken);
    expect(replay.status).toBe(200);
    const result = await first.json();
    expect(result.user.emailVerified).toBe(true);
    expect(result.user.email).toBe("alex@example.test");
  });

  test("a returning Apple user can sign in without an email claim", async () => {
    const { token, signIn, rawNonce } = await appleFixture();
    const first = await signIn({ token: await token(), nonce: rawNonce });
    expect(first.status).toBe(200);
    const original = await first.json();
    const returning = await signIn({
      token: await token({ email: undefined, email_verified: undefined }),
      nonce: rawNonce,
    });
    expect(returning.status).toBe(200);
    expect((await returning.json()).user).toMatchObject({
      id: original.user.id,
      email: "alex@example.test",
      emailVerified: true,
    });
  });

  test.each([undefined, null, ""])(
    "missing Apple email %j uses an unverified placeholder without merging identities",
    async (email) => {
      const { token, signIn, rawNonce } = await appleFixture();
      const first = await signIn({
        token: await token({ email }),
        nonce: rawNonce,
      });
      expect(first.status).toBe(200);
      const original = await first.json();
      expect(original.user.email).toBe("apple-subject@apple.tally.invalid");
      expect(original.user.emailVerified).toBe(false);
      const other = await signIn({
        token: await token({ email, sub: "another-apple-subject" }),
        nonce: rawNonce,
      });
      expect(other.status).toBe(200);
      expect((await other.json()).user.id).not.toBe(original.user.id);
      const returning = await signIn({
        token: await token({ email }),
        nonce: rawNonce,
      });
      expect(returning.status).toBe(200);
      expect((await returning.json()).user.id).toBe(original.user.id);
    },
  );

  test("an Apple account first created without email remains the same account", async () => {
    const { token, signIn, rawNonce } = await appleFixture();
    const first = await signIn({
      token: await token({ email: undefined }),
      nonce: rawNonce,
    });
    expect(first.status).toBe(200);
    const original = await first.json();
    const returning = await signIn({ token: await token(), nonce: rawNonce });
    expect(returning.status).toBe(200);
    expect((await returning.json()).user.id).toBe(original.user.id);
  });

  test("the pinned verifier limits token age to one hour", async () => {
    const { token, signIn, rawNonce } = await appleFixture();
    const now = Math.floor(Date.now() / 1000);
    expect(
      (
        await signIn({
          token: await token({ iat: now - 3610 }),
          nonce: rawNonce,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await signIn({
          token: await token({ iat: now - 3590 }),
          nonce: rawNonce,
        })
      ).status,
    ).toBe(200);
  });

  test("does not link an existing email identity to Apple", async () => {
    const { t, token, signIn, rawNonce } = await appleFixture();
    await identity(t);
    const response = await signIn({ token: await token(), nonce: rawNonce });
    expect(response.ok).toBe(false);
    expect(await response.json()).toMatchObject({ code: "OAUTH_LINK_ERROR" });
  });

  test("maintenance blocks auth and browser Apple redirects are unavailable", async () => {
    const { t, signIn } = await appleFixture();
    const redirect = await t.fetch("/api/auth/sign-in/social", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "tally://" },
      body: JSON.stringify({ provider: "apple" }),
    });
    expect(redirect.status).toBe(400);
    vi.stubEnv("TALLY_RECOVERY_MODE", "maintenance");
    expect((await signIn({ token: "unused" })).status).toBe(503);
  });

  test("untrusted origins and explicit account linking are rejected", async () => {
    const { t, token, rawNonce } = await appleFixture();
    const response = await t.fetch("/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://untrusted.example",
      },
      body: JSON.stringify({
        provider: "apple",
        idToken: { token: await token(), nonce: rawNonce },
      }),
    });
    expect(response.status).toBe(403);
    const linking = await t.fetch("/api/auth/link-social", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "tally://" },
      body: JSON.stringify({ provider: "apple" }),
    });
    expect(linking.status).toBe(403);
    const email = await t.fetch("/api/auth/sign-in/email-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "tally://" },
      body: JSON.stringify({ email: "alex@example.test", otp: "123456" }),
    });
    expect(email.status).toBe(404);
  });
});
