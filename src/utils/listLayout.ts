/**
 * A horizontal list that is pinned left-to-right says so to the list too.
 *
 * React Native's `VirtualizedList` decides which cells to draw from the
 * scroll offset, and reads that offset as counted from the RIGHT whenever
 * `I18nManager.isRTL` is true — the DEVICE's direction. The scroll view
 * under it goes by the Yoga `direction` of its own subtree. The app pins
 * some pagers `direction: 'ltr'` whatever the language (the muṣḥaf, whose
 * page order is its own; the day pagers, which mirror their pages
 * themselves), and on a phone set to Arabic or Urdu the two disagreed: the
 * scroll view opened on page 1, the list took the same number to mean
 * page 604 and drew the cells around that one, and the muṣḥaf was blank
 * (Play review, 2026-11-30, Galaxy A24 in Arabic). An English phone with
 * the app in Arabic never showed it, because there `isRTL` is false.
 *
 * `layoutRtl` is read by `patches/@react-native+virtualized-lists+*.patch`,
 * which lets a list answer for itself; without the prop the list asks
 * `I18nManager` as it always did. Spread on every `FlatList` whose wrapper
 * (or own style) carries `direction: 'ltr'` — `__tests__/listLayoutLtr.test.ts`
 * holds the two together.
 */
export const LIST_LAID_OUT_LTR: object = { layoutRtl: false };
