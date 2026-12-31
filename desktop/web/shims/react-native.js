/**
 * `react-native` on the desktop: react-native-web, plus what it lacks.
 *
 * react-native-web covers the components and most APIs. The additions here
 * are the ones the app reaches for that have no web counterpart — each is
 * the smallest honest stand-in, not an emulation.
 */
import * as RNW from 'react-native-web/dist/index';
import { NativeModules } from 'react-native-web/dist/index';

export * from 'react-native-web/dist/index';

const desktop = () => (typeof window !== 'undefined' ? window.mihrabDesktop : undefined);

/** A native view with no counterpart here: nothing is drawn, and the app does not put one on the page. */
export const codegenNativeComponent = () => () => null;

/**
 * Metro turns `require('x.png')` into a number this registry resolves; Rspack
 * turns it into a URL, so no number ever reaches here. react-native-svg asks.
 */
export const AssetRegistry = { getAssetByID: () => null, registerAsset: () => 0 };

/** TurboModules are the app's own NativeModules on the desktop. */
export const TurboModuleRegistry = {
  get: name => NativeModules[name] ?? null,
  getEnforcing: name => {
    const m = NativeModules[name];
    if (!m) throw new Error(`TurboModuleRegistry.getEnforcing(...): '${name}' could not be found.`);
    return m;
  },
};

/**
 * Alert.alert shows a real dialog. react-native-web's does nothing at all,
 * which silently drops every "are you sure?" the app asks.
 */
export const Alert = {
  alert(title, message, buttons, options) {
    const list = buttons && buttons.length ? buttons : [{ text: 'OK' }];
    const cancelIndex = list.findIndex(b => b.style === 'cancel');
    const d = desktop();
    if (!d) {
      list[list.length - 1]?.onPress?.();
      return;
    }
    d.dialog
      .alert(
        title ?? '',
        message ?? '',
        list.map(b => b.text ?? 'OK'),
        cancelIndex >= 0 ? cancelIndex : list.length === 1 ? 0 : -1,
      )
      .then(i => {
        if (i >= 0 && i < list.length) list[i].onPress?.();
        else options?.onDismiss?.();
      });
  },
  prompt() {
    // Not used by the app; present so a call is a no-op, not a crash.
  },
};

/** Android-only; the desktop asks nothing of the OS for these. */
export const PermissionsAndroid = {
  PERMISSIONS: new Proxy({}, { get: (_t, k) => `android.permission.${String(k)}` }),
  RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' },
  check: async () => false,
  request: async () => 'denied',
  requestMultiple: async perms => Object.fromEntries(perms.map(p => [p, 'denied'])),
};

/** iOS semantic colours have no meaning here; callers fall back. */
export const PlatformColor = () => undefined;
export const DynamicColorIOS = ({ light }) => light;
export const ToastAndroid = { show() {}, showWithGravity() {}, SHORT: 0, LONG: 1 };
export const ActionSheetIOS = { showActionSheetWithOptions() {}, showShareActionSheetWithOptions() {} };
export const Settings = { get: () => undefined, set() {}, watchKeys: () => 0, clearWatch() {} };

/** Links leave the app for the system browser / mail client. */
export const Linking = {
  ...RNW.Linking,
  openURL: async url => {
    const d = desktop();
    if (d) {
      const ok = await d.app.openExternal(url);
      if (!ok) throw new Error(`Cannot open ${url}`);
      return;
    }
    return RNW.Linking.openURL(url);
  },
  canOpenURL: async url => /^(https?|mailto|geo|tel):/.test(url),
  openSettings: async () => undefined,
  sendIntent: async () => undefined,
};

/**
 * Headless tasks are how Android runs JS with no UI (widget refresh, the
 * adhan-mute action). There is no such process here — the page is always
 * the one running — so registering one is accepted and ignored.
 */
const headless = new Set(['registerHeadlessTask', 'startHeadlessTask', 'cancelHeadlessTask']);
export const AppRegistry = new Proxy(RNW.AppRegistry, {
  get(target, key) {
    if (headless.has(String(key))) return () => undefined;
    const v = /** @type {any} */ (target)[key];
    return typeof v === 'function' ? v.bind(target) : v;
  },
});

