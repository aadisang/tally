import { ConvexError } from "convex/values";
import { env } from "../_generated/server";

export function recoveryConfig() {
  const recoveryEpoch = env.TALLY_RECOVERY_EPOCH;
  const recoveryMode = env.TALLY_RECOVERY_MODE;
  if (
    !recoveryEpoch ||
    (recoveryMode !== "open" && recoveryMode !== "maintenance")
  )
    throw new ConvexError("RECOVERY_NOT_CONFIGURED");
  return {
    recoveryMode,
    recoveryEpoch,
    minimumCommandVersion: 1 as const,
    maximumCommandVersion: 1 as const,
  };
}
export function requireOpenRecovery() {
  const config = recoveryConfig();
  if (config.recoveryMode !== "open")
    throw new ConvexError("RECOVERY_MAINTENANCE");
  return config;
}
