#!/usr/bin/env bash
# Son Sniper: iPhone derlemesi ve TestFlight yüklemesi
set -euo pipefail
export TEAM_ID=Z5ZU32M6W4 ASC_KEY_ID=24S6H5YQ66 ASC_ISSUER_ID=ab9b64ae-e251-4e02-b25f-e51f11fccc2d BUNDLE_ID=com.sonsniper.app
BUILD_NUMBER="${BUILD_NUMBER:-1}"; SURUM="$(tr -d ' \n\r' < surum.txt)"; TMP="${RUNNER_TEMP:-/tmp}"
xcodebuild -version

[ -n "${ASC_KEY_P8:-}" ] || { echo "::error::ASC_KEY_P8 secret'ı yok"; exit 3; }
export ASC_KEY_FILE="$TMP/AuthKey_${ASC_KEY_ID}.p8"
trap 'rm -f "$ASC_KEY_FILE"' EXIT
node scripts/asc.mjs hazirla

export ADMOB_APP_ID="$(tr -d ' \n\r' < admob.txt)"; case "$ADMOB_APP_ID" in ca-app-pub-*~*) ;; *) echo "::error::admob.txt içinde uygulama kimliği yok"; exit 4;; esac
bash scripts/proje.sh

AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$ASC_KEY_FILE" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
echo "::group::Arşiv"
# İmza yalnızca dışa aktarırken atılır; her derlemede yeni geliştirici sertifikası birikmez
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$TMP/App.xcarchive" archive CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM=$TEAM_ID \
  PRODUCT_BUNDLE_IDENTIFIER=$BUNDLE_ID TARGETED_DEVICE_FAMILY=1 IPHONEOS_DEPLOYMENT_TARGET=16.4 MARKETING_VERSION=$SURUM CURRENT_PROJECT_VERSION=$BUILD_NUMBER
echo "::endgroup::"

# Gömülü çerçeveler imzasız kalırsa dışa aktarma onları atlar; geçici imza atılır, dışa aktarırken gerçek imzayla değişir
APPDIR="$TMP/App.xcarchive/Products/Applications/App.app"
find "$APPDIR/Frameworks" -maxdepth 1 \( -name '*.framework' -o -name '*.dylib' \) -exec codesign --force --sign - {} \;
codesign --force --sign - "$APPDIR"

cat > "$TMP/export.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>${TEAM_ID}</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$TMP/App.xcarchive" -exportOptionsPlist "$TMP/export.plist" -exportPath "$TMP/export" "${AUTH[@]}"
echo "YUKLENDI: $SURUM ($BUILD_NUMBER)"
node scripts/asc.mjs bekle "$BUILD_NUMBER"
