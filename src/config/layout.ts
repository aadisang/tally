/** Sizes in points that have no design token. */
export const iconSize = { sm: 13, md: 17, lg: 28, xl: 52 } as const;

export const avatarSize = { sm: 28, md: 32, lg: 44 } as const;
/** Initial's font size as a share of the avatar. */
export const avatarInitialRatio = 0.42;

export const amountFontSize = 64;
export const multilineMinHeight = 88;
export const pickerHeight = 32;

/** The welcome mark. Proportions measured from assets/images/icon.png. */
export const welcome = {
  markSize: 132,
  strokeRatio: 0.164,
  lengthRatio: 1.3,
  strikeTopRatio: 0.473,
  strikeAngle: "-24.9deg",
  paddingBottom: 16,
} as const;
