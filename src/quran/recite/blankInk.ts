/**
 * The ink of a word left blank in its place (reciting from memory).
 *
 * NOT 'transparent'. React Native's text on Android keeps a colour as a
 * number and reads 0 as "no colour set", and transparent IS 0 — so a word
 * given `color: 'transparent'` is drawn in the ink of the text around it.
 * Hide changed the bar and the page stayed readable. One step of alpha is a
 * colour like any other, and nobody can see it.
 */
export const BLANK_INK = '#00000001';
