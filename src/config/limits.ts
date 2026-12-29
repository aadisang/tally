/** Limits the app and the backend both enforce. */

/** Longest accepted text, in characters. */
export const maxLength = {
  title: 500,
  description: 500,
  disputeNote: 500,
  note: 4000,
  name: 100,
  locale: 64,
  timeZone: 100,
  authUserId: 128,
} as const;

export const maxCount = {
  groupsPerPerson: 50,
  peoplePerGroup: 50,
} as const;

export const minCount = {
  peoplePerGroup: 2,
} as const;

export const amount = {
  maxDecimalPlaces: 3,
  maxWholeDigits: 13,
  maxMinorUnits: 1_000_000_000_000n,
} as const;

/** Random bytes behind the Apple sign-in nonce. */
export const nonceBytes = 32;
