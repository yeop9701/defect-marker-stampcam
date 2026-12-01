/* 2026-12-01 — 자동저장
     ① 저장공간이 가득 차면(QuotaExceededError → 거래 abort) 「자동저장 실패」 알림이 뜬다
     ② 사진·도면 그림은 한 장씩 따로(blob:) 저장 — 사진을 하나 붙이면 그 한 장만 새로 쓴다
     ③ 새로고침 → 복구하면 사진·도면 그림이 그대로, 조각이 없으면 그것만 빼고 알림
     ④ 지운 사진 조각은 정리(runBlobGc), 「무시」는 조각까지 지움, 예전(v1) images 기록도 복구

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     node tests/test-1201.mjs                                                       */
import { connect } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE = process.env.BASE_URL || 'http://localhost:8125';
const ORIGIN = new URL(BASE).origin;
const APP = process.env.APP_URL || (BASE + '/defect-marker-stampcam/index.html');
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, { 실제: a, 바람: b });
const D = '__markerDbg.getActiveDrawing()';
const T = '__markerDbg.t1201';

// 자동저장 DB 를 직접 읽는 도우미 (페이지 안)
const DBH = `const __db=()=>new Promise(r=>{const q=indexedDB.open(${T}.AUTOSAVE_DB_NAME);q.onsuccess=()=>r(q.result);});
  const __all=async()=>{const db=await __db();return await new Promise(r=>{const tx=db.transaction(${T}.AUTOSAVE_STORE,'readonly');const st=tx.objectStore(${T}.AUTOSAVE_STORE);const k=st.getAllKeys();k.onsuccess=()=>r(k.result);});};
  const __get=async(key)=>{const db=await __db();return await new Promise(r=>{const q=db.transaction(${T}.AUTOSAVE_STORE,'readonly').objectStore(${T}.AUTOSAVE_STORE).get(key);q.onsuccess=()=>r(q.result);});};
  const __del=async(key)=>{const db=await __db();return await new Promise(r=>{const tx=db.transaction(${T}.AUTOSAVE_STORE,'readwrite');tx.objectStore(${T}.AUTOSAVE_STORE).delete(key);tx.oncomplete=()=>r(true);});};
  const __put=async(key,v)=>{const db=await __db();return await new Promise(r=>{const tx=db.transaction(${T}.AUTOSAVE_STORE,'readwrite');tx.objectStore(${T}.AUTOSAVE_STORE).put(v,key);tx.oncomplete=()=>r(true);});};`;
const inPage = (body) => ev(`(async()=>{${DBH} ${body}})()`);
const blobKeys = () => inPage(`return (await __all()).filter(k=>String(k).startsWith('blob:'));`);
const toasts = () => ev(`[...document.querySelectorAll('.app-toast')].map(e=>e.textContent).join(' | ')`);

// 서로 다른 사진 한 장(data URL) — n 으로 내용이 달라진다
const PIC = (n) => `(()=>{const c=document.createElement('canvas');c.width=120;c.height=90;const x=c.getContext('2d');
  x.fillStyle='hsl(${(n * 47) % 360},70%,60%)';x.fillRect(0,0,120,90);x.fillStyle='#000';x.font='40px sans-serif';x.fillText('${n}',20,60);return c.toDataURL('image/jpeg',0.8)})()`;

