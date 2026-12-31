#!/bin/bash
set -euo pipefail
app=build/Stashget-darwin-arm64/Stashget.app
dmg=build/Stashget-macOS-arm64.dmg
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
if [[ "${SIGN_RELEASE:-false}" == true ]]; then
  codesign --verify --deep --strict "$app"
  for file in "$app" "$app/Contents/Resources/desktop-bin/stash"; do
    codesign -dv --verbose=4 "$file" 2>&1 | grep '^Authority=Developer ID Application:'
  done
fi
ditto "$app" "$stage/Stashget.app"
ln -s /Applications "$stage/Applications"
hdiutil create -ov -volname Stashget -srcfolder "$stage" -format UDZO "$dmg"
if [[ "${SIGN_RELEASE:-false}" == true ]]; then
  codesign --timestamp --sign "$MAC_SIGN_IDENTITY" "$dmg"
  xcrun notarytool submit "$dmg" --wait --apple-id "$APPLE_ID" --team-id "$APPLE_TEAM_ID" --password "$APPLE_APP_PASSWORD"
  xcrun stapler staple "$dmg"
  xcrun stapler validate "$dmg"
  codesign --verify --strict "$dmg"
  spctl --assess --type open --context context:primary-signature "$dmg"
fi
hdiutil verify "$dmg"
