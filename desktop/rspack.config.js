/**
 * The desktop renderer bundle: the React Native app, rendered by
 * react-native-web, loaded by Electron.
 *
 * App code is read straight from ../src — there is one codebase. What
 * differs on the desktop lives in two places only:
 *
 *   web/shims/   stand-ins for native libraries that have no web build
 *                (notifee, track-player, blob-util, …), aliased by name
 *   web/native/  desktop implementations of the app's own NativeModules,
 *                installed onto react-native-web's NativeModules at boot
 *
 * Rspack, which reads webpack's own configuration and loaders and builds the
 * same page in a fraction of the time.
 *
 * Desktop-only dependencies (electron, rspack, react-native-web, react-dom)
 * live in desktop/node_modules so the React Native project, and F-Droid's
 * `npm ci` of it, never download an Electron binary.
 */
const fs = require('fs');
const path = require('path');
const { rspack } = require('@rspack/core');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');
const { LazyDataIndex } = require('./lazy-data-loader');
const ServiceWorkerPlugin = require('./sw-plugin');

const ROOT = path.resolve(__dirname, '..');
const APP_MODULES = path.join(ROOT, 'node_modules');
const OWN_MODULES = path.join(__dirname, 'node_modules');
const shim = name => path.join(__dirname, 'web', 'shims', name);

// Packages in the RN tree that ship untranspiled (Flow, TS, JSX) sources and
// must go through babel with the app.
const TRANSPILE = [
  'react-native-',
  '@react-native',
  '@react-navigation',
  '@sayem314',
];

/**
 * The tables that are files of their own (lazy-data-loader.js): any JSON of
 * the app's above this size. English is not one: every language falls back
 * to it, so every start reads it.
 */
const TABLE_BYTES = 24 * 1024;
const isTable = p =>
  /[\\/](src|assets|data)[\\/].*\.json$/.test(p) &&
  p.startsWith(ROOT) &&
  !p.includes('node_modules') &&
  !/[\\/]locales[\\/]en\.json$/.test(p) &&
  fs.statSync(p).size > TABLE_BYTES;

