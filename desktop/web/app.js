/**
 * Desktop entry. Native modules first — app modules read NativeModules at
 * import time — then the app's own index.js, which registers the root
 * component exactly as on the phones, then run it into #root.
 */
import './native/install';
import { AppRegistry } from 'react-native';
import '../../index';
import i18n from '../../src/i18n';

/**
 * A change that could not be kept (store.js) is said, over whatever page is
 * open, until it is tapped away: the app has it in memory and would look as
 * if all were well until the next start.
 */
window.addEventListener('mihrab-store-failed', () => {
  if (document.getElementById('mihrab-not-kept')) return;
  const bar = document.createElement('div');
  bar.id = 'mihrab-not-kept';
  bar.setAttribute('role', 'alert');
  bar.dir = 'auto';
  bar.textContent = i18n.t('journal.notKeptBody');
  bar.style.cssText =
    'position:fixed;inset:auto 16px 16px;margin:auto;max-width:480px;padding:12px 16px;border-radius:12px;z-index:9999;cursor:pointer;background:#7a1f1f;color:#fff;font:14px/1.4 system-ui,sans-serif;';
  bar.onclick = () => bar.remove();
  document.body.append(bar);
});

AppRegistry.runApplication('PrayerApp', {
  initialProps: {},
  rootTag: /** @type {any} */ (document.getElementById('root')),
});
