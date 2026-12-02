/**
 * The Log's day when the calendar day changes under it.
 *
 * The Log opens on today and stays on the day it was left on, which is
 * right for a day the user stepped back to — and wrong for "today" itself:
 * left open (or in the background) past midnight, it went on showing
 * yesterday under a "Back to today" link, and the first tap of the new day
 * landed on the old one. A screen that was on today follows today; a screen
 * that was on any other day stays where the user put it.
 */
export function followToday(selected: string, previousToday: string, today: string): string {
  return previousToday !== today && selected === previousToday ? today : selected;
}
