#!/bin/sh
# Makes the private preview copy: the same app without the parts a preview page cannot run (install, offline).
set -e; cd "$(dirname "$0")"; rm -rf preview; mkdir preview
cp style.css teas.js engine.js link.js app.js preview/; grep -v '<!--public-->' index.html > preview/index.html
