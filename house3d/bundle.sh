#!/bin/bash
set -eu
dest=../src/assets/house3d
bun build client.js --target browser --minify --outfile "$dest/main.js"
cat node_modules/three/LICENSE node_modules/meshoptimizer/LICENSE.md > "$dest/LICENSE.txt"