/**
 * BackHandler: the phones' hardware back, from a keyboard and mouse.
 *
 * Esc, Alt+← and the mouse's back button all press "back". Handlers run
 * newest first until one says it handled it, exactly as Android runs them —
 * so the app's own back rules (useAndroidSubScreenBack) and React
 * Navigation's goBack apply unchanged. Esc in a text field is left to the
 * field.
 *
 * A sheet that is open has it first, as on a phone, and the page under it
 * stays: Esc closed the sheet (react-native-web, as the key comes up) and
 * stepped back from its page as well.
 */
const backHandlers = [];

function pressBack() {
  for (let i = backHandlers.length - 1; i >= 0; i--) {
    try {
      if (backHandlers[i]()) return true;
    } catch (e) {
      console.error('[BackHandler]', e);
    }
  }
  return false;
}

const sheetOpen = () => document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
/** Esc is the only word react-native-web's Modal takes for "close". */
const closeSheet = () => document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', e => {
    const t = e.target instanceof Element ? e.target : null;
    const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const esc = e.key === 'Escape' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey;
    const altLeft = e.key === 'ArrowLeft' && e.altKey && !e.metaKey && !e.ctrlKey;
    if ((esc || altLeft) && sheetOpen()) {
      e.preventDefault();
      if (altLeft) closeSheet();
      return;
    }
    if ((esc || altLeft) && pressBack()) e.preventDefault();
  });
  document.addEventListener('mouseup', e => {
    if (e.button !== 3) return;
    if (sheetOpen()) closeSheet();
    else if (!pressBack()) return;
    e.preventDefault();
  });
}

export const BackHandler = {
  addEventListener(type, handler) {
    if (type !== 'hardwareBackPress') return { remove() {} };
    backHandlers.push(handler);
    return {
      remove() {
        const i = backHandlers.lastIndexOf(handler);
        if (i >= 0) backHandlers.splice(i, 1);
      },
    };
  },
  removeEventListener(_type, handler) {
    const i = backHandlers.lastIndexOf(handler);
    if (i >= 0) backHandlers.splice(i, 1);
  },
  exitApp() {},
};

/**
 * `direction` in a style is how the app turns the whole tree right-to-left
 * for Arabic and Urdu (AppNavigationRoot), and how the muṣḥaf pins its
 * pager back to left-to-right. React Native honours it as a layout style;
 * react-native-web drops it ("Invalid style property") and wants the `dir`
 * attribute instead, which is also what flips start/end for the children.
 * So a View whose style names a direction gets it as `dir`.
 */
import React from 'react';

const FlatStyle = RNW.StyleSheet;
/** The direction the page around a text is laid out in (see Text below). */
const LaidOut = React.createContext('ltr');
export const View = React.forwardRef(function View(/** @type {any} */ props, ref) {
  const style = props.style;
  if (style != null) {
    const flat = FlatStyle.flatten(style);
    if (flat && (flat.direction === 'rtl' || flat.direction === 'ltr')) {
      const { direction, ...rest } = flat;
      return React.createElement(
        LaidOut.Provider,
        { value: direction },
        React.createElement(RNW.View, { ...props, style: rest, dir: props.dir ?? direction, ref }),
      );
    }
    if (flat && flat.direction != null) {
      const { direction: _unused, ...rest } = flat;
      return React.createElement(RNW.View, { ...props, style: rest, ref });
    }
  }
  return React.createElement(RNW.View, { ...props, ref });
});

/**
 * Animated without the native driver. On a phone `useNativeDriver: true`
 * hands an animation to the UI thread; react-native-web has no such thread,
 * and an animation (or an `Animated.event`) that insists on it throws
 * "Native animated module is not available" — which blanked the window
 * right after onboarding. Every animation runs on JavaScript here instead.
 */
