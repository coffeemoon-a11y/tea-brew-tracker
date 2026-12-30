#!/bin/sh
# Makes the private preview copy: the same app without the parts a preview page cannot run (install, offline).
set -e; cd "$(dirname "$0")"; rm -rf preview; mkdir preview
cp style.css teas.js engine.js link.js card.js app.js preview/; cp -r fonts preview/
for f in index.html privacy.html; do grep -v '<!--public-->' $f > preview/$f; done
