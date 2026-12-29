import { httpRouter } from "convex/server";
import { authComponent, createAuth, trustedOrigins } from "./auth";

const http = httpRouter();
authComponent.registerRoutesLazy(http, createAuth, {
  cors: true,
  trustedOrigins: () => trustedOrigins(),
});
export default http;
