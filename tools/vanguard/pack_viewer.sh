#!/bin/sh
set -eu
cd "$(dirname "$0")"
esbuild viewer.js --bundle --minify --legal-comments=inline --outfile=viewer.min.js
# esbuild keeps trailing blanks in GLSL template literals.
sed -i 's/[[:blank:]]*$//' viewer.min.js
