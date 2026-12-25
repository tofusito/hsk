#!/bin/sh
# Copy one-color drawings from a Phosphor "light" folder (MIT) to content/art: art.sh cat fish
cd "$(dirname "$0")/.." && for n in "$@"; do cp "cache/phosphor/$n-light.svg" "content/art/$n.svg" || echo "no $n"; done
