# Tally design system

Tally should feel like Apple made it: system type, native navigation, menus, pickers and symbols, and very little text. Family's wallet is the reference for the layout: one large figure anchors a screen, pill actions sit under it, and plain rows follow. A screen has no subtitles or helper copy; a label names a thing once.

## Native primitives

Prefer the platform control to a drawn one.

| Need | Control |
| --- | --- |
| Screen actions | `Stack.Toolbar` buttons and menus in the navigation bar |
| Icons | SF Symbols through `Icon` |
| Dates | SwiftUI compact `DatePicker` (`@expo/ui/swift-ui`) |
| Two or three exclusive options | SwiftUI segmented `Picker` |
| A choice from a long list | `ActionSheetIOS` |
| Destructive confirmation | `Alert.alert` with a destructive button |
| On/off | `Switch` |

## Colors

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` | `#FFFFFF` | `#000000` | Screen canvas and bars |
| `surface` | `#F4F4F6` | `#1C1C1E` | Sections and secondary pills |
| `fill` | `#E9E9EC` | `#2C2C2E` | Pressed rows |
| `foreground` | `#0B0B0C` | `#F5F5F7` | Primary text |
| `muted` | `#77777D` | `#98989F` | Labels, values, placeholders |
| `border` | `#DCDCE0` | `#38383A` | Hairline separators |
| `accent` | `#0088FF` | `#0A93FF` | Primary actions and selection |
| `danger` | `#E5372C` | `#FF453A` | Errors and destructive actions |
| `success` | `#1A9D49` | `#30D158` | Money owed to someone |
| `on-accent` | `#FFFFFF` | `#FFFFFF` | Text on filled actions |

A positive balance is `success`, a negative one is `foreground` with a minus sign, and zero is `muted`. Avatars take one of eight fixed hues from a stable seed.

## Type and layout

Text is set in Open Runde, a rounded cut of Inter, through the `Text` component in `src/components/ui/text.tsx`. The four weights in `assets/fonts` are embedded by the `expo-font` plugin, so a font change needs a native build. Amounts use tabular digits (`Money`). Native bars, menus and pickers keep the system font.

| Role | Size / line height | Use |
| --- | --- | --- |
| Caption | 13 / 18 | Rare metadata |
| Secondary | 15 / 20 | Section titles, hero labels, errors |
| Body | 17 / 22 | Rows, fields, buttons |
| Title | 22 / 28 | Empty states |
| Large | 34 / 41 | A screen heading without a figure |
| Hero | 56 / 62 | The one figure a screen is about |

Screens have 20-point gutters and 28 points between blocks. Sections have a 20-point continuous corner and 52-point rows separated by inset hairlines. Filled, tinted and contrast buttons are 50-point capsules.

## Haptics

| Call | When |
| --- | --- |
| `tap` | A filled or tinted button is pressed |
| `select` | A choice changes: a checkmark row, a segment, a menu pick |
| `success` | A save is confirmed by the server |
| `fail` | Validation or a save fails |
| `warn` | A destructive confirmation appears |

Navigation taps and native controls (switches, toolbar buttons, pickers) stay silent or use their own system feedback. `useIntent` fires `success` and `fail`, so screens do not repeat them.

## Motion

Motion is rare here on purpose: rows, lists and screen content appear without animation because they are seen many times a day. Navigation uses the native stack and sheet transitions.

| Moment | Motion |
| --- | --- |
| Pill button press | Scale to 0.97 and back, 150 ms, `easeOutQuad`. No bounce: a press applies no force |
| Welcome mark | Strokes draw top to bottom at 0, 95, 180 and 255 ms (420 ms each), then the strike draws left to right at 430 ms (480 ms), all `easeOut` |
| Welcome name | Fades up 10 points over 520 ms once the strike lands |
| Welcome button | None. The only action never waits for the intro |

Curves and the press duration live in `src/config/motion.ts`. Everything animates `transform` or `opacity` on the UI thread through Reanimated. With Reduce Motion on, the mark fades in complete, the name appears in place, and a press dims the button instead of shrinking it.
