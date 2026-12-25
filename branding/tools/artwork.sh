#!/bin/sh
# The raw captures, the panels and the earlier store sets, where the tools here
# look for them: MihrabHQ/mihrab-artwork (private) cloned beside this repository,
# and a link in branding/ to each of its folders. They are ignored by git here.
#
#   sh branding/tools/artwork.sh
#
# What a tool writes into them is committed there.
set -e
cd "$(dirname "$0")/../.."
art="${MIHRAB_ARTWORK:-../mihrab-artwork}"
[ -d "$art" ] || git clone git@github.com:MihrabHQ/mihrab-artwork.git "$art"
art="$(cd "$art" && pwd)"
for d in fans instagram play-previews play-previews-tablet screenshots-2.28 screenshots-source store-duo store-wide store-previews store-previews-ipad store-raw store-panels store/duo store/feature store/ios-6.9 store/ipad-13 store/play store/play-tablet; do
  [ -e "branding/$d" ] && [ ! -L "branding/$d" ] && { echo "branding/$d is a folder, not a link: left as it is"; continue; }
  ln -sfn "$art/$d" "branding/$d"
done
echo "branding/ has the artwork from $art"
