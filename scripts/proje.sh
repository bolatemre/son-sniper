#!/usr/bin/env bash
# iOS projesini www klasöründen kurar (build-ios.sh ve simulator.yml kullanır)
set -euo pipefail
echo "::group::Proje"
for i in 1 2 3; do npm install --no-audit --no-fund && break; [ "$i" = 3 ] && exit 1; sleep 15; done
rm -rf ios; npx cap add ios --packagemanager SPM
npx capacitor-assets generate --ios --iconBackgroundColor '#14181a' --splashBackgroundColor '#14181a' --splashBackgroundColorDark '#14181a'
npx cap sync ios
echo "::endgroup::"

P=ios/App/App/Info.plist; PB=/usr/libexec/PlistBuddy
for k in UISupportedInterfaceOrientations "UISupportedInterfaceOrientations~ipad" UIStatusBarHidden UIRequiresFullScreen ITSAppUsesNonExemptEncryption CFBundleDevelopmentRegion; do $PB -c "Delete :$k" $P 2>/dev/null || true; done
$PB -c "Add :UISupportedInterfaceOrientations array" -c "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationLandscapeRight" -c "Add :UISupportedInterfaceOrientations:1 string UIInterfaceOrientationLandscapeLeft" \
    -c "Add :UIStatusBarHidden bool true" -c "Add :UIRequiresFullScreen bool true" -c "Add :ITSAppUsesNonExemptEncryption bool false" -c "Add :CFBundleDevelopmentRegion string en" $P
for k in CFBundleLocalizations GADApplicationIdentifier NSUserTrackingUsageDescription SKAdNetworkItems; do $PB -c "Delete :$k" $P 2>/dev/null || true; done
$PB -c "Add :CFBundleLocalizations array" -c "Add :CFBundleLocalizations:0 string en" -c "Add :CFBundleLocalizations:1 string tr" \
    -c "Add :GADApplicationIdentifier string $ADMOB_APP_ID" \
    -c "Add :NSUserTrackingUsageDescription string This lets us show ads that are more relevant to you. The game works the same if you decline. / Sana daha uygun reklamlar göstermemizi sağlar. İzin vermesen de oyun aynı çalışır." \
    -c "Add :SKAdNetworkItems array" -c "Add :SKAdNetworkItems:0 dict" -c "Add :SKAdNetworkItems:0:SKAdNetworkIdentifier string cstr6suwn9.skadnetwork" $P

# Oyun ekranı: sayfa kaymaz, alt çizgi gizlenir, kenar hareketleri oyunu bölmez
cat >> ios/App/App/AppDelegate.swift <<'SWIFT'

class OyunViewController: CAPBridgeViewController {
    override var prefersStatusBarHidden: Bool { return true }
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

