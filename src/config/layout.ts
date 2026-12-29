/** Sizes in points that have no design token. */
export const space = { sm: 8, md: 12, lg: 24 } as const;

export const busyOpacity = 0.5;

export const appleButton = { height: 56, cornerRadius: 28 } as const;

export const welcome = {
  dotColumns: 10,
  dotRows: 16,
  /** Below this height, or above this text scale, the mark shrinks. */
  compactHeight: 700,
  compactFontScale: 1.3,
  compactMark: 164,
  maxMark: 224,
  markWidthRatio: 0.57,
  paddingTop: space.lg,
  paddingBottom: space.md,
} as const;
