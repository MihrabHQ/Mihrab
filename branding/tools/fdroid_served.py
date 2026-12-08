#!/usr/bin/env python3
"""What F-Droid serves for Mihrab's listing, against what this repo will give it.

    python3 branding/tools/fdroid_served.py

F-Droid keeps every screenshot it has ever copied and shows a folder's
pictures sorted by file name. So before a release that changes the previews:

- a name F-Droid serves that this repo does not have is a STALE picture that
  will stay on the listing: give it a panel (see sets/fdroid-en.mjs);
- a name this repo has that F-Droid does not serve yet is NEW: it is on the
  listing for good from the next build, and where it sorts is where it shows.

Reads F-Droid's public index (about 80 MB, kept in the temp folder for an
hour). Exits 1 when a stale name is found.
"""
import json
import os
import ssl
import sys
import tempfile
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PACKAGE = 'com.prayer_times'
INDEX = 'https://f-droid.org/repo/index-v2.json'
SLOTS = {'phone': 'phoneScreenshots', 'sevenInch': 'sevenInchScreenshots', 'tenInch': 'tenInchScreenshots'}


def index():
    cache = os.path.join(tempfile.gettempdir(), 'fdroid-index-v2.json')
    if not os.path.exists(cache) or time.time() - os.path.getmtime(cache) > 3600:
        print('fetching', INDEX, '…', file=sys.stderr)
        # The Mac's own Python has no certificate bundle; certifi's, where
        # it is installed (xcode-cloud.py does the same), else the system's.
        try:
            import certifi
            ctx = ssl.create_default_context(cafile=certifi.where())
        except ImportError:
            ctx = ssl.create_default_context()
        with urllib.request.urlopen(INDEX, context=ctx) as r, open(cache, 'wb') as f:
            f.write(r.read())
    with open(cache, encoding='utf-8') as f:
        return json.load(f)


def main():
    shots = index()['packages'][PACKAGE]['metadata'].get('screenshots', {})
    stale = 0
    for kind, locales in sorted(shots.items()):
        slot = SLOTS.get(kind, kind + 'Screenshots')
        for locale, files in sorted(locales.items()):
            served = [os.path.basename(f['name']) for f in files]  # in the order F-Droid shows them
            d = os.path.join(ROOT, 'fastlane/metadata/android', locale, 'images', slot)
            ours = sorted(f for f in os.listdir(d) if not f.startswith('.')) if os.path.isdir(d) else []
            gone = [n for n in served if n not in ours]
            new = [n for n in ours if n not in served]
            mark = 'STALE' if gone else 'ok   '
            print('%s %-6s %-9s %2d served, %2d here' % (mark, locale, kind, len(served), len(ours)))
            if gone:
                stale += 1
                print('        served but not here (stays on the listing): ' + ' '.join(gone))
            if new:
                print('        here but not served yet (permanent from the next build): ' + ' '.join(new))
            if served != sorted(served):
                print('        note: F-Droid lists these out of sorted order: ' + ' '.join(served))
    print('\nEach folder is shown in the order of its file names.')
    if stale:
        print('%d folder(s) would keep a stale picture.' % stale)
        sys.exit(1)
    print('Every picture F-Droid shows has a replacement here.')


if __name__ == '__main__':
    main()
