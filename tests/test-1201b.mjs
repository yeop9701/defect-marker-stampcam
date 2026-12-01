/* 2026-12-01 2차 — 현장 작업성
     ① 폭·길이·개수 자주 쓰는 값 단추(퀵입력 — 자판 입력·손글씨 입력 둘 다), 이번 현장에서 쓴 값이 앞
     ② 퀵입력 「◀ 앞 / 다음 ▶」를 자판 입력에서도
     ③ 결함 연속 촬영 — 촬영 화면 「다음 ▶」가 결함에도(현황은 현황끼리, 결함은 결함끼리)
     ④ 야외 모드 — 고대비 색·마킹 흰 테두리(화면만), 기억, 태블릿은 설정 메뉴 안

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> ^
            --use-fake-device-for-media-stream --use-fake-ui-for-media-stream about:blank
     node tests/test-1201b.mjs                                                       */
import { connect } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

const APP = process.env.APP_URL || ((process.env.BASE_URL || 'http://localhost:8125') + '/defect-marker-stampcam/index.html');
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, { 실제: a, 바람: b });
const D = '__markerDbg.getActiveDrawing()';
const X = '__markerDbg.t1201b';
const waitFor = async (expr, ms = 6000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(expr)) return true; await sleep(100); } return false; };

async function boot(tablet = 'on', w = 1280, h = 800) {
  await cdp.send('DOM.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','${tablet}'); localStorage.setItem('defectMarkerQuickInputMore_v1','on'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1400);
  await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(800);
  await ev(`Ink.saveSettings({on:false}); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
}
const PIC = `(()=>{const c=document.createElement('canvas');c.width=8;c.height=6;c.getContext('2d').fillRect(0,0,8,6);return c.toDataURL('image/jpeg',0.8)})()`;
// 결함 셋(a 는 사진 있음) + 현황 둘
const setup = () => ev(`(()=>{const d=${D};const mk=(id,k,x,y,o)=>Object.assign({id,uid:id+'0000000',typeKey:k,xPct:x,yPct:y,angle:180,lenMult:1},o||{});
  d.markers=[mk('a','wall',20,30,{photos:[${PIC}]}),mk('b','wall',40,30),mk('s1','stat_v',50,50),mk('c','flat',60,30),mk('s2','stat_h',70,60)];
  d.markers.forEach((m,i)=>m.seq=i+1);__markerDbg.renderTable();__markerDbg.renderCanvas();return true})()`);
const openSheet = (id) => ev(`(()=>{${X}.openQuickInputSheetFor(${D}.markers.find(m=>m.id==='${id}'));return true})()`);
const chips = (k) => ev(`[...document.querySelectorAll('#quickInputFields [data-num-for="${k}"] button')].map(b=>b.textContent+(b.classList.contains('on')?'*':'')+(b.classList.contains('recent')?'~':''))`);
const clickChip = async (k, v) => { await ev(`document.querySelector('#quickInputFields [data-num-for="${k}"] [data-num-v="${v}"]').click(); true`); await sleep(150); };
const val = (id, k) => ev(`${D}.markers.find(m=>m.id==='${id}').${k}||''`);
const visible = (sel) => ev(`(()=>{const e=document.querySelector('${sel}');return !!(e&&e.offsetWidth&&getComputedStyle(e).display!=='none')})()`);

/* ---------------- ① 값 단추 ---------------- */
console.log('\n[① 폭·길이·개수 값 단추 — 자판 입력]');
await boot();
await setup();
await openSheet('b');
eq(await chips('rptWidth'), ['0.1', '0.2', '0.3', '0.5', '1.0'], '폭 : 0.1 · 0.2 · 0.3 · 0.5 · 1.0');
eq(await chips('rptLength'), ['100', '300', '500', '1000'], '길이 : 100 · 300 · 500 · 1000');
eq(await chips('rptCount'), ['1', '2', '3', '5'], '개수 : 1 · 2 · 3 · 5');
eq(await ev(`document.querySelectorAll('#quickInputFields [data-num-for="rptTag"]').length`), 0, '  사진번호에는 단추 없음');
await clickChip('rptWidth', '0.3');
eq(await val('b', 'rptWidth'), '0.3', '0.3 을 누르면 폭 = 0.3');
eq(await ev(`document.querySelector('#quickInputFields [data-qis="rptWidth"]').value`), '0.3', '  입력칸에도 보인다');
eq(await chips('rptWidth'), ['0.1', '0.2', '0.3*', '0.5', '1.0'], '  누른 단추가 켜진다');
eq(await ev(`document.querySelector('#markerTable .marker-card[data-id="b"] [data-role="rptWidth"]')?.value ?? 'no-card'`), '0.3', '  결함 목록 카드에도 들어간다');
await clickChip('rptWidth', '0.3');
eq(await val('b', 'rptWidth'), '', '같은 단추를 다시 누르면 비운다');
await clickChip('rptCount', '2');
eq(await val('b', 'rptCount'), '2', '개수 2');
await ev(`(()=>{${D}.markers.find(m=>m.id==='a').rptWidth='0.15';${D}.markers.find(m=>m.id==='a').rptLength='750';return true})()`);
await openSheet('c');
eq((await chips('rptWidth'))[0], '0.15~', '이번 현장에서 쓴 값(0.15)이 맨 앞, 점선');
eq((await chips('rptLength'))[0], '750~', '  길이도(750)');
ok((await chips('rptWidth')).length === 6, '  기본 단추는 그대로 뒤에', await chips('rptWidth'));
await ev(`(()=>{${D}.markers.find(m=>m.id==='c').rptWidth='.3';return true})()`);
await openSheet('c');
ok((await chips('rptWidth')).includes('0.3*'), '「.3」 도 0.3 단추가 켜진다(숫자로 비교)', await chips('rptWidth'));

console.log('\n[① 값 단추 — 손글씨 입력]');
await ev(`Ink.saveSettings({on:true}); true`);
await openSheet('b');
ok(await ev(`!!document.querySelector('#quickInputFields .ink-box [data-num-for="rptWidth"]')`), '필기 상자 아래에 값 단추');
await clickChip('rptWidth', '0.2');
eq(await val('b', 'rptWidth'), '0.2', '누르면 폭 = 0.2');
ok(await ev(`(()=>{const i=document.querySelector('#quickInputFields .ink-box [data-num-for="rptWidth"]').closest('.ink-box').querySelector('input.ink-val');return !i||i.value==='0.2'})()`), '  필기 상자의 값 칸에도 0.2');
await ev(`Ink.saveSettings({on:false}); true`);

/* ---------------- ② 앞·다음 ---------------- */
console.log('\n[② 퀵입력 앞·다음 — 자판 입력에서도]');
await openSheet('b');
ok(await visible('#btnQuickInputPrev') && await visible('#btnQuickInputNext'), '「◀ 앞」「다음 ▶」가 보인다(손글씨 꺼짐)');
eq(await ev(`document.getElementById('quickInputTitle').textContent`), '#2 수직부재 — 빠른 입력', '  제목에 번호·유형');
await ev(`document.getElementById('btnQuickInputNext').click(); true`); await sleep(200);
eq(await ev(`__markerDbg.t1127.quickInputMarker().id`), 's1', '다음 ▶ → 다음 번호');
await ev(`document.getElementById('btnQuickInputPrev').click(); true`); await sleep(200);
eq(await ev(`__markerDbg.t1127.quickInputMarker().id`), 'b', '◀ 앞 → 앞 번호');
await ev(`document.querySelector('#quickInputFields [data-qis="rptLoc"]')?.focus(); true`);
await ev(`(()=>{const i=document.querySelector('#quickInputFields [data-qis="rptLoc"]');if(i){i.value='거실';i.dispatchEvent(new Event('input',{bubbles:true}));}return true})()`);
await ev(`document.getElementById('btnQuickInputNext').click(); true`); await sleep(200);
ok(['거실', ''].includes(await val('b', 'rptLoc')), '  치던 칸은 넘어가도 저장(목록이 있으면 위치는 단추라 칸이 없을 수 있음)', await val('b', 'rptLoc'));

/* ---------------- ③ 연속 촬영 ---------------- */
console.log('\n[③ 결함 연속 촬영]');
const nx = (id) => ev(`(${X}.nextShotTarget(${D}.markers.find(m=>m.id==='${id}'))||{}).id||null`);
eq(await nx('a'), 'b', '결함 a(사진 있음) 다음 = b');
eq(await nx('b'), 'c', '  b 다음 = c (현황 s1 은 건너뜀)');
eq(await nx('c'), 'b', '  c 다음 = 앞으로 돌아 사진 없는 b');
eq(await nx('s1'), 's2', '현황은 현황끼리(s1 → s2)');
eq(await ev(`(__markerDbg.t1127.nextStatusShotTarget(${D}.markers.find(m=>m.id==='b'))||{}).id||null`), null, '  예전 함수(nextStatusShotTarget)는 현황만');
await ev(`(()=>{${X}.openStampCamFor(${D}.markers.find(m=>m.id==='b'));return true})()`);
ok(await waitFor(`!!document.querySelector('.sc-ov')`), '스탬프 촬영 화면이 열린다');
const nb = await ev(`(()=>{const b=document.querySelector('.sc-ov [data-sc="nextmk"]');return b?{hidden:b.hidden,text:b.textContent}:null})()`);
ok(nb && !nb.hidden && /^다음 ▶ /.test(nb.text) && nb.text.endsWith('-3'), '결함 촬영 화면에도 「다음 ▶ 수평부재-3」(결함 번호는 현황과 따로)', nb);
const memo0 = await ev(`document.querySelector('.sc-ov .sc-memo input')?.value ?? 'no-memo'`);
await ev(`document.querySelector('.sc-ov [data-sc="nextmk"]').click(); true`); await sleep(300);
eq(await ev(`[...__markerDbg.t1130.selectedIds]`), ['c'], '「다음 ▶」 → 결함 c 로(선택도)');
ok((await ev(`document.querySelector('.sc-ov .sc-title').textContent`)).endsWith('3'), '  제목이 c(3) 로 바뀐다', await ev(`document.querySelector('.sc-ov .sc-title').textContent`));
const memo1 = await ev(`document.querySelector('.sc-ov .sc-memo input')?.value ?? 'no-memo'`);
ok(memo0 !== 'no-memo' && memo1 === memo0, '  결함은 메모를 바꾸지 않는다(현황만 위치·내용)', [memo0, memo1]);
await ev(`document.querySelector('.sc-ov [data-sc="close"]').click(); true`); await sleep(400);
ok(!(await ev(`!!document.querySelector('.sc-ov:not([hidden])') && getComputedStyle(document.querySelector('.sc-ov')).display!=='none'`)), '닫힌다');

/* ---------------- ④ 야외 모드 ---------------- */
console.log('\n[④ 야외 모드]');
await boot('off', 1500, 900);
const css = (n) => ev(`getComputedStyle(document.documentElement).getPropertyValue('${n}').trim()`);
ok(await visible('#btnSunMode'), '컴퓨터 : 머리줄에 「야외 모드」');
eq(await ev(`document.getElementById('sunModeLabel').textContent`), '끔', '  처음엔 끔');
const before = { text: await css('--text-primary'), grid: await css('--gridline') };
await ev(`document.getElementById('btnSunMode').click(); true`); await sleep(150);
eq(await ev(`[document.documentElement.dataset.sun, document.documentElement.dataset.theme, document.getElementById('sunModeLabel').textContent]`), ['on', 'light', '켬'], '누르면 켬 · 라이트 고정');
eq([await css('--text-primary'), await css('--gridline')], ['#000000', '#4d565e'], '  글자 검정 · 테두리 진하게', before);
ok((await ev(`getComputedStyle(document.getElementById('markerCanvas')).filter`)).includes('drop-shadow'), '  마킹 칸에 흰 테두리(drop-shadow)');
ok((await ev(`getComputedStyle(document.getElementById('mainCanvas')).filter`)).includes('contrast'), '  도면은 대비를 조금 올림');
// 저장물에는 영향 없음 : 내보내기 캔버스는 CSS 를 타지 않는다 — 켬/끔 둘 다 같은 픽셀
const exp = () => ev(`(()=>{const d=${D};const c=__markerDbg.buildExportCanvasFor(d);return c.toDataURL().length})()`);
const e1 = await exp();
await cdp.send('Page.navigate', { url: APP }); await sleep(1400);
eq(await ev(`document.documentElement.dataset.sun||''`), 'on', '새로고침해도 켜져 있다');
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(800);
await ev(`document.getElementById('btnThemeToggle').click(); true`); await sleep(150);
eq(await ev(`[document.documentElement.dataset.sun||'', document.documentElement.dataset.theme]`), ['', 'dark'], '야외 모드 중 「다크 모드」 → 야외 모드 끄고 다크');
await ev(`document.getElementById('btnThemeToggle').click(); true`); await sleep(100);
const e2 = await exp();
eq(e2, e1, '내보내기 그림은 야외 모드와 상관없이 같다');
console.log('\n[④ 태블릿]');
await boot('on');
ok(await ev(`document.getElementById('settingsMenu').contains(document.getElementById('btnSunMode'))`), '태블릿 : 「설정」 메뉴 안에');

console.log(`\n${passes} 통과 · ${fails} 실패`);
process.exit(fails ? 1 : 0);
