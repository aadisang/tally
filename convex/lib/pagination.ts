import { paginationOptsValidator } from "convex/server";
import { ConvexError, type Infer } from "convex/values";
type PaginationOptions = Infer<typeof paginationOptsValidator>;

// Keep Convex's cursor/split metadata, but never let a client raise scan budgets.
export function boundedPagination(
  options: PaginationOptions,
): PaginationOptions {
  if (
    !Number.isSafeInteger(options.numItems) ||
    options.numItems < 1 ||
    options.numItems > 50
  )
    throw new ConvexError("INVALID_PAGE_SIZE");
  const cap = (value: number | undefined, maximum: number) => {
    if (value === undefined) return maximum;
    if (!Number.isSafeInteger(value) || value < 1)
      throw new ConvexError("INVALID_PAGE_LIMIT");
    return Math.min(value, maximum);
  };
  return {
    ...options,
    maximumRowsRead: cap(options.maximumRowsRead, 50),
    maximumBytesRead: cap(options.maximumBytesRead, 2 * 1024 * 1024),
  };
}
