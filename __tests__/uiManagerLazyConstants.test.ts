import fs from 'fs';
import path from 'path';

/**
 * `UIManager.js` carries `BridgelessUIManager`'s view-manager properties over
 * as the lazy getters they are. A spread read every view manager's constants
 * from the native side at launch, 33 ms on a Pixel 10 Pro before the first
 * frame (docs/first-frame-plan.md). This was a patch of ours until React
 * Native did it itself in 0.89; it is held here so that an upgrade that goes
 * back to spreading is seen.
 */
it('UIManager keeps the view-manager constants lazy', () => {
  const src = fs.readFileSync(path.join(__dirname, '../node_modules/react-native/Libraries/ReactNative/UIManager.js'), 'utf8');
  expect(src).not.toMatch(/^\s*\.\.\.UIManagerImpl,/m);
  expect(src).toMatch(/Object\.getOwnPropertyDescriptors\(\s*(\/\/.*\s*)*UIManagerImpl,/);
});
