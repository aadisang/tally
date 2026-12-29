import React, { useEffect } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AuthBoundary, useAppAuth } from "./auth-boundary";

const state = vi.hoisted(() => ({
  auth: { isLoading: true, isAuthenticated: false },
  config: { recoveryMode: "open", recoveryEpoch: "epoch-1", appleEnabled: true },
  session: { data: null as null | { user: { id: string } }, isPending: true, isRefetching: false, error: null as null | { status: number }, refetch: vi.fn() },
  ensure: vi.fn(),
}));
vi.mock("convex/react", () => ({ useConvexAuth: () => state.auth, useQuery: () => state.config, useMutation: () => state.ensure }));
vi.mock("../lib/auth-client", () => ({ authClient: { useSession: () => state.session, signOut: vi.fn() } }));
vi.mock("./sign-in", async () => {
  const { createElement } = await import("react");
  return { SignIn: () => createElement("form") };
});
vi.mock("./ui", async () => {
  const { createElement } = await import("react");
  const wrapper = ({ children }: { children?: React.ReactNode }) => createElement("section", null, children);
  return { Page: wrapper, Empty: wrapper, Loading: () => createElement("progress"), Notice: ({ message }: { message: string }) => createElement("aside", null, message), Button: ({ title, onPress }: { title: string; onPress: () => void }) => createElement("button", { onClick: onPress }, title) };
});
let mounted = 0;
let unmounted = 0;
let renderer: ReactTestRenderer | undefined;
function Navigator() {
  const auth = useAppAuth();
  useEffect(() => { mounted++; return () => { unmounted++; }; }, []);
  return React.createElement("nav", { ready: auth.ready }, auth.ready ? React.createElement("main") : auth.screen);
}
const tree = () => React.createElement(AuthBoundary, null, React.createElement(Navigator));
async function render() {
  await act(async () => { if (renderer) renderer.update(tree()); else renderer = create(tree()); });
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubGlobal("__DEV__", false);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  state.auth = { isLoading: true, isAuthenticated: false };
  state.session = { data: null, isPending: true, isRefetching: false, error: null, refetch: vi.fn().mockResolvedValue(undefined) };
  state.ensure.mockReset().mockResolvedValue("app-user");
  mounted = unmounted = 0;
});
afterEach(async () => {
  await act(async () => renderer?.unmount());
  renderer = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("an interrupted initial session check is restarted after mount", async () => {
  await render();
  expect(state.session.refetch).toHaveBeenCalledTimes(1);
  expect(renderer!.root.findByType("nav").props.ready).toBe(false);
});

test("startup, sign-in, profile bootstrap, and sign-out keep one navigator mounted", async () => {
  await render();
  state.session.isPending = false;
  state.auth.isLoading = false;
  await render();
  expect(renderer!.root.findAllByType("form")).toHaveLength(1);
  let finish!: (value: string) => void;
  state.ensure.mockImplementation(() => new Promise<string>(resolve => { finish = resolve; }));
  state.session.data = { user: { id: "apple-user" } };
  state.auth.isAuthenticated = true;
  await render();
  expect(renderer!.root.findAllByType("main")).toHaveLength(0);
  await act(async () => finish("app-user"));
  expect(renderer!.root.findAllByType("main")).toHaveLength(1);
  state.auth.isAuthenticated = false;
  state.session.data = null;
  await render();
  expect(renderer!.root.findAllByType("form")).toHaveLength(1);
  expect(mounted).toBe(1);
  expect(unmounted).toBe(0);
});

test("a failed session check shows a working retry action", async () => {
  state.session.isPending = false;
  state.session.error = { status: 503 };
  await render();
  expect(renderer!.root.findAllByType("progress")).toHaveLength(0);
  await act(async () => renderer!.root.findByType("button").props.onClick());
  expect(state.session.refetch).toHaveBeenCalledTimes(1);
});

test("profile timeout permits retry without granting private routes", async () => {
  vi.useFakeTimers();
  state.auth = { isLoading: false, isAuthenticated: true };
  state.session.isPending = false;
  state.session.data = { user: { id: "apple-user" } };
  state.ensure.mockImplementation(() => new Promise(() => {}));
  await render();
  await act(async () => { vi.advanceTimersByTime(20_000); });
  expect(renderer!.root.findAllByType("main")).toHaveLength(0);
  expect(renderer!.root.findByType("aside").children.join("")).toContain("longer than expected");
  state.ensure.mockResolvedValue("app-user");
  await act(async () => renderer!.root.findAllByType("button")[0].props.onClick());
  expect(renderer!.root.findAllByType("main")).toHaveLength(1);
});
