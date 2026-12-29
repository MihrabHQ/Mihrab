/**
 * MihrabKeyCommands on the desktop — the same keys the Mac reader takes,
 * from document keydown:
 *
 *   forward (next page):  ←  A  H
 *   back    (previous):   →  D  L
 *
 * and Ctrl+, (or ⌘,) for Settings, wherever the focus is.
 *
 * Ctrl+F (or ⌘F) opens the page's own search, and the space bar and Enter
 * count in Tasbih. A page that has just been opened scrolls to the arrows,
 * Page Up and Down, Home and End: nothing in it has the focus yet, and the
 * browser gave the keys to nobody.
 *
 * Letters are ignored while anything editable has focus (a search field),
 * and the arrows only when the app has not claimed them (setArrowPriority),
 * exactly as on the Mac. Events go out through DeviceEventEmitter, which is
 * what NativeEventEmitter subscribes to.
 */
import { DeviceEventEmitter } from 'react-native-web/dist/index';

let arrowsClaimed = false;

const FORWARD = new Set(['ArrowLeft', 'a', 'h']);
const BACK = new Set(['ArrowRight', 'd', 'l']);

function editing(target) {
  const el = target instanceof Element ? target : null;
  if (!el) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

/** A field, or something Enter and the space bar already press. */
function onControl(target) {
  const el = target instanceof Element ? target : null;
  return editing(target) || !!el?.closest('[role="button"], [role="tab"], [role="switch"], [role="radio"], [role="link"], [role="slider"], button, a, input');
}

const SCROLLS = {
  ArrowDown: () => 60,
  ArrowUp: () => -60,
  PageDown: (/** @type {Element} */ el) => el.clientHeight * 0.9,
  PageUp: (/** @type {Element} */ el) => -el.clientHeight * 0.9,
  Home: (/** @type {Element} */ el) => -el.scrollHeight,
  End: (/** @type {Element} */ el) => el.scrollHeight,
};

/** The page under the middle of the window, scrolled, where the focus is not already inside it. */
function scrollPage(e) {
  const by = SCROLLS[e.key];
  if (!by || editing(e.target)) return false;
  const focus = document.activeElement;
  if (e.key.startsWith('Arrow') && focus?.closest('[role="slider"], [role="radiogroup"], [role="tablist"]')) return false;
  let el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) break;
  }
  if (!el || el === document.body || (focus && focus !== document.body && el.contains(focus))) return false;
  e.preventDefault();
  el.scrollBy({ top: by(el), behavior: e.key.startsWith('Page') ? 'smooth' : 'auto' });
  return true;
}

document.addEventListener('keydown', e => {
  if (e.key === ',' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !e.defaultPrevented) {
    e.preventDefault();
    DeviceEventEmitter.emit('MihrabKeyCommand', { action: 'settings' });
    return;
  }
  if (e.key.toLowerCase() === 'f' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && !e.defaultPrevented) {
    e.preventDefault();
    DeviceEventEmitter.emit('MihrabKeyCommand', { action: 'find' });
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  if ((e.key === ' ' || e.key === 'Enter') && !onControl(e.target)) {
    if (e.key === ' ') e.preventDefault();
    if (!e.repeat) DeviceEventEmitter.emit('MihrabKeyCommand', { action: 'count' });
    return;
  }
  if (scrollPage(e)) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const action = FORWARD.has(key) ? 'forward' : BACK.has(key) ? 'back' : null;
  if (!action) return;
  const arrow = key.startsWith('Arrow');
  if (editing(e.target)) return;
  if (arrow && !arrowsClaimed) return;
  if (arrow) e.preventDefault();
  DeviceEventEmitter.emit('MihrabKeyCommand', { action });
});

export const MihrabKeyCommands = {
  setArrowPriority(on) {
    arrowsClaimed = Boolean(on);
  },
  addListener() {},
  removeListeners() {},
};
