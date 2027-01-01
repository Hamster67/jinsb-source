#!/bin/sh
# Rebuild the hostable repo into docs/ (served by GitHub Pages).
cd "$(dirname "$0")"
python3 tools/make_source.py . -o docs
