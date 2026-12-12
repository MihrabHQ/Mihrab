#!/usr/bin/env python3
"""Copy the built panels where each store's upload reads them.

  python3 branding/tools/panels/publish.py

- F-Droid (and fastlane supply for Play): fastlane/metadata/android/<locale>/images/
  phoneScreenshots, sevenInchScreenshots, tenInchScreenshots, featureGraphic.png.
  F-Droid takes PNG or JPEG; JPEG keeps the repository small.
- App Store: fastlane/screenshots/<locale>/ (deliver's layout; the file name's
  device prefix picks the slot).
- Mac App Store and Microsoft Store: branding/store-upload/<store>/<lang>/,
  for the consoles that take files by hand.

Only languages built (store-panels/<set>/<lang>) are copied.
"""
import glob
import os
import shutil
import subprocess

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
P = os.path.join(ROOT, 'branding/store-panels')

FASTLANE_ANDROID = {
    'en': 'en-US', 'sv': 'sv-SE', 'ar': 'ar', 'tr': 'tr-TR', 'ur': 'ur', 'id': 'id', 'de': 'de-DE',
    'fr': 'fr-FR', 'es': 'es-ES', 'ru': 'ru-RU', 'bn': 'bn-BD', 'hi': 'hi-IN', 'zh': 'zh-CN',
}
APPLE = {
    'en': 'en-US', 'sv': 'sv', 'ar': 'ar-SA', 'tr': 'tr', 'ur': 'ur', 'id': 'id', 'de': 'de-DE',
    'fr': 'fr-FR', 'es': 'es-ES', 'ru': 'ru', 'bn': 'bn', 'hi': 'hi', 'zh': 'zh-Hans',
}


def jpeg(src, dst, quality=90):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    Image.open(src).convert('RGB').save(dst, quality=quality, optimize=True)


def langs(set_):
    return sorted(os.path.basename(d) for d in glob.glob(os.path.join(P, set_, '*')) if os.path.isdir(d))


def clear(d, pattern='*'):
    for f in glob.glob(os.path.join(d, pattern)):
        os.remove(f)


# F-Droid copies every file in these folders into its repo and never
# deletes one (see build_store.py): a new name is a second screenshot on the
# listing forever. So the panels go out under the names already there, in
# order, as PNG; a set longer than the names adds new ones after them.
FDROID_NAMES = {
    'phoneScreenshots': ['1_home', '2_mushaf', '3_month', '4_duas', '5_tasbih', '6_journal', '7_qibla', '8_qibla', '9_hifz'],
    'tenInchScreenshots': ['1_home', '2_spread', '3_month', '4_duas', '5_journal', '6_month', '7_devices'],
}
# THE ORDER ON THE LISTING IS THE NAMES' ORDER. fdroidserver lists a folder
# with Python's sorted() on the path (update.py, ingest_screenshots_from_repo_dir)
# and the index, the website and every client show that order. So panel i goes
# out under the i-th name of the sorted list, and a name is only ever added
# where it sorts after the last one ('10_x' sorts before '2_x': keep to one
# digit, or a letter after it).
for _names in FDROID_NAMES.values():
    assert _names == sorted(_names), 'F-Droid shows screenshots in sorted order: keep this list sorted'


# en-US alone holds four more names, left from before 2.36 and never deleted
# by F-Droid: sorted as F-Droid lists them, each carrying the panel of the
# same position in sets/fdroid-en.mjs, so no stale picture is left and no
# cleanup request is needed.
FDROID_EN_NAMES = [
    '1_home', '2_mushaf', '2_quran', '3_duas', '3_month', '4_duas', '4_tasbih',
    '5_fasting', '5_tasbih', '6_journal', '7_qibla', '8_qibla', '9_hifz',
]


