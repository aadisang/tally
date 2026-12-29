import { maxCount, minCount } from "../config/limits";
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
    ENTRY_NOT_FOUND: "This entry is no longer available.",
    INVALID_PARTICIPANTS:
      `Choose between ${minCount.peoplePerGroup} and ${maxCount.peoplePerGroup} people for the group. Each entry must use people in this group.`,
    UNSUPPORTED_CURRENCY: "Choose a supported currency from the list.",
    INVALID_TEXT: "Check the description and note lengths.",
    REVISION_CONFLICT:
      "This expense changed. Open it again to review the latest version.",
    CURRENCY_CHANGED:
      "The group currency changed. Review this amount before you save it.",
    FORBIDDEN: "You no longer have permission to do this.",
    UNAUTHENTICATED: "Please sign in again.",
    ALLOCATION_MISMATCH: "Paid amounts and shares must each match the total.",
    INVALID_AMOUNT: "Check the amounts and try again.",
    INVALID_DATE: "Use a valid date in YYYY-MM-DD format.",
    LEDGER_LIMIT: "You have reached the group limit for this first release.",
  };
  if (code)
    return (
      messages[code] ??
      "This change could not be saved. Check the entry and try again."
    );
  return "We could not confirm the save. Check your connection and try again.";
}
