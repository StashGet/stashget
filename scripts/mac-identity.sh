#!/bin/bash
set -euo pipefail
: "${MAC_CERTIFICATE:?Set MAC_CERTIFICATE to a base64 Developer ID Application P12}"
: "${MAC_CERTIFICATE_PASSWORD:?Missing P12 password}"
keychain="$RUNNER_TEMP/stashget.keychain-db"
password=$(openssl rand -hex 32)
cert="$RUNNER_TEMP/developer.p12"
trap 'rm -f "$cert"' EXIT
umask 077
printf '%s' "$MAC_CERTIFICATE" | base64 -D > "$cert"
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 3600 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$cert" -k "$keychain" -P "$MAC_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" >/dev/null
security list-keychains -d user -s "$keychain" "$HOME/Library/Keychains/login.keychain-db"
identity=$(security find-identity -v -p codesigning "$keychain" | awk -F '"' '/"Developer ID Application:/ {print $2; exit}')
test -n "$identity"
echo "MAC_SIGN_IDENTITY=$identity" >> "$GITHUB_ENV"
