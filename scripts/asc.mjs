// App Store Connect: ön kontrol (hazirla) ve yükleme sonrası test grubuna ekleme (bekle).
// Depo herkese açık: e-posta adresleri kayda yazılmaz.
import fs from 'node:fs'; import crypto from 'node:crypto';
const { ASC_KEY_ID: KID, ASC_ISSUER_ID: ISS, BUNDLE_ID, ASC_KEY_FILE, ASC_KEY_P8 } = process.env, [mode, no] = process.argv.slice(2);
const die = m => { console.log('::error::' + m); process.exit(1); };
// Telefondan yapıştırırken satırlar birleşmiş veya base64 verilmiş olabilir
let t = ASC_KEY_P8.trim(); if (!t.includes('PRIVATE KEY')) { const d = Buffer.from(t, 'base64').toString(); if (d.includes('PRIVATE KEY')) t = d; }
const govde = t.replace(/[-–—\s]*(BEGIN|END) PRIVATE KEY[-–—\s]*/g, '').replace(/\s+/g, '');
const pem = `-----BEGIN PRIVATE KEY-----\n${(govde.match(/.{1,64}/g) || []).join('\n')}\n-----END PRIVATE KEY-----\n`;
let key; try { key = crypto.createPrivateKey(pem); } catch { die('ASC_KEY_P8 okunamadı: dosyadaki yazının tamamı kopyalanmamış olabilir'); }
fs.writeFileSync(ASC_KEY_FILE, pem, { mode: 0o600 });
const b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => { const n = Math.floor(Date.now() / 1000), h = b({ alg: 'ES256', kid: KID, typ: 'JWT' }) + '.' + b({ iss: ISS, iat: n, exp: n + 900, aud: 'appstoreconnect-v1' }); return h + '.' + crypto.sign('sha256', Buffer.from(h), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url'); };
async function api(m, u, body) { const r = await fetch('https://api.appstoreconnect.apple.com' + u, { method: m, headers: { Authorization: 'Bearer ' + jwt(), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), x = await r.text(); if (!r.ok) { const e = new Error(`${m} ${u.split('?')[0]} -> ${r.status} ${(() => { try { return JSON.parse(x).errors.map(e => e.code + ': ' + e.title).join('; '); } catch { return ''; } })()}`); e.status = r.status; throw e; } return x ? JSON.parse(x) : {}; }
const app = async () => (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE_ID}`)).data.find(a => a.attributes.bundleId == BUNDLE_ID);

if (mode == 'hazirla') {
  let ids; try { ids = (await api('GET', `/v1/bundleIds?filter[identifier]=${BUNDLE_ID}`)).data; } catch (e) { die(e.status == 401 ? 'Apple anahtarı kabul etmedi: ASC_KEY_P8 ile Key ID eşleşmiyor olabilir' : e.message); }
  if (!ids.some(x => x.attributes.identifier == BUNDLE_ID)) { await api('POST', '/v1/bundleIds', { data: { type: 'bundleIds', attributes: { identifier: BUNDLE_ID, name: 'Son Sniper', platform: 'IOS' } } }); console.log('Uygulama kimliği oluşturuldu'); } else console.log('Uygulama kimliği var');
  const a = await app(); if (!a) { const q = o => /son|sniper|siper/i.test(o); for (const x of (await api('GET', '/v1/apps?limit=200')).data) if (q(x.attributes.name + x.attributes.bundleId)) console.log('Benzer uygulama:', x.attributes.name, x.attributes.bundleId); for (const x of (await api('GET', '/v1/bundleIds?limit=200')).data) if (q(x.attributes.name + x.attributes.identifier)) console.log('Benzer kimlik:', x.attributes.name, x.attributes.identifier); } if (!a) die(`App Store Connect'te ${BUNDLE_ID} için uygulama yok`); console.log('Uygulama kaydı var:', a.attributes.name);
} else if (mode == 'durum') {
  const giz = m => (m || '?').replace(/^(.).*(.)@(.).*$/, '$1***$2@$3***'), a = await app();
  const B = await api('GET', `/v1/builds?filter[app]=${a.id}&limit=5&include=buildBetaDetail`); for (const x of B.data) console.log('Sürüm', x.attributes.version, x.attributes.processingState); for (const x of B.included || []) console.log('  iç test:', x.attributes.internalBuildState, 'dış test:', x.attributes.externalBuildState);
  for (const u of (await api('GET', '/v1/users?limit=100')).data) console.log('Ekip üyesi:', giz(u.attributes.username), u.attributes.roles.join(','), 'tüm uygulamalar:', u.attributes.allAppsVisible);
  for (const g of (await api('GET', `/v1/apps/${a.id}/betaGroups?limit=50`)).data) { console.log('Grup:', g.attributes.name, 'iç:', g.attributes.isInternalGroup, 'tüm sürümler:', g.attributes.hasAccessToAllBuilds); for (const t of (await api('GET', `/v1/betaGroups/${g.id}/betaTesters?limit=200`)).data) console.log('  test kullanıcısı:', giz(t.attributes.email), t.attributes.inviteType, t.attributes.state); }
  const gor = new Set(); for (const g of (await api('GET', `/v1/apps/${a.id}/betaGroups?limit=50`)).data) if (g.attributes.isInternalGroup) for (const t of (await api('GET', `/v1/betaGroups/${g.id}/betaTesters?limit=200`)).data) if (t.attributes.state == 'INVITED' && !gor.has(t.attributes.email)) { gor.add(t.attributes.email); try { await api('POST', '/v1/betaTesterInvitations', { data: { type: 'betaTesterInvitations', relationships: { app: { data: { type: 'apps', id: a.id } }, betaTester: { data: { type: 'betaTesters', id: t.id } } } } }); console.log('Davet yeniden gönderildi:', giz(t.attributes.email)); } catch (e) { console.log('Davet gönderilemedi:', giz(t.attributes.email), e.message); } }
} else {
  const a = await app(), rel = (type, id) => ({ data: [{ type, id }] });
  let build; for (let i = 0; i < 50 && !build; i++) { build = (await api('GET', `/v1/builds?filter[app]=${a.id}&filter[version]=${no}&limit=5`)).data.find(x => x.attributes.processingState != 'PROCESSING'); if (!build) await new Promise(r => setTimeout(r, 20000)); }
  if (!build) { console.log('::warning::Apple hâlâ işliyor, birazdan TestFlight\'ta görünür'); } else console.log('Apple işledi:', build.attributes.processingState);
  try {
    let g = (await api('GET', `/v1/apps/${a.id}/betaGroups?limit=50`)).data.find(x => x.attributes.name == 'Ekip');
    if (!g) g = (await api('POST', '/v1/betaGroups', { data: { type: 'betaGroups', attributes: { name: 'Ekip', isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: { data: { type: 'apps', id: a.id } } } } })).data;
    const sahip = (await api('GET', '/v1/users?limit=100')).data.find(u => u.attributes.roles.includes('ACCOUNT_HOLDER')); if (!sahip) throw new Error('hesap sahibi bulunamadı');
    const mail = sahip.attributes.username, uye = (await api('GET', `/v1/betaGroups/${g.id}/betaTesters?limit=200`)).data.length;
    if (!uye) { try { await api('POST', '/v1/betaTesters', { data: { type: 'betaTesters', attributes: { email: mail, firstName: sahip.attributes.firstName, lastName: sahip.attributes.lastName }, relationships: { betaGroups: rel('betaGroups', g.id) } } }); } catch (e) { const v = (await api('GET', `/v1/betaTesters?filter[email]=${encodeURIComponent(mail)}`)).data[0]; if (!v) throw e; await api('POST', `/v1/betaGroups/${g.id}/relationships/betaTesters`, rel('betaTesters', v.id)); } }
    console.log('Test grubu hazır, hesap sahibi ekli');
  } catch (e) { console.log('::warning::Test grubu ayarlanamadı: ' + e.message); }
}
