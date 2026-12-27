/**
 * Mihrab Web's first file: the store before anything that reads it
 * (../store.js), then the page (start.js).
 */
import { openStore } from '../store';

openStore().then(() => import(/* webpackMode: "eager" */ './start'));
