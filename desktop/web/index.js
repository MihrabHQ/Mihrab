/**
 * The app, once the tables it starts from are here (lazyData.js); the
 * other tables and the other screens after its first one is up.
 */
import { bringFirst, bringPlaces, bringRest } from './lazyData';
import { bringScreens } from './lazyScreen';
import { installPlainFetch } from './plainFetch';
import { openStore } from './store';

/** The first screen, and a moment for what it fetches itself. */
const REST_AFTER_MS = 3000;
const PLACES_AFTER_MS = 700;

installPlainFetch();

export default openStore()
  .then(bringFirst)
  .then(() => import(/* webpackMode: "eager" */ './app'))
  .then(() => {
    // Not beside what the first screen draws from.
    setTimeout(() => void bringPlaces(), PLACES_AFTER_MS);
    // The screens before the tables: a tap wants its screen, and a table
    // read early is fetched on the spot.
    setTimeout(() => void bringScreens().then(bringRest), REST_AFTER_MS);
  });
