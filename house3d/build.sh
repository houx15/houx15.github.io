#!/bin/bash
set -eu
cd "$(dirname "$0")"
"${BLENDER:-blender}" -b -t 4 --python-exit-code 1 -P blender/build.py -- "$@"
if [[ "$*" != *--grey* ]]; then
  node finish.js
fi
bun pack.js
bash bundle.sh
