#!/bin/bash
set -eu
cd "$(dirname "$0")"
"${BLENDER:-blender}" -b -t 4 --python-exit-code 1 -P blender/build.py -- "$@"
if [[ "$*" != *--grey* ]]; then
  bun finish.js
  ffmpeg -loglevel error -y -i .cache/corner.png -c:v libwebp -quality 91 ../src/assets/house3d/corner.webp
fi
bun pack.js
bash bundle.sh
