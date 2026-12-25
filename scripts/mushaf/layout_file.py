"""A muṣḥaf layout file: JSON, with a page on a line of its own.

The phones take one page at a time out of it (src/quran/mushafLayoutData.native.ts)
and find it by its line; `__tests__/mushafLayoutData.test.ts` holds the shape.
"""
import json


def write_pages(path, pages):
    with open(path, "w", encoding="utf-8") as fh:
        rows = (json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in pages)
        fh.write("[\n" + ",\n".join(rows) + "\n]\n")
