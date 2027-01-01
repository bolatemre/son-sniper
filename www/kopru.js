/* Telefon uygulaması köprüsü: AdMob (ödüllü + maç arası), izin ekranları, dil seçimi. */
(() => {
  const DIL = 'sonsiper_dil'; window.__dil = document.documentElement.lang; window.__dilSec = () => { const d = window.__dil == 'tr' ? 'en' : 'tr'; try { localStorage.setItem(DIL, d); } catch (e) { } location.replace(d + '.html'); };
  const C = window.Capacitor, native = !!C?.isNativePlatform?.(); if (!native) return;
  let A = C.Plugins?.AdMob; try { if (!A && C.registerPlugin) A = C.registerPlugin('AdMob'); } catch (e) { } if (!A) return;
  const ID = { odul: 'ca-app-pub-6236520075152909/5996673801', gecis: 'ca-app-pub-6236520075152909/3374525682' }, isTesting = !!window.__reklamTest;
  let acik = false, odulHazir = false, gecisHazir = false, odulYuk = null, mac = 0, sonAn = 0, gizlilik = false;
  const sure = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('süre')), ms))]);
  const odulYukle = () => odulYuk ||= sure(A.prepareRewardVideoAd({ adId: ID.odul, isTesting }), 15000).then(() => { odulHazir = true; }, e => { odulHazir = false; console.log('ödüllü reklam yok:', e?.message || e?.code || e); }).then(() => { odulYuk = null; R.onready?.(); if (!odulHazir) setTimeout(odulYukle, 60000); });
  const gecisYukle = () => { A.prepareInterstitial({ adId: ID.gecis, isTesting }).then(() => { gecisHazir = true; }, () => { gecisHazir = false; setTimeout(gecisYukle, 90000); console.log('geçiş reklamı yok'); }); };
  /* reklam kapanana kadar bekler; hiçbir olay gelmezse oyunu kilitlemez */
  const goster = async (on, ac, olay) => { const L = []; let odul = false, bitti; const son = new Promise(r => { bitti = r; }); try { if (olay.odul) L.push(await A.addListener(olay.odul, () => { odul = true; })); L.push(await A.addListener(olay.kapandi, () => setTimeout(bitti, 250))); L.push(await A.addListener(olay.hata, () => bitti())); ac().catch(() => bitti()); await sure(son, 150000).catch(() => { }); } finally { for (const h of L) try { h.remove(); } catch (e) { } } return odul; };
  const R = window.__ads = {
    ready: () => acik && odulHazir, privacyNeeded: () => gizlilik, privacy: () => A.showPrivacyOptionsForm().catch(() => { }),
    async reward() { if (!odulHazir) return null; odulHazir = false; const ok = await goster(0, () => A.showRewardVideoAd(), { odul: 'onRewardedVideoAdReward', kapandi: 'onRewardedVideoAdDismissed', hata: 'onRewardedVideoAdFailedToShow' }); sonAn = Date.now(); odulYukle(); return ok; },
    /* her 3 maçta bir, en az 3 dakika arayla; o maçta ödüllü izlendiyse atla */
    async between(izledi) { mac++; if (mac < 3 || izledi || !gecisHazir || Date.now() - sonAn < 180000) return; mac = 0; gecisHazir = false; await goster(0, () => A.showInterstitial(), { kapandi: 'interstitialAdDismissed', hata: 'interstitialAdFailedToShow' }); sonAn = Date.now(); gecisYukle(); },
  };
  (async () => {
    await new Promise(r => { if (document.readyState == 'complete') r(); else addEventListener('load', r); }); await new Promise(r => setTimeout(r, 2500)); if (document.hidden) await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); setTimeout(r, 800); } }; document.addEventListener('visibilitychange', f); });
    try { const s = await A.trackingAuthorizationStatus(); if (s?.status == 'notDetermined') await A.requestTrackingAuthorization(); } catch (e) { }
    let izin = true; try { let c = await sure(A.requestConsentInfo(), 12000); if (c?.isConsentFormAvailable && c.status == 'REQUIRED') c = await A.showConsentForm(); console.log('reklam onayı', JSON.stringify(c)); gizlilik = c?.privacyOptionsRequirementStatus == 'REQUIRED'; if (c && c.canRequestAds === false) izin = false; } catch (e) { console.log('onay bilgisi alınamadı', e?.message); }
    if (!izin) return; try { await A.initialize({ initializeForTesting: isTesting, maxAdContentRating: 'Teen' }); acik = true; odulYukle(); gecisYukle(); } catch (e) { console.log('reklam başlatılamadı', e?.message); }
  })();
})();
