/* 2026-12-23 결함마킹 안 스탬프 촬영 — 스탬프 카메라 v1.11.0 과 같은 것
     ① 날짜별 번호 : 날짜가 바뀌면 시작 번호부터, setNext 는 오늘 번호, 「프로젝트 기준 자동」은 오늘 찍은 사진만 센다
     ② 촬영 목록 : 날짜 폴더 → 그날 사진(갤러리처럼 정사각형, 사진이 많아도 안 겹침)
     ③ 번호 검색 (폴더 목록이면 모든 날짜, 폴더 안이면 그 날짜)
     ④ 사진 보기 옆으로 밀어 넘기기(실제 터치), ‹ › 단추 없음(sc39), 보는 중 삭제 → 다음 사진
     ⑤-2 (sc39) 길게 누른 채 끌어서 여러 장 고르기 (실제 터치)
     ⑤ ZIP 은 날짜 폴더로, 「이 날짜 삭제」

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더>
            --use-fake-device-for-media-stream --use-fake-ui-for-media-stream about:blank
     node tests/test-1223.mjs                                                       */
import { connect } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const OUT = fileURLToPath(new URL('./out/', import.meta.url));
const DL = OUT + 'dl-1223/';
mkdirSync(OUT, { recursive: true });
rmSync(DL, { recursive: true, force: true });
mkdirSync(DL, { recursive: true });
const APP = process.env.APP_URL || ((process.env.BASE_URL || 'http://localhost:8125') + '/defect-marker-stampcam/index.html');
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, { 실제: a, 바람: b });
const shot = async (n) => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + n, Buffer.from(data, 'base64')); };
const waitFor = async (expr, ms = 8000) => {
  for (let t = 0; t < ms; t += 100) { if (await ev(expr).catch(() => false)) return true; await sleep(100); }
  return false;
};
const errors = [];
cdp.ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
});
const D = '__markerDbg.getActiveDrawing()';
const X = '__markerDbg.t1127';
const sc = (k) => `document.querySelector('.sc-ov [data-sc="${k}"]')`;
const clickSc = (k) => ev(`${sc(k)}.click(); true`);
const idle = () => waitFor(`!StampCam._debug.ui || !StampCam._debug.ui.busy`);
const dayStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TODAY = dayStr(new Date());
const Y = dayStr(new Date(Date.now() - 86400000));
const setS = (obj) => ev(`(()=>{const s=StampCam._debug.loadSettings();Object.assign(s,${JSON.stringify(obj)});StampCam._debug.saveSettings(s);return true})()`);
const raw = () => ev(`JSON.parse(localStorage.getItem('stampcam.settings.v1')||'{}')`);
const metrics = (w, h) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
const visible = () => ev(`[...document.querySelectorAll('.sc-ov .sc-item:not(.folder)')].filter(b=>!b.hidden).map(b=>b.querySelector('span').textContent)`);
const setSearch = (v) => ev(`(()=>{const i=${sc('lsearch')};i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
const vname = () => ev(`${sc('vname')}.textContent`);
const vpos = () => ev(`${sc('vpos')}.textContent`);

await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.resolve(DL), eventsEnabled: true });
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await metrics(390, 844);
await cdp.send('Page.navigate', { url: APP }); await sleep(800);
await ev(`(async()=>{localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','off'); await new Promise(r=>{const q=indexedDB.deleteDatabase('stampcam');q.onsuccess=q.onerror=q.onblocked=()=>r()}); return true})()`);
await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(800);

console.log('\n[1] 날짜별 번호 — 결함마킹 쪽');
eq(await ev(`StampCam.peek().dailyReset`), true, '「날짜가 바뀌면 1부터」 기본 켜짐 (스탬프 카메라와 같은 설정)');
await setS({ current: 276, sub: 1, numDay: Y, saveMode: 'list' });
eq(await ev(`StampCam.peek().number`), 1, '어제 276 까지였어도 오늘 열면 1');
eq((await raw()).numDay, TODAY, '  설정의 날짜도 오늘로 (스탬프 카메라 앱도 같은 값을 봄)');
await ev(`StampCam.setNext(40); true`);
eq([await ev(`StampCam.peek().number`), (await raw()).numDay], [40, TODAY], 'setNext(40) 은 오늘 번호 — 바로 처음으로 돌아가지 않음');
// 프로젝트 기준 자동 : 오늘 찍은 사진만 센다
const now = Date.now();
const yAt = now - 86400000;
await ev(`(()=>{const d=${D};d.markers=[{id:'a',uid:'a',typeKey:'wall',xPct:50,yPct:30}];const m=d.markers[0];m.rptTag='275';
  m.photos=['data:image/png;base64,AAAA','data:image/png;base64,BBBB'];
  m.photoMeta={[__markerDbg.info.photoKey(m.photos[0])]:{no:'0275',at:${yAt}}};__markerDbg.renderTable();return true})()`);
await ev(`localStorage.removeItem('defectMarkerStampOwner_v1'); true`);
let plan = await ev(`${X}.stampCounterPlan()`);
eq([plan.target, plan.max], [1, 0], '어제 찍은 0275 · 사진번호 칸 275 뿐이면 오늘은 1 부터 (날짜 모르는 사진번호 칸은 안 셈)');
await ev(`(()=>{const m=${D}.markers[0];m.photoMeta[__markerDbg.info.photoKey(m.photos[1])]={no:'0007',at:${now}};return true})()`);
plan = await ev(`${X}.stampCounterPlan()`);
eq([plan.target, plan.max], [8, 7], '오늘 찍은 0007 이 있으면 같은 날 안에서는 8 부터 이어 감');
await setS({ dailyReset: false });
plan = await ev(`${X}.stampCounterPlan()`);
eq(plan.target, 276, '날짜별 번호를 끄면 예전처럼 276 (사진번호 칸 275 + 1)');
await setS({ dailyReset: true, current: 1, numDay: TODAY });
await ev(`(()=>{const d=${D};d.markers[0].photos=[];d.markers[0].photoMeta={};d.markers[0].rptTag='';return true})()`);

console.log('\n[2] 찍기 — 날짜 바뀐 뒤 첫 장은 0001, 목록에 day 기록');
await ev(`StampCam.open({ title: '시험' }); true`);
ok(await waitFor(`!${sc('shutter')}.disabled`, 10000), '촬영 화면 열림');
const N = 12;
for (let i = 0; i < N; i++) { await clickSc('shutter'); await sleep(150); await idle(); }
eq((await raw()).current, N + 1, `${N}장 찍음 → 다음 ${N + 1}`);
const rows = await ev(`StampCam._debug.listShots().then(l=>l.map(x=>[x.numberText,x.day]))`);
ok(rows.length === N && rows.every((r) => r[1] === TODAY), '찍은 사진마다 오늘 날짜(day) 기록', rows.slice(0, 2));
// 어제 찍은 사진 3장(같은 번호 0001~0003)
await ev(`new Promise(r=>{const q=indexedDB.open('stampcam',1);q.onsuccess=()=>{const db=q.result;const st=db.transaction('shots','readwrite').objectStore('shots');
  const g=st.getAll();g.onsuccess=()=>{const src=g.result[0];const base=new Date('${Y}T10:00:00').getTime();
  for(let i=1;i<=3;i++) st.add({name:'KIM000'+i+'.jpg',numberText:'000'+i,memo:'',createdAt:base+i*60000,day:'${Y}',blob:src.blob,thumb:src.thumb,width:src.width,height:src.height});};
  st.transaction.oncomplete=()=>{db.close();r(true)};}})`);

console.log('\n[3] 촬영 목록 — 날짜 폴더');
await clickSc('thumb');
ok(await waitFor(`!${sc('list')}.hidden && document.querySelectorAll('.sc-ov .sc-item.folder').length===2`), '날짜 폴더 2개 (오늘·어제)');
eq(await ev(`[...document.querySelectorAll('.sc-ov .sc-item.folder')].map(b=>[b.dataset.day,b.querySelector('b.cnt').textContent])`),
  [[TODAY, `${N}장`], [Y, '3장']], '최근 날짜가 앞 · 폴더마다 장수');
ok(await ev(`${sc('lsel')}.disabled && ${sc('ldaybar')}.hidden`), '폴더 목록 : [선택] 꺼짐, 날짜 줄 숨김');
await shot('1223-1-folders.png');
await setSearch('1');
let v = await visible();
ok(v.filter((x) => x.startsWith('0001')).length === 2 && v.every((x) => / · \d+\/\d+$/.test(x)), `폴더 목록에서 검색 → 두 날짜의 0001 모두, 날짜 표시 (${v.slice(0, 3).join(' | ')})`, v);
await setSearch('');
await ev(`document.querySelector('.sc-ov .sc-item.folder[data-day="${TODAY}"]').click(); true`);
ok(await waitFor(`document.querySelectorAll('.sc-ov .sc-item:not(.folder)').length===${N} && !${sc('ldaybar')}.hidden`), `오늘 폴더 → ${N}장, 「‹ 날짜 목록」 줄`);
eq(await ev(`[${sc('lzip')}.textContent, ${sc('lclear')}.textContent]`), ['이 날짜 ZIP', '이 날짜 삭제'], '폴더 안 단추는 그 날짜만');

console.log('\n[4] 갤러리처럼 — 칸 정사각형, 사진 많아도 안 겹침 (세로·가로)');
const tiles = () => ev(`(()=>{const b=[...document.querySelectorAll('.sc-ov .sc-item:not(.folder)')];const r=b.map(x=>x.getBoundingClientRect());
  const cols=r.filter(q=>Math.abs(q.top-r[0].top)<1).length;return {w:Math.round(r[0].width),h:Math.round(r[0].height),cols,gap:r[cols]?Math.round(r[cols].top-r[0].bottom):null}})()`);
let t = await tiles();
ok(t.w === t.h && t.w > 90 && t.gap >= 0 && t.gap <= 6, `세로 : ${t.w}×${t.h}, 줄 틈 ${t.gap}px`, t);
await metrics(844, 390); await sleep(600);
t = await tiles();
ok(t.w === t.h && t.gap >= 0 && t.gap <= 6, `가로 : ${t.w}×${t.h}, 줄 틈 ${t.gap}px (예전엔 줄 높이가 눌려 겹침)`, t);
eq(await ev(`(()=>{const s=${sc('lscroll')};return s.scrollHeight>s.clientHeight})()`), true, '  목록 칸 안에서 스크롤');
await shot('1223-2-landscape.png');
await metrics(390, 844); await sleep(400);

console.log('\n[5] 번호 검색 (폴더 안)');
await setSearch('1');
v = await visible();
eq(v[0], '0001', '「1」 → 번호가 딱 같은 0001 맨 앞');
ok(v.length === 4 && v.every((x) => x.includes('1')), `1 들어간 번호만 (${v.join(',')})`, v);
eq(await ev(`${sc('lfound')}.textContent`), '4장', '찾은 수');
await shot('1223-3-search.png');
await clickSc('lsel'); await clickSc('lselall');
eq(await ev(`${sc('lselcount')}.textContent`), '4장 선택', '「전체 선택」 = 검색에 걸린 4장');
await clickSc('lselcancel');
await setSearch('99');
ok(await ev(`!${sc('lnomatch')}.hidden`), '없는 번호 → 「찾는 번호가 없다」');
await setSearch('');

console.log('\n[5-2] 길게 누른 채 끌어서 여러 장 고르기 (sc39, 실제 터치)');
const tileAt = (i) => ev(`(()=>{const r=document.querySelectorAll('.sc-ov .sc-item:not(.folder)')[${i}].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
const dragSel = async (from, to, steps = 8, hold = 700) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  await sleep(hold);
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }] }); await sleep(30); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
};
const selNums = () => ev(`[...document.querySelectorAll('.sc-ov .sc-item.sel span')].map(s=>s.textContent)`);
const sTop0 = await ev(`${sc('lscroll')}.scrollTop`);
await dragSel(await tileAt(0), await tileAt(4));
ok(await ev(`!${sc('lselbar')}.hidden`), '길게 누르면 선택 모드');
eq(await selNums(), ['0012', '0011', '0010', '0009', '0008'], '처음 사진부터 끈 곳까지 5장 (옆·다음 줄)');
eq(await ev(`${sc('lselcount')}.textContent`), '5장 선택', '「5장 선택」');
eq(await ev(`${sc('lscroll')}.scrollTop`), sTop0, '끄는 동안 목록이 안 굴러감');
ok(await ev(`${sc('viewer')}.hidden`), '손을 떼도 사진 보기가 안 열림');
await dragSel(await tileAt(0), await tileAt(1), 4);
eq(await selNums(), ['0010', '0009', '0008'], '고른 사진에서 시작해 끌면 그 범위를 풂');
await shot('1223-3b-drag.png'); await sleep(400);
await clickSc('lselcancel');

console.log('\n[6] 사진 보기 — 옆으로 밀기 (실제 터치)');
await ev(`document.querySelector('.sc-ov .sc-item:not(.folder)').click(); true`);
ok(await waitFor(`!${sc('viewer')}.hidden && ${sc('vpos')}.textContent==='1 / ${N}'`), `열림 1 / ${N}`);
ok((await vname()).includes('0012'), '맨 앞 0012');
const st = await ev(`(()=>{const r=${sc('vstage')}.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
const cy = st.y + st.h / 2;
const swipe = async (x0, x1, steps = 10, gap = 16) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: cy }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: cy }] }); await sleep(gap); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(500);
};
await swipe(st.x + st.w * 0.8, st.x + st.w * 0.2);
ok(await waitFor(`${sc('vname')}.textContent.includes('0011')`, 3000), '왼쪽으로 밀면 다음 0011', await vname());
eq(await vpos(), `2 / ${N}`, '위치 2 / 12');
await swipe(st.x + st.w * 0.2, st.x + st.w * 0.8);
ok(await waitFor(`${sc('vname')}.textContent.includes('0012')`, 3000), '오른쪽으로 밀면 앞 0012', await vname());
await swipe(st.x + st.w * 0.8, st.x + st.w * 0.95);
ok((await vname()).includes('0012'), '첫 사진에서 오른쪽으로 밀어도 그대로');
await swipe(st.x + st.w * 0.5, st.x + st.w * 0.46, 4, 60);
ok((await vname()).includes('0012'), '조금만 천천히 밀면 제자리');
eq(await ev(`document.querySelectorAll('.sc-ov .sc-vnav, .sc-ov [data-sc="vprev"], .sc-ov [data-sc="vnext"]').length`), 0, '사진 위에 ‹ › 단추(가운데 막대)가 없음 (sc39)');
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
await sleep(400);
ok((await vname()).includes('0011'), '→ 키 → 0011');
await shot('1223-4-viewer.png');
await ev(`window.confirm=()=>true; true`);
await clickSc('vdel');
ok(await waitFor(`${sc('vname')}.textContent.includes('0010') && ${sc('vpos')}.textContent==='2 / ${N - 1}'`, 3000), '보는 중 삭제 → 닫지 않고 다음 0010 (2 / 11)', [await vname(), await vpos()]);
await clickSc('vclose');