def png_small(src, dst):
    """A PNG, quantised (pngquant) to keep the repository light."""
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    Image.open(src).convert('RGB').save(dst)
    subprocess.run(['pngquant', '--force', '--skip-if-larger', '--quality=80-95', '--output', dst, dst], check=False)


def android():
    for lang in langs('play-phone'):
        base = os.path.join(ROOT, 'fastlane/metadata/android', FASTLANE_ANDROID[lang], 'images')
        for slot, sets in (('phoneScreenshots', ['play-phone']), ('tenInchScreenshots', ['play-tablet'])):
            files = [f for set_ in sets for f in sorted(glob.glob(os.path.join(P, set_, lang, '*.png')))]
            # Nine names for the phone: the eight Play panels and the devices
            # panel (sets/fdroid-phone: Android frames, Play's size).
            if slot == 'phoneScreenshots':
                extra = sorted(glob.glob(os.path.join(P, 'fdroid-phone', lang, '*_devices.png')))
                files += extra[:1]
            names = FDROID_NAMES[slot]
            en13 = sorted(glob.glob(os.path.join(P, 'fdroid-en', 'en', '*.png')))
            if slot == 'phoneScreenshots' and lang == 'en' and en13:
                assert len(en13) == len(FDROID_EN_NAMES), 'fdroid-en must have one panel per en-US name'
                assert FDROID_EN_NAMES == sorted(FDROID_EN_NAMES)
                files, names = en13, FDROID_EN_NAMES
            if len(files) > len(names):
                # A new name is on the listing for good and decides where the
                # picture is shown: it is chosen, not made up here.
                raise SystemExit('%s %s: %d panels for %d names. Add a name to FDROID_NAMES that sorts after %r, '
                                 'and to __tests__/fdroidScreenshotNames.test.ts.' % (lang, slot, len(files), len(names), names[-1]))
            if len(files) < len(names) and files:
                # Fewer panels than names would leave an old picture under the
                # unused names, where F-Droid keeps showing it.
                raise SystemExit('%s %s: %d panels for %d names. F-Droid keeps every name it has served: '
                                 'each one needs a panel.' % (lang, slot, len(files), len(names)))
            for i, f in enumerate(files):
                png_small(f, os.path.join(base, slot, names[i] + '.png'))
        feat = os.path.join(P, 'play-feature', lang, '01_feature.png')
        if os.path.exists(feat):
            Image.open(feat).convert('RGB').save(os.path.join(base, 'featureGraphic.png'))


def apple():
    # English where the existing upload tooling reads it; every language
    # under fastlane/screenshots/<locale>/ for deliver.
    sets = (('APP_IPHONE_69', 'appstore-iphone', 'ios/6.9'), ('APP_IPAD_PRO_3GEN_129', 'appstore-ipad', 'ipad/13'), ('APP_DESKTOP', 'appstore-mac', 'mac'))
    for prefix, set_, legacy in sets:
        d = os.path.join(ROOT, 'fastlane/screenshots', legacy)
        os.makedirs(d, exist_ok=True)
        clear(d, '*.jpg')
        for f in sorted(glob.glob(os.path.join(P, set_, 'en', '*.png'))):
            jpeg(f, os.path.join(d, os.path.basename(f)[:-4] + '.jpg'))
    for lang in langs('appstore-iphone'):
        d = os.path.join(ROOT, 'fastlane/screenshots', APPLE[lang])
        os.makedirs(d, exist_ok=True)
        clear(d, '*.jpg')
        for prefix, set_, _ in sets:
            for f in sorted(glob.glob(os.path.join(P, set_, lang, '*.png'))):
                jpeg(f, os.path.join(d, f'{prefix}_{os.path.basename(f)[:-4]}.jpg'))


def manual():
    for store, set_ in (('msstore', 'msstore'), ('chromebook', 'play-chromebook')):
        for lang in langs(set_):
            d = os.path.join(ROOT, 'branding/store-upload', store, lang)
            os.makedirs(d, exist_ok=True)
            clear(d)
            for f in sorted(glob.glob(os.path.join(P, set_, lang, '*.png'))):
                jpeg(f, os.path.join(d, os.path.basename(f)[:-4] + '.jpg'))


