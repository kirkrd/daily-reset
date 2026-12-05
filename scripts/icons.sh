#!/bin/sh
# Regenerate PNG icons from public/icons/icon.svg. Needs rsvg-convert (librsvg).
set -eu
cd "$(dirname "$0")/../public/icons"
rsvg-convert -w 192 -h 192 icon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png
rsvg-convert -w 180 -h 180 icon.svg -o apple-touch-icon.png
# Maskable: same artwork, scaled into the 80% safe zone.
tmp=$(mktemp --suffix=.svg)
sed 's|<rect width="512" height="512" fill="#101114"/>|<rect width="512" height="512" fill="#101114"/><g transform="translate(51.2 51.2) scale(0.8)">|; s|</svg>|</g></svg>|' icon.svg > "$tmp"
rsvg-convert -w 512 -h 512 "$tmp" -o icon-maskable-512.png
rm "$tmp"