async function open() {
  await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
}
async function freshBoot() {
  await cdp.send('DOM.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP }); await sleep(600);
  await cdp.send('Storage.clearDataForOrigin', { origin: ORIGIN, storageTypes: 'all' });
  await ev(`localStorage.setItem('defectMarkerTabletMode_v1','off'); true`);
  await open();
}
// 도면 하나 + 사진 붙은 결함 셋
async function makeProject() {
  await ev(`new Promise(res=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d');x.fillStyle='#eef';x.fillRect(0,0,400,300);x.fillStyle='#000';x.fillRect(0,0,400,4);
    const src=c.toDataURL('image/png');const img=new Image();img.onload=()=>{__markerDbg.addBlankDrawing();setTimeout(()=>{const d=${D};
    d.imgSrc=src;d.imgEl=img;d.naturalW=400;d.naturalH=300;d.baseW=400;d.baseH=300;d.isBlank=false;d.name='1층';
    const mk=(id,x,y,ph)=>({id,uid:id+'0000000',typeKey:'wall',xPct:x,yPct:y,angle:180,lenMult:1,rptDefect:'균열',photos:ph});
    d.markers=[mk('a',20,30,[${PIC(1)}]),mk('b',50,30,[${PIC(2)},${PIC(3)}]),mk('c',70,60,[])];
    __markerDbg.renderCanvas();__markerDbg.renderTable();res(true)},500)};img.src=src;})`);
  await ev(`document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
}
// 다음 put 들을 세는 덫
const trapPuts = () => ev(`(()=>{window.__puts=[];const o=IDBObjectStore.prototype.put;if(!window.__origPut)window.__origPut=o;
  IDBObjectStore.prototype.put=function(v,k){window.__puts.push({k:String(k),n:typeof v==='string'?v.length:JSON.stringify(v).length});return window.__origPut.call(this,v,k);};return true})()`);
const untrap = () => ev(`(()=>{if(window.__origPut)IDBObjectStore.prototype.put=window.__origPut;return window.__puts})()`);

/* ---------------- ① 저장공간 초과 알림 ---------------- */
console.log('\n[① 저장공간이 가득 차면 알림]');
await freshBoot();
await makeProject();
await sleep(1600);
const bk0 = await blobKeys();
// 「저장공간 가득」 흉내 : 자동저장 DB 의 쓰기 거래를 브라우저가 하듯 QuotaExceededError 로 abort 시킨다.
// (크롬의 Storage.overrideQuotaForOrigin 은 자동 실행에서 들쭉날쭉해 검사에 못 씀 — 손으로 한 실험에서는
//  실제 할당량 초과 때 거래에 error 는 안 오고 abort(QuotaExceededError)만 오는 것을 확인했다.)
await ev(`(()=>{const o=IDBDatabase.prototype.transaction;window.__origTx=o;IDBDatabase.prototype.transaction=function(names,mode,...r){
  const tx=o.call(this,names,mode,...r);
  if(window.__quotaFull&&mode==='readwrite'&&this.name===${T}.AUTOSAVE_DB_NAME){
    Object.defineProperty(tx,'error',{get:()=>new DOMException('quota','QuotaExceededError')});
    queueMicrotask(()=>{try{tx.abort()}catch(e){}});
  }
  return tx;};window.__quotaFull=true;return true})()`);
const r1 = await ev(`${T}.autosaveWriteEntries([['quota-probe','x'.repeat(200000)]])`);
eq(r1, false, '쓰기가 막히면 false 로 끝난다(예전엔 약속이 끝나지 않음)');
ok(!(await toasts()).includes('자동저장'), '  한 번 실패는 조용히');
const r2 = await ev(`${T}.saveImagesNow()`);
eq(r2, false, '  사진 저장도 실패로 끝난다');
const t1 = await toasts();
ok(t1.includes('저장공간이 가득'), '두 번 연속 실패 → 「저장공간이 가득 찼습니다」 알림', t1);
eq(await ev(`${T}.imagesDirty`), true, '  실패한 사진 저장은 다음 틱에 다시 하도록 남는다');
eq(await blobKeys(), bk0, '  막힌 거래는 조각도 남기지 않는다(전부 아니면 전무)');
await ev(`window.__quotaFull=false; true`);
await ev(`document.querySelectorAll('.app-toast').forEach(e=>e.remove()); ${T}.runAutosaveTick(); true`); await sleep(800);
eq(await ev(`${T}.imagesDirty`), false, '공간이 생기면 30초 틱에서 다시 저장해 성공');
await ev(`${T}.runBlobGc()`);
eq((await blobKeys()).length, 4, '  조각 4개(도면 그림 1 + 사진 3)');

/* ---------------- ② 한 장씩 저장 ---------------- */
console.log('\n[② 사진은 한 장씩 따로, 새 사진만 쓴다]');
const rec = await inPage(`return await __get(${T}.imagesKeyFor(${T}.currentProjectUuid));`);
eq(rec && rec.data && rec.data.v, 2, 'images 기록은 v:2(열쇠 목록)');
ok(JSON.stringify(rec).length < 2000, '  images 기록에 사진 데이터가 들어 있지 않다', JSON.stringify(rec).length);
ok(rec.data.drawings[0].img.startsWith('blob:') && rec.data.drawings[0].photosByMarker.every(p => p.photos.every(k => k.startsWith('blob:'))), '  도면 그림·사진 모두 blob: 열쇠');
const photoLen = await ev(`${PIC(4)}.length`);
await trapPuts();
await ev(`(()=>{${D}.markers.find(m=>m.id==='c').photos.push(${PIC(4)});return true})()`);
await ev(`${T}.saveImagesNow()`);
const puts = await untrap();
eq(puts.length, 2, '사진 하나 붙이고 저장 → 쓰기 2번(새 사진 1 + 목록 1)', puts);
ok(puts.filter(p => p.k.startsWith('blob:')).length === 1 && puts.find(p => p.k.startsWith('blob:')).n === photoLen, '  새로 쓴 조각은 붙인 사진 그것뿐');
await trapPuts();
await ev(`${T}.markImagesDirty(); true`); await sleep(1600);
const puts2 = await untrap();
eq(puts2.map(p => p.k.startsWith('blob:') ? 'blob' : 'rec'), ['rec'], '바뀐 사진이 없으면 목록만 다시 쓴다');
// 같은 사진을 두 결함에 붙여도 조각은 하나
await ev(`(()=>{${D}.markers.find(m=>m.id==='a').photos.push(${D}.markers.find(m=>m.id==='b').photos[0]);return true})()`);
await ev(`${T}.saveImagesNow()`);
eq((await blobKeys()).length, 5, '같은 사진은 조각 하나를 함께 쓴다(5개)');

/* ---------------- ③ 새로고침 → 복구 ---------------- */
console.log('\n[③ 새로고침 → 복구]');
const before = await ev(`(()=>{const d=${D};return {img:d.imgSrc.length,ph:d.markers.map(m=>[m.id,(m.photos||[]).map(p=>${T}.autosaveBlobKey(p))])}})()`);
await ev(`${T}.runAutosaveTick(); true`); await sleep(800);
await open();
ok(await ev(`!!document.getElementById('btnRecoveryRestore')`), '복구 배너가 뜬다');
await ev(`document.getElementById('btnRecoveryRestore').click(); true`); await sleep(1500);
const after = await ev(`(()=>{const d=${D};return d?{img:(d.imgSrc||'').length,ph:d.markers.map(m=>[m.id,(m.photos||[]).map(p=>${T}.autosaveBlobKey(p))])}:null})()`);
eq(after, before, '도면 그림·사진(내용까지)이 그대로 돌아온다');
ok(!(await toasts()).includes('찾지 못해'), '  빠진 것 없으면 알림 없음');
await trapPuts();
await ev(`${T}.saveImagesNow()`);
eq((await untrap()).filter(p => p.k.startsWith('blob:')).length, 0, '  복구한 뒤 저장은 조각을 다시 쓰지 않는다');

/* ---------------- ④ 정리 ---------------- */
console.log('\n[④ 지운 사진 조각 정리]');
const gone = await ev(`(()=>{const m=${D}.markers.find(m=>m.id==='c');const k=${T}.autosaveBlobKey(m.photos[0]);m.photos=[];return k})()`);
await ev(`${T}.saveImagesNow()`);
ok((await blobKeys()).includes(gone), '지운 직후엔 조각이 남아 있다(정리 전)');
const removed = await ev(`${T}.runBlobGc()`);
eq(removed, 1, '정리하면 아무도 안 쓰는 조각 1개만 지운다');
eq((await blobKeys()).length, 4, '  남은 조각 4개');
ok(!(await blobKeys()).includes(gone), '  지운 사진의 조각이 없어졌다');
await trapPuts();
await ev(`(()=>{${D}.markers.find(m=>m.id==='c').photos=[${PIC(4)}];return true})()`);
await ev(`${T}.saveImagesNow()`);
eq((await untrap()).filter(p => p.k.startsWith('blob:')).length, 1, '  정리한 조각을 다시 붙이면 다시 쓴다(알던 목록도 맞춰짐)');

/* ---------------- ⑤ 조각이 없으면 그것만 빼고 복구 ---------------- */
console.log('\n[⑤ 조각이 빠진 자동저장]');
await ev(`${T}.runAutosaveTick(); true`); await sleep(800);
const lost = await ev(`${T}.autosaveBlobKey(${D}.markers.find(m=>m.id==='b').photos[1])`);
await inPage(`return await __del(${JSON.stringify(lost)});`);
await open();
await ev(`document.getElementById('btnRecoveryRestore').click(); true`); await sleep(1500);
eq(await ev(`${D}.markers.map(m=>[m.id,(m.photos||[]).length])`), [['a', 2], ['b', 1], ['c', 1]], '없는 사진 한 장만 빠지고 나머지는 복구');
ok((await toasts()).includes('1개를 찾지 못해'), '  「1개를 찾지 못해 빼고 복구」 알림', await toasts());

/* ---------------- ⑥ 예전(v1) 형식 ---------------- */
console.log('\n[⑥ 예전 형식(사진이 기록 안에 든 v1)도 복구]');
await freshBoot();
await makeProject();
await ev(`${T}.runAutosaveTick(); true`); await sleep(800);
const uuid = await ev(`${T}.currentProjectUuid`);
await inPage(`const d=${D};await __put(${T}.imagesKeyFor('${uuid}'),{savedAt:Date.now(),data:{drawings:[{id:d.id,imgSrc:d.imgSrc,photosByMarker:d.markers.filter(m=>m.photos.length).map(m=>({id:m.id,photos:m.photos}))}]}});
  for(const k of (await __all()).filter(k=>String(k).startsWith('blob:'))) await __del(k); return true;`);
await open();
await ev(`document.getElementById('btnRecoveryRestore').click(); true`); await sleep(1500);
eq(await ev(`[(${D}.imgSrc||'').slice(0,22), ${D}.markers.map(m=>(m.photos||[]).length)]`), ['data:image/png;base64,', [1, 2, 0]], '예전 기록에서 도면·사진 복구');
await ev(`${T}.saveImagesNow()`); await ev(`${T}.runBlobGc()`);
eq((await blobKeys()).length, 4, '  다음 저장부터 새 형식(조각 4개)');

/* ---------------- ⑦ 「무시」 ---------------- */
console.log('\n[⑦ 복구 배너 「무시」는 조각까지 지운다]');
await ev(`${T}.runAutosaveTick(); true`); await sleep(800);
await open();
await ev(`document.getElementById('btnRecoveryDismiss').click(); true`); await sleep(1200);
eq(await blobKeys(), [], '조각이 하나도 남지 않는다');
eq((await inPage(`return await __all();`)).filter(k => /^(meta|images):/.test(k)), [], '  meta·images 기록도 없다');

console.log(`\n${passes} 통과 · ${fails} 실패`);
process.exit(fails ? 1 : 0);