def cover(src, size):
    """`src` scaled to fill `size` and cut to it from the middle."""
    im = Image.open(src).convert('RGB')
    w, h = size
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


# The wide panels the site and README show, one per platform.
WIDE = [('appstore-ipad', '03_spread'), ('appstore-mac', '01_hero'), ('msstore', '04_remember'), ('play-chromebook', '05_month')]


def web():
    """The README's and the site's pictures: compact, cross-platform, per language."""
    sc = os.path.join(P, 'showcase')
    hero_src = os.path.join(sc, 'en', '01_hero.png')
    Image.open(hero_src).convert('RGB').save(os.path.join(ROOT, 'branding/github-hero.png'))
    cover(hero_src, (1280, 640)).save(os.path.join(ROOT, 'branding/github-social-preview.png'), optimize=True)
    readme = os.path.join(ROOT, 'branding/readme')
    jpeg(os.path.join(sc, 'en', '01_xplat.png'), os.path.join(readme, 'xplat.jpg'), 86)
    phones = sorted(glob.glob(os.path.join(P, 'play-phone', 'en', '*.png')))
    cols = 4
    rows = (len(phones) + cols - 1) // cols
    strip = Image.new('RGB', (405 * cols + 12 * (cols - 1), 720 * rows + 12 * (rows - 1)), (255, 255, 255))
    for i, f in enumerate(phones):
        strip.paste(Image.open(f).convert('RGB').resize((405, 720), Image.LANCZOS), ((i % cols) * 417, (i // cols) * 732))
    strip.save(os.path.join(readme, 'panels-phone.jpg'), quality=86, optimize=True)
    grid = Image.new('RGB', (2 * 1280 + 12, 2 * 720 + 12), (255, 255, 255))
    for i, (set_, name) in enumerate(WIDE):
        grid.paste(cover(os.path.join(P, set_, 'en', name + '.png'), (1280, 720)), ((i % 2) * 1292, (i // 2) * 732))
    grid.save(os.path.join(readme, 'panels-wide.jpg'), quality=86, optimize=True)

    img = os.path.join(ROOT, 'docs/assets/img')
    Image.open(os.path.join(sc, 'en', '01_og.png')).convert('RGB').save(os.path.join(img, 'og-hero.png'))
    # The devices alone carry no words: one picture for every page.
    jpeg(os.path.join(sc, 'en', '01_xplat.png'), os.path.join(img, 'panels', 'xplat.jpg'), 84)
    # The same picture at half the width, for a phone: the page offers both
    # in a srcset and a narrow screen takes this one (scripts/build-site.js).
    half = Image.open(os.path.join(sc, 'en', '01_xplat.png')).convert('RGB')
    half = half.resize((1200, round(half.height * 1200 / half.width)), Image.LANCZOS)
    half.save(os.path.join(img, 'panels', 'xplat-1200.jpg'), quality=82, optimize=True)
    for lang in langs('play-phone'):
        d = os.path.join(img, 'panels', lang)
        os.makedirs(d, exist_ok=True)
        clear(d)
        for i, f in enumerate(sorted(glob.glob(os.path.join(P, 'play-phone', lang, '*.png')))):
            Image.open(f).convert('RGB').resize((540, 960), Image.LANCZOS).save(os.path.join(d, 'phone-%d.jpg' % (i + 1)), quality=82, optimize=True)
        for i, (set_, name) in enumerate(WIDE):
            cover(os.path.join(P, set_, lang, name + '.png'), (1280, 720)).save(os.path.join(d, 'wide-%d.jpg' % (i + 1)), quality=82, optimize=True)


if __name__ == '__main__':
    android()
    apple()
    manual()
    web()
    print('published')
