import { ConvexError } from "convex/values";

export function errorMessage(error: unknown): string {
  const data = error instanceof ConvexError ? error.data : null;
  const code =
    typeof data === "string"
      ? data
      : data && typeof data === "object" && "code" in data
        ? String(data.code)
        : "";
  const messages: Record<string, string> = {
    RECOVERY_EPOCH_CHANGED:
      "The service was restored. Review this entry before sending it again.",
    LEDGER_READ_ONLY: "This group is read-only.",
    ENTRY_NOT_FOUND: "This entry is no longer available.",
    INVALID_PARTICIPANTS:
      "Choose between 2 and 50 people for the group. Each entry must use people in this group.",
    UNSUPPORTED_CURRENCY: "Choose a supported currency from the list.",
    INVALID_TEXT: "Check the description and note lengths.",
    REVISION_CONFLICT:
      "This expense changed. Open it again to review the latest version.",
    CURRENCY_CHANGED:
      "The group currency changed. Review this amount before you save it.",
    CURRENCY_MISMATCH:
      "The group currency changed. Review this amount before you save it.",
    FORBIDDEN: "You no longer have permission to do this.",
    UNAUTHENTICATED: "Please sign in again.",
    ACCOUNT_UNAVAILABLE: "This account is unavailable.",
    RECOVERY_MAINTENANCE: "Tally is under maintenance. Please try again later.",
    RECOVERY_EPOCH_MISMATCH:
      "The service was restored. Review this entry before sending it again.",
    REVISION_REQUIRED: "Open the latest entry before changing it.",
    ALLOCATION_MISMATCH: "Paid amounts and shares must each match the total.",
    INVALID_SPLIT: "Check the shares. They must match the total.",
    INVALID_AMOUNT: "Check the amounts and try again.",
    INVALID_DATE: "Use a valid date in YYYY-MM-DD format.",
    LEDGER_LIMIT: "You have reached the group limit for this first release.",
    OPERATION_ID_REUSED:
      "This save conflicts with an earlier request. Open the entry again.",
  };
  if (code)
    return (
      messages[code] ??
      "This change could not be saved. Check the entry and try again."
    );
  return "We could not confirm the save. Keep this screen open and retry the same request.";
}
