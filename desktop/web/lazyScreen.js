/**
 * A screen whose code is a piece of its own (../lazy-screens-loader.js).
 *
 * `lazyScreen` gives the navigator a component. Once the piece is here that is
 * the screen itself; before, a stand-in that fetches it and then draws it. A
 * fetch that fails is tried again, on its own and when the network is back:
 * the page keeps its place and nothing is thrown at the reader.
 *
 * After the first screen is up the pieces are fetched ahead one by one
 * (`bringScreens`), so a tap finds its screen there.
 */
import React, { useEffect, useState } from 'react';

const AGAIN_MS = 4000;
/** key → { load, screen, coming, StandIn } */
const pieces = new Map();

function bring(piece) {
  if (piece.screen) return Promise.resolve(piece.screen);
  piece.coming ??= piece
    .load()
    .then(screen => {
      piece.screen = screen;
      return screen;
    })
    .finally(() => {
      piece.coming = null;
    });
  return piece.coming;
}

function standIn(piece) {
  return function LazyScreen(props) {
    const [, arrived] = useState(false);
    useEffect(() => {
      if (piece.screen) {
        arrived(true);
        return undefined;
      }
      let over = false;
      let timer = null;
      const go = () => {
        clearTimeout(timer);
        bring(piece).then(
          () => over || arrived(true),
          () => {
            if (!over) timer = setTimeout(go, AGAIN_MS);
          },
        );
      };
      go();
      window.addEventListener('online', go);
      return () => {
        over = true;
        clearTimeout(timer);
        window.removeEventListener('online', go);
      };
    }, []);
    const Screen = piece.screen;
    return Screen ? <Screen {...props} /> : null;
  };
}

export function lazyScreen(key, load) {
  let piece = pieces.get(key);
  if (!piece) {
    piece = { load, screen: null, coming: null, StandIn: null };
    pieces.set(key, piece);
  }
  // One component for the life of the page: a navigator given another one
  // for the same route throws the screen away and mounts it again.
  piece.StandIn ??= piece.screen ?? standIn(piece);
  return piece.StandIn;
}

/** Fetch every screen named so far, one at a time. */
export async function bringScreens() {
  for (const piece of [...pieces.values()]) {
    try {
      await bring(piece);
    } catch {
      // Offline: it is fetched when it is opened.
    }
  }
}