console.log('\n[7] 어제 폴더 · ZIP 날짜 폴더 · 이 날짜 삭제');
await clickSc('lback');
ok(await waitFor(`document.querySelectorAll('.sc-ov .sc-item.folder').length===2`), '「‹ 날짜 목록」 → 폴더 목록');
await ev(`document.querySelector('.sc-ov .sc-item.folder[data-day="${Y}"]').click(); true`); await sleep(300);
eq(await visible(), ['0003', '0002', '0001'], '어제 폴더 : 어제 3장만');
await ev(`document.querySelector('.sc-ov .sc-item:not(.folder)').click(); true`);
ok(await waitFor(`${sc('vpos')}.textContent==='1 / 3'`), '사진 보기도 그 날짜 3장 안에서');
await clickSc('vclose');
await clickSc('lback'); await sleep(200);
await clickSc('lzip');
let zip = null;
for (let i = 0; i < 100 && !zip; i++) { await sleep(100); zip = readdirSync(DL).find((f) => f.endsWith('.zip')); }
ok(!!zip, '전체 ZIP');
if (zip) {
  await sleep(300);
  const s = readFileSync(DL + zip).toString('latin1');
  ok(s.includes(`${Y}/KIM0001.jpg`) && s.includes(`${TODAY}/`), `ZIP 안 날짜 폴더 (${Y}/KIM0001.jpg …) — 같은 번호여도 안 겹침`);
}
await ev(`document.querySelector('.sc-ov .sc-item.folder[data-day="${Y}"]').click(); true`); await sleep(300);
await clickSc('lclear');
ok(await waitFor(`document.querySelectorAll('.sc-ov .sc-item.folder').length===1 && ${sc('ldaybar')}.hidden`), '「이 날짜 삭제」 → 어제 폴더만 지워지고 폴더 목록');
eq(await ev(`StampCam._debug.listShots().then(l=>l.length)`), N - 1, `오늘 사진 ${N - 1}장은 그대로`);
await clickSc('lclose');
await ev(`StampCam.close(); true`);

console.log('\n[8] 콘솔 오류');
eq(errors, [], '예상 밖 오류 없음');
console.log(`\n통과 ${passes} · 실패 ${fails}`);
cdp.close();
process.exit(fails ? 1 : 0);
