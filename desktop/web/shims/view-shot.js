/**
 * react-native-view-shot on the desktop: the main process captures the
 * element's rectangle of the window (webContents.capturePage), so what is
 * saved is exactly what is drawn, fonts and all.
 *
 * That holds only for an element that can be seen. A card is laid out behind
 * the editor at its full size, larger than the window: its rectangle was a
 * picture of the editor (2026-12-26). One that is covered or runs past the
 * window is handed over as markup instead, and drawn in a page of its own
 * (`capture:markup`).
 */
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { View, findNodeHandle } from 'react-native';
import { desktop } from './desktop';

function nodeOf(ref) {
  const target = ref && typeof ref === 'object' && 'current' in ref ? ref.current : ref;
  if (!target) return null;
  if (typeof target.capture === 'function' && target.__node) return target.__node;
  if (target instanceof Element) return target;
  /** @type {any} */
  const n = findNodeHandle(target);
  return n instanceof Element ? n : null;
}

/** Whole in the window, with nothing of the page's drawn over it. */
function inSight(node, r) {
  if (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) return false;
  return [0.02, 0.5, 0.98].every(x =>
    [0.02, 0.5, 0.98].every(y => {
      const top = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      return !top || node.contains(top) || top.contains(node);
    }),
  );
}

/** The faces the element is set in, each as an address: a registered file's bytes go along whole. */
function facesOf(node) {
  const all = globalThis.mihrabFaces;
  if (!all) return [];
  const used = new Set();
  for (const el of [node, ...node.querySelectorAll('*')]) {
    for (const f of getComputedStyle(el).fontFamily.split(',')) used.add(f.trim().replace(/^["']|["']$/g, ''));
  }
  return [...all]
    .filter(([family]) => used.has(family))
    .map(([family, source]) => ({ family, source: typeof source === 'string' ? source : fontAddress(source) }));
}

function fontAddress(source) {
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:font/ttf;base64,${btoa(s)}`;
}

/** The element as a page of its own: its markup, the page's styles, and the faces in use. */
function markupOf(node, r) {
  const styles = [...document.styleSheets].flatMap(s => {
    try {
      return [...s.cssRules].map(rule => rule.cssText);
    } catch {
      return [];
    }
  });
  return {
    html: node.outerHTML,
    css: styles.join('\n'),
    faces: facesOf(node),
    direction: getComputedStyle(node.parentElement ?? node).direction,
    width: r.width,
    height: r.height,
  };
}

export async function captureRef(ref, options = {}) {
  const d = desktop();
  const node = nodeOf(ref);
  if (!d || !node) throw new Error('captureRef: nothing to capture');
  // Two frames, so a view that was just laid out has also been painted.
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const r = node.getBoundingClientRect();
  // A browser has no camera (webapp/bridge.js): there everything is drawn.
  if (!d.capture.rect || (!inSight(node, r) && !node.querySelector('canvas, video'))) {
    return d.capture.markup(markupOf(node, r), {
      format: options.format ?? 'png',
      quality: options.quality ?? 1,
      result: options.result ?? 'tmpfile',
      width: Math.round(options.width ?? r.width * window.devicePixelRatio),
      height: Math.round(options.height ?? r.height * window.devicePixelRatio),
    });
  }
  const rect = {
    x: Math.floor(r.left),
    y: Math.floor(r.top),
    width: Math.ceil(r.width),
    height: Math.ceil(r.height),
  };
  return d.capture.rect(rect, {
    format: options.format ?? 'png',
    quality: options.quality ?? 1,
    result: options.result ?? 'tmpfile',
    width: options.width,
    height: options.height,
  });
}

export const captureScreen = options =>
  captureRef(typeof document !== 'undefined' ? document.body : null, options);
export const releaseCapture = async uri => {
  const d = desktop();
  if (d && typeof uri === 'string' && uri.startsWith('/')) await d.fs.unlink(uri).catch(() => undefined);
};

const ViewShot = forwardRef(function ViewShot(/** @type {any} */ { options, children, style, ...rest }, ref) {
  const inner = useRef(null);
  useImperativeHandle(ref, () => ({
    capture: () => captureRef(inner, options),
    get __node() {
      return inner.current;
    },
  }));
  return React.createElement(View, { ref: inner, style, collapsable: false, ...rest }, children);
});

export default ViewShot;
