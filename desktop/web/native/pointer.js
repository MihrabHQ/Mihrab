/**
 * A row of cards moved by dragging it with the mouse.
 *
 * A finger pushes a sideways row along; a mouse has a wheel that goes up and
 * down. Dragging the row did nothing, and letting go opened the card under the
 * pointer, so the last cards of a row could not be reached at all. Here a drag
 * moves the row and is not a press. Rows that page (the muṣḥaf, Today's days)
 * have controls of their own and are left alone.
 */
const STARTS_AT = 6;

/** The row under the pointer that can go sideways, if there is one. */
function rowOf(target) {
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    const style = getComputedStyle(el);
    if (!/auto|scroll/.test(style.overflowX)) continue;
    return style.scrollSnapType === 'none' ? el : null;
  }
  return null;
}

let drag = null;

document.addEventListener('mousedown', e => {
  drag = null;
  if (e.button !== 0 || (e.target instanceof Element && e.target.closest('input, textarea, [role="slider"]'))) return;
  const row = rowOf(e.target);
  if (row) drag = { row, x: e.clientX, from: row.scrollLeft, moved: false };
}, true);

document.addEventListener('mousemove', e => {
  if (!drag) return;
  if (!(e.buttons & 1)) {
    drag = null;
    return;
  }
  const by = e.clientX - drag.x;
  if (!drag.moved && Math.abs(by) < STARTS_AT) return;
  drag.moved = true;
  e.preventDefault();
  drag.row.scrollLeft = drag.from - by;
}, true);

document.addEventListener('mouseup', () => {
  if (!drag?.moved) {
    drag = null;
    return;
  }
  drag = null;
  // The click that ends a drag is not a press on what is under it.
  const swallow = e => {
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', swallow, true), 50);
}, true);

/**
 * What is behind a sheet is a button to close it, as large as the window, and
 * the first thing in the sheet to take the focus: its ring went round the
 * whole window. It takes the focus still; Tab goes on into the sheet.
 */
document.addEventListener('focusin', e => {
  const el = e.target instanceof HTMLElement ? e.target : null;
  const box = el?.getBoundingClientRect();
  if (el && box && box.width >= window.innerWidth - 1 && box.height >= window.innerHeight - 1) el.style.outline = 'none';
});
