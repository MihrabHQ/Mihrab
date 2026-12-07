/**
 * Which system-style icon suits a phone, from its maker's name
 * (`Platform.constants.Manufacturer` / `Brand`). Pure, so it is tested.
 *
 * GrapheneOS runs on Pixels and says so nowhere an app can read: a Pixel is
 * offered the Pixel icon first, and GrapheneOS's is one row down.
 */
const MAKERS: readonly [RegExp, string][] = [
  [/google/i, 'pixel'],
  [/samsung/i, 'samsung'],
  [/nothing/i, 'dots'],
  [/xiaomi|redmi|poco|oppo|realme|oneplus|vivo|iqoo|honor|huawei|tecno|infinix|itel|meizu|zte|nubia|lenovo/i, 'glossy'],
  [/apple/i, 'glass'],
];

export function designForMaker(maker: string): string | null {
  for (const [re, id] of MAKERS) if (re.test(maker)) return id;
  return null;
}
