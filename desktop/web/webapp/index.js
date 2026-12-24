import NetInfo from '@react-native-community/netinfo';
import { ready } from './bridge';

// NetInfo's browser check fetches the origin's root; ask this page instead,
// wherever it is served.
NetInfo.configure({ reachabilityUrl: `${__MIHRAB_WEB_BASE__}/` });

// Chrome and Edge offer to install the page once, early — before the app has
// mounted anything that could listen. Keep the offer for the bookmark sheet.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  window.__mihrabInstallPrompt = event;
});
window.addEventListener('appinstalled', () => {
  window.__mihrabInstallPrompt = null;
});

/** After the first screen, so a first visit is not slowed by it. */
const KEEP_AFTER_MS = 5000;
/** The rest is fetched for this visit first (../index.js); kept from there. */
const KEEP_REST_AFTER_MS = 10_000;

/**
 * The page keeps itself for when there is no network (sw.js). A browser that
 * has no such thing, or a private window that refuses it, goes without.
 */
async function keepForOffline() {
  try {
    await navigator.serviceWorker.register(`${__MIHRAB_WEB_BASE__}/sw.js`);
    const worker = (await navigator.serviceWorker.ready).active;
    setTimeout(() => worker?.postMessage('keep'), KEEP_REST_AFTER_MS);
  } catch {
    // Without.
  }
}

ready
  .then(() => import(/* webpackMode: "eager" */ '../index'))
  .then(m => m.default)
  .then(() => {
    if ('serviceWorker' in navigator) setTimeout(() => void keepForOffline(), KEEP_AFTER_MS);
  });
