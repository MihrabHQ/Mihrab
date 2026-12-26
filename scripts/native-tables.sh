#!/bin/sh
# Xcode's half of src/native/tables.txt: each table into the app, compressed
# (an iPhone keeps an app's files as they are; MihrabTables.mm opens them).
set -e
out="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/tables"
rm -rf "$out"
mkdir -p "$out"
cd "$(dirname "$0")/.."
grep -v '^#' src/native/tables.txt | while read -r line; do
  [ -n "$line" ] || continue
  for f in $line; do
    /usr/bin/compression_tool -encode -a lzfse -i "$f" -o "$out/$(basename "$f" .json).lzfse"
  done
done