module.exports = (env = {}, argv) => {
  const dev = argv.mode !== 'production';
  /**
   * `--env web`: Mihrab Web, the same app for a plain browser —
   * web/webapp/ answers what Electron's main process does here, and
   * src/config/webApp.ts is swapped for its browser copy. `--env base=/x`
   * names a path it is served under; GitHub Pages serves it at the root.
   */
  const webApp = Boolean(env.web);
  const base = webApp ? String(env.base ?? '').replace(/\/$/, '') : '';
  return {
    target: 'web',
    entry: webApp ? path.join(__dirname, 'web', 'webapp', 'index.js') : path.join(__dirname, 'web', 'index.js'),
    output: {
      path: path.join(__dirname, 'build', webApp ? 'web' : 'renderer'),
      filename: 'app.[contenthash:8].js',
      // From the root, never './': the route is in the address, and a picture
      // asked for from mihrab://app/card/49-12 as './x.webp' was looked for in
      // /card/ and answered with the app's own page.
      publicPath: webApp ? `${base}/` : '/',
      clean: true,
      // A module that throws throws each time it is asked for (shims/absent.js):
      // without this the second to ask is given it empty.
      strictModuleErrorHandling: true,
    },
    // Never an eval-based map: the page's CSP forbids eval, dev or not.
    // None for the web app: it is published, and the map is ten megabytes.
    devtool: webApp ? false : 'source-map',
    resolve: {
      // Platform extensions the way Metro does them, web first.
      extensions: ['.web.tsx', '.web.ts', '.web.js', '.tsx', '.ts', '.js', '.json'],
      mainFields: ['browser', 'module', 'main'],
      modules: [OWN_MODULES, APP_MODULES, 'node_modules'],
      alias: {
        // Our own react-native: react-native-web plus the handful of
        // exports it does not have (TurboModuleRegistry, Alert that shows
        // something, PermissionsAndroid, PlatformColor, …).
        'react-native$': shim('react-native.js'),
        'react-native-web$': path.join(OWN_MODULES, 'react-native-web'),
        // One React for the app and the renderer.
        react: path.join(APP_MODULES, 'react'),
        'react-dom': path.join(OWN_MODULES, 'react-dom'),
        // Native libraries with no web build.
        'react-native-track-player$': shim('track-player.js'),
        'react-native-blob-util$': shim('blob-util.js'),
        'react-native-share$': shim('share.js'),
        'react-native-view-shot$': shim('view-shot.js'),
        'react-native-safe-area-context$': shim('safe-area.js'),
        '@sayem314/react-native-keep-awake$': shim('keep-awake.js'),
        // gesture-handler looks for these in a try/catch; there are none.
        'react-native-reanimated$': shim('absent.js'),
        'react-native-worklets$': shim('absent.js'),
      },
    },
    // Terser, and not Rspack's own minifier: 2.3.7's moves a variable into a
    // `for (` where it holds an arrow function with a bare `in`, which Safari
    // refuses to read. Chromium does not mind.
    optimization: { minimizer: [new TerserPlugin()] },
    module: {
      // A name the app imports and a stand-in does not have stops the build.
      // It was a warning, and "Use my location" called a function that was
      // not there.
      parser: { javascript: { exportsPresence: 'error' } },
      rules: [
        // Packages marked "type": "module" import './x' without an
        // extension, as Metro allows; the bundler would insist on './x.js'.
        { test: /\.m?js$/, resolve: { fullySpecified: false } },
        // The screens the navigators name are pieces of their own.
        {
          test: /[\\/]src[\\/](navigation[\\/](MainTabs|RootNavigator)|screens[\\/]settings[\\/]subpages)\.tsx$/,
          enforce: 'pre',
          loader: path.join(__dirname, 'lazy-screens-loader.js'),
        },
        // Every release's notes: a table too, written as TypeScript.
        {
          test: /[\\/]releaseNotes\.generated\.ts$/,
          enforce: 'pre',
          loader: path.join(__dirname, 'lazy-data-loader.js'),
          options: { esm: false, named: 'RELEASE_NOTES' },
        },
        ...['esm', 'commonjs'].map(dependency => ({
          dependency,
          include: isTable,
          type: 'javascript/auto',
          use: { loader: path.join(__dirname, 'lazy-data-loader.js'), options: { esm: dependency === 'esm' } },
        })),
        // An AudioWorklet loads its module as it is: a file of its own,
        // untouched (shims/reciteCapture.worklet.js).
        { test: /\.worklet\.js$/, type: 'asset/resource', generator: { filename: '[name].[contenthash:8][ext]' } },
        {
          test: /\.[jt]sx?$/,
          include: p =>
            !/\.worklet\.js$/.test(p) &&
            (!p.includes('node_modules') ||
              TRANSPILE.some(t => p.includes(`node_modules${path.sep}${t}`))),
          exclude: p => p.includes(`node_modules${path.sep}react-native-web`),
          use: {
            loader: 'babel-loader',
            options: {
              babelrc: false,
              configFile: false,
              cacheDirectory: true,
              // Leave import/export to the bundler: the RN preset would turn them
              // into CommonJS, and a module that is then both is neither.
              sourceType: 'unambiguous',
              presets: [
                [
                  require.resolve('@react-native/babel-preset', { paths: [ROOT] }),
                  { disableImportExportTransform: true },
                ],
              ],
              // The React Compiler, on the folders the phones compile
              // (babel.reactCompiler.js at the root).
              plugins: [require(path.join(ROOT, 'babel.reactCompiler.js')).reactCompiler],
            },
          },
        },
        { test: /\.(png|jpe?g|gif|webp)$/i, type: 'asset/resource' },
        { test: /\.(ttf|otf|woff2?)$/i, type: 'asset/resource' },
        { test: /\.(mp3|m4a|wav|ogg|caf)$/i, type: 'asset/resource' },
      ],
    },
    plugins: [
      new LazyDataIndex(),
      // React Navigation's back button is Android-only (a web build uses
      // browser history instead). Here back is BackHandler — Esc, Alt+←,
      // the mouse's back button — so take the native hook.
      new rspack.NormalModuleReplacementPlugin(/\/useBackButton(\.js)?$/, resource => {
        if (resource.context.includes(path.join('@react-navigation', 'native'))) {
          resource.request = resource.request.replace(/useBackButton(\.js)?$/, 'useBackButton.native.js');
        }
      }),
      // React Native internals and the app's own native views: reached only
      // behind a platform check that is false here (see each shim).
      // start/end over left/right, as in React Native — see the shim. Every
      // import of react-native-web's preprocess but the shim's own.
      new rspack.NormalModuleReplacementPlugin(/[\\/]StyleSheet[\\/]preprocess(\.js)?$|^\.\/preprocess$/, resource => {
        const from = resource.contextInfo && resource.contextInfo.issuer;
        if (!from || from === shim('rnw-preprocess.js')) return;
        if (!/react-native-web[\\/]dist[\\/]exports[\\/]StyleSheet/.test(resource.context || '') && !/StyleSheet[\\/]preprocess/.test(resource.request)) return;
        resource.request = shim('rnw-preprocess.js');
      }),
      new rspack.NormalModuleReplacementPlugin(/^react-native\/(Libraries\/|unstable-internals-do-not-use$|src\/unstable-internals)/, shim('rn-internal.js')),
      // A modal shown later is drawn over one shown earlier, as on a phone —
      // see the shim.
      new rspack.NormalModuleReplacementPlugin(/^\.\/ModalPortal$/, resource => {
        if (/react-native-web[\\/]dist[\\/]exports[\\/]Modal/.test(resource.context || '')) {
          resource.request = shim('modal-portal.js');
        }
      }),
      // The web app's switches: download manager off, one reciter, its path.
      ...(webApp
        ? [
            new rspack.NormalModuleReplacementPlugin(/[\\/]config[\\/]webApp(\.ts)?$/, path.join(__dirname, 'web', 'webapp', 'webApp.js')),
          ]
        : []),
      new rspack.NormalModuleReplacementPlugin(/\/MushafLineNativeComponent(\.ts)?$/, shim('mushaf-line.js')),
      // The app's own secure store is native; here it is the OS keyring.
      new rspack.NormalModuleReplacementPlugin(/\/native\/SecureStore(\.ts)?$/, shim('encrypted-storage.js')),
      // …and the app's own geolocation module is the browser's.
      new rspack.NormalModuleReplacementPlugin(/\/native\/Geolocation(\.ts)?$/, shim('geolocation.js')),
      // Notifications: the app's door to them (src/native/Alerts.ts) is the
      // browser's Notification API here, not the phones' engine.
      new rspack.NormalModuleReplacementPlugin(/\/native\/Alerts(\.ts)?$/, shim('notifee.js')),
      // Listening (Recite): the phones' native module is the browser's
      // microphone and ONNX Runtime's WebAssembly build here — see the shim.
      new rspack.NormalModuleReplacementPlugin(/\/native\/mihrabRecite(\.ts)?$/, shim('recite.js')),
      new rspack.DefinePlugin({
        __DEV__: JSON.stringify(dev),
        'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production'),
        'process.env.MIHRAB_DESKTOP': JSON.stringify('1'),
        __MIHRAB_WEB_BASE__: JSON.stringify(base),
        __MIHRAB_WEB_VERSION__: JSON.stringify(require('./package.json').version),
      }),
      new HtmlWebpackPlugin({
        template: path.join(__dirname, 'web', webApp ? 'webapp' : '', 'index.html'),
        base,
      }),
      // GitHub Pages answers an unknown path with 404.html: the same page,
      // so a reload of /quran opens the app on the Quran tab.
      ...(webApp
        ? [
            new HtmlWebpackPlugin({ template: path.join(__dirname, 'web', 'webapp', 'index.html'), filename: '404.html', base }),
            new ServiceWorkerPlugin(),
          ]
        : []),
    ],
    performance: { hints: false },
  };
};
