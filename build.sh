#!/bin/zsh
set -eu
cd "$(dirname "$0")"
app="${1:-Offer Scout.app}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$tmp/Scout.iconset"
swift icon.swift "$tmp/Scout.iconset"
iconutil -c icns -o "$app/Contents/Resources/Scout.icns" "$tmp/Scout.iconset"
cp info.plist "$app/Contents/Info.plist"
cp -R ui "$app/Contents/Resources/"
swiftc -swift-version 5 -target arm64-apple-macos14.0 -O main.swift Browser.swift -o "$app/Contents/MacOS/OfferScout"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