const jsDriver = config => (config && config.useNativeDriver ? { ...config, useNativeDriver: false } : config);
// A value can ask for the native driver at birth too (the Today hero's run
// progress does), and then throws on its first setValue.
class JsAnimatedValue extends RNW.Animated.Value {
  constructor(value, config) {
    super(value, jsDriver(config));
  }
}
class JsAnimatedValueXY extends RNW.Animated.ValueXY {
  constructor(value, config) {
    super(value, jsDriver(config));
  }
}
export const Animated = {
  ...RNW.Animated,
  Value: JsAnimatedValue,
  ValueXY: JsAnimatedValueXY,
  timing: (value, config) => RNW.Animated.timing(value, jsDriver(config)),
  spring: (value, config) => RNW.Animated.spring(value, jsDriver(config)),
  decay: (value, config) => RNW.Animated.decay(value, jsDriver(config)),
  event: (mapping, config) => RNW.Animated.event(mapping, jsDriver(config)),
};

/**
 * `ellipsizeMode="clip"` as the phones do it. react-native-web ignores the
 * prop: a one-line Text always gets `text-overflow: ellipsis` and
 * `max-width: 100%`. The muṣḥaf's lines (src/quran/MushafTextPage.tsx, the
 * only `clip` in the app) are sized wider than their parent on purpose —
 * padded out so calligraphy that overshoots its advance has room to land —
 * and the cap squeezed that room back out of the text, so every line came
 * out a few pixels too wide and lost its end to "…". On a phone neither
 * happens: an explicit width is the width, and clip clips.
 */
const TEXT_CLIP = { maxWidth: 'none', textOverflow: 'clip' };
/**
 * In a page laid out right to left a phone starts every text at the right,
 * whatever it says. A browser starts each at the side of its own first
 * letter, and a number or a Latin name went to the left: the Log's figures
 * stood away from the words under them.
 */
const FROM_RIGHT = { textAlign: 'right' };
export const Text = React.forwardRef(function Text(/** @type {any} */ props, ref) {
  const rtl = React.useContext(LaidOut) === 'rtl';
  let style = props.style;
  if (rtl) {
    const flat = FlatStyle.flatten(style);
    if (flat?.textAlign == null || flat.textAlign === 'auto') style = [style, FROM_RIGHT];
  }
  if (props.ellipsizeMode === 'clip') style = [style, TEXT_CLIP];
  return React.createElement(RNW.Text, { ...props, ref, style });
});
Text.displayName = 'Text';

/**
 * `contentOffset` on a list, as a phone takes it: where the scroll view
 * OPENS. react-native-web ignores the prop. Today's day pager opens on
 * today with it (src/screens/home/TodayCard.tsx) — two weeks of pages,
 * today in the middle — and mounts a beat after the first paint, in place
 * of the plain day drawn until then; ignored, it opened at page 0, which is
 * not drawn, and the day's times went blank under a bar still naming the
 * day. Read once, at mount, as on a phone. A subclass, not a wrapper:
 * libraries test `instanceof` against the list classes.
 */
export class FlatList extends /** @type {any} */ (RNW.FlatList) {
  componentDidMount() {
    if (super.componentDidMount) super.componentDidMount();
    const o = this.props.contentOffset;
    if (!o || (!o.x && !o.y)) return;
    const offset = this.props.horizontal ? o.x : o.y;
    const go = () => this.scrollToOffset && this.scrollToOffset({ offset, animated: false });
    go();
    // Once more after the pages have laid out: a scroll that lands before
    // the content is wide enough is pulled back to 0 by scroll snapping.
    this.__contentOffsetFrame = requestAnimationFrame(go);
  }
  componentWillUnmount() {
    if (this.__contentOffsetFrame) cancelAnimationFrame(this.__contentOffsetFrame);
    if (super.componentWillUnmount) super.componentWillUnmount();
  }
}

/** A switch that is on keeps the thumb it was given: react-native-web's own is teal whatever the track. */
export const Switch = React.forwardRef(function Switch(/** @type {any} */ props, ref) {
  return React.createElement(RNW.Switch, { activeThumbColor: props.thumbColor ?? '#FFFFFF', ...props, ref });
});
