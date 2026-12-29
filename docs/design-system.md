# Tally design system

Tally should feel at home on an iPhone: system type, native navigation and Apple sign-in, clear hierarchy, and room to breathe. The existing blue tally mark is the brand. Neutral surfaces keep the focus on people and amounts.

## Implementation

- `src/globals.css` is the source of truth for theme tokens. Uniwind's `@theme` defines typography, spacing, and radii; `@layer theme` with `@variant light` and `@variant dark` defines semantic colors.
- `src/components/ui.tsx` provides the shared controls: `Page`, `Card`, `Heading`, `Label`, `Field`, `Button`, `Notice`, and `Loading`.
- `src/lib/theme.ts` bridges the CSS colors to native navigation with `useCSSVariable`. It does not maintain a second palette.
- `src/components/auth/welcome-screen.tsx` owns the welcome composition. `sign-in.tsx` beside it retains the Apple authentication flow and error handling.
- Appearance follows the device. No independent theme setting is introduced.

## Colors

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` | `#F5F5F2` | `#111110` | Screen canvas |
| `surface` | `#FFFFFF` | `#1C1C1A` | Grouped cards and navigation |
| `foreground` | `#191919` | `#EEEEEC` | Primary text |
| `muted` | `#65655F` | `#A6A6A0` | Supporting text and placeholders |
| `border` | `#DEDED8` | `#343431` | Subtle boundaries |
| `accent` | `#006BC7` | `#52B1FF` | Interactive text and primary actions |
| `danger` | `#BD3027` | `#FF8278` | Errors and destructive actions |
| `success` | `#237843` | `#77D294` | Positive status, when required |
| `on-accent` | `#FFFFFF` | `#111110` | Text on filled actions |
| `dot` | `#DEDED8` | `#242422` | Welcome decoration only |

`brand` is the icon's blue, `#0091FF`. It is a decorative brand color; `accent` provides better text contrast. `icon-background` is `#111110`, sampled directly from the existing icon. Both native splash appearances use this same color, avoiding a visible rectangle around the existing splash asset. The app's normal light appearance remains light.

## Type and layout

Use the platform system font. Do not specify a custom font family or disable text scaling.

| Role | Size / line height | Example |
| --- | --- | --- |
| Caption | 13 / 18 | Short metadata |
| Secondary | 15 / 22 | Help text, errors |
| Body | 17 / 25 | Forms, amounts, controls |
| Title | 22 / 28 | Section headings |
| Display | 40 / 46 | Welcome wordmark only |

Spacing uses a 4-point unit. Standard screens have 20-point gutters and 20-point section gaps. Cards use 20-point padding and 16-point internal gaps. A standard card has a 22-point continuous corner; fields and filled buttons use 14 points. The welcome icon uses 48 points. The native Apple button is a capsule.

Controls have at least 44-point targets. Fields are at least 48 points; filled primary actions and Apple sign-in are at least 56 points. Heights may grow with text. Screens scroll when the keyboard, a short device, or larger text needs more space. Data and errors remain selectable.

## Components

```tsx
<Card>
  <Heading>New group</Heading>
  <Label secondary>A trip, a household, or a meal.</Label>
  <Field label="Group name" value={name} onChangeText={setName} />
  <Button title="Create group" variant="filled" onPress={save} />
  <Notice message={error} />
</Card>
```

Use one filled primary action per section. `Button` defaults to a plain accent action for secondary operations. `destructive` uses the danger color. Put related fields in one card; avoid a card for every line of text. Native stack titles remain the page titles.

Use semantic classes (`bg-surface`, `text-foreground`, `text-muted`) instead of raw colors in components. Keep every appearance's token names identical. Only use `useCSSVariable` for APIs that need actual values, such as navigation. Non-style native color props use Uniwind's `accent-` bindings, such as `colorClassName="accent-accent"`.

## Welcome screen

The Linear reference informs the centered icon, spacious welcome text, and bottom action. Tally keeps its existing mark and blue, with a faint, static dot pattern and a brief entrance fade. The fade respects Reduce Motion. There is no looping decoration.

Apple sign-in remains the real native control. The optional group name field opens on demand; closing it clears the override and restores the Apple name. Loading, disabled, unavailable, and error states remain in the same layout. No invented terms links or additional sign-in providers are shown.

## Delivery plan

The product phases remain in [Backend architecture → Build sequence](research/tally-backend-architecture-2026-10-07.md#build-sequence). The [Stage A implementation note](research/stage-a-implementation.md) records its scope and release gates. This design system refines that UI foundation; it does not mark later backend stages complete.

## References

Researched with Exa against primary documentation:

- [Uniwind global CSS and semantic tokens](https://docs.uniwind.dev/theming/global-css)
- [System appearance and theme behavior](https://docs.uniwind.dev/theming/basics)
- [Reading CSS variables for native APIs](https://docs.uniwind.dev/api/use-css-variable)

Native splash configuration changes need a new development build. Screen styling updates can load through Metro in a compatible existing build.

## Verification

Checked in a rebuilt iPhone 17 Pro simulator on iOS 26.5: light and dark appearance, accessibility text sizing, scrolling, native name entry, and closing the optional name field. The welcome screen applies explicit safe-area padding because its navigation header is hidden; automatic scroll insets would count that space twice.

The iOS native build and JavaScript export pass. All 48 regression tests, TypeScript, and lint pass. React Doctor reports no issues in the changed components. Normal text, supporting text, errors, and primary action colors exceed 4.5:1 contrast against their intended backgrounds in both themes. The generated iOS splash color set contains `#111110` for both appearances.
