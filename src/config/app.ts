/** Identity of the app, and what a new account or group starts with. */
export const scheme = "tally";
export const bundleId = "com.aadisanghvi.tally";

export const defaults = {
  currency: "USD",
  locale: "en-US",
  timeZone: "UTC",
  displayName: "Tally member",
} as const;
