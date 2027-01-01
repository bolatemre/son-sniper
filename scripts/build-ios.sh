#!/usr/bin/env bash
# Son Siper: iPhone derlemesi ve TestFlight yüklemesi
set -euo pipefail
export TEAM_ID=Z5ZU32M6W4 ASC_KEY_ID=24S6H5YQ66 ASC_ISSUER_ID=ab9b64ae-e251-4e02-b25f-e51f11fccc2d BUNDLE_ID=com.bolatemre.sonsiper
BUILD_NUMBER="${BUILD_NUMBER:-1}"; SURUM="$(tr -d ' \n\r' < surum.txt)"; TMP="${RUNNER_TEMP:-/tmp}"
xcodebuild -version

[ -n "${ASC_KEY_P8:-}" ] || { echo "::error::ASC_KEY_P8 secret'ı yok"; exit 3; }
export ASC_KEY_FILE="$TMP/AuthKey_${ASC_KEY_ID}.p8"
trap 'rm -f "$ASC_KEY_FILE"' EXIT
node scripts/asc.mjs hazirla

echo "::group::Proje"
for i in 1 2 3; do npm install --no-audit --no-fund && break; [ "$i" = 3 ] && exit 1; sleep 15; done
rm -rf ios; npx cap add ios --packagemanager SPM
npx capacitor-assets generate --ios --iconBackgroundColor '#14181a' --splashBackgroundColor '#14181a' --splashBackgroundColorDark '#14181a'
npx cap sync ios
echo "::endgroup::"

P=ios/App/App/Info.plist; PB=/usr/libexec/PlistBuddy
for k in UISupportedInterfaceOrientations "UISupportedInterfaceOrientations~ipad" UIStatusBarHidden UIRequiresFullScreen ITSAppUsesNonExemptEncryption CFBundleDevelopmentRegion; do $PB -c "Delete :$k" $P 2>/dev/null || true; done
$PB -c "Add :UISupportedInterfaceOrientations array" -c "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationLandscapeRight" -c "Add :UISupportedInterfaceOrientations:1 string UIInterfaceOrientationLandscapeLeft" \
    -c "Add :UIStatusBarHidden bool true" -c "Add :UIRequiresFullScreen bool true" -c "Add :ITSAppUsesNonExemptEncryption bool false" -c "Add :CFBundleDevelopmentRegion string tr" $P

# Oyun ekranı: sayfa kaymaz, alt çizgi gizlenir, kenar hareketleri oyunu bölmez
cat >> ios/App/App/AppDelegate.swift <<'SWIFT'

class OyunViewController: CAPBridgeViewController {
    override var prefersStatusBarHidden: Bool { return true }
    override var prefersHomeIndicatorAutoHidden: Bool { return false }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { return .all }
    override func capacitorDidLoad() {
        webView?.scrollView.isScrollEnabled = false
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        webView?.allowsBackForwardNavigationGestures = false
        UIApplication.shared.isIdleTimerDisabled = true
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }
}
SWIFT
SB=ios/App/App/Base.lproj/Main.storyboard
perl -0pi -e 's/customClass="CAPBridgeViewController"\s+customModule="Capacitor"/customClass="OyunViewController" customModule="App" customModuleProvider="target"/' $SB
grep -q OyunViewController $SB || { echo "::error::Ekran sınıfı değiştirilemedi"; exit 1; }

AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$ASC_KEY_FILE" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
echo "::group::Arşiv"
# İmza yalnızca dışa aktarırken atılır; her derlemede yeni geliştirici sertifikası birikmez
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$TMP/App.xcarchive" archive CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM=$TEAM_ID \
  PRODUCT_BUNDLE_IDENTIFIER=$BUNDLE_ID TARGETED_DEVICE_FAMILY=1 IPHONEOS_DEPLOYMENT_TARGET=16.4 MARKETING_VERSION=$SURUM CURRENT_PROJECT_VERSION=$BUILD_NUMBER
echo "::endgroup::"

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
