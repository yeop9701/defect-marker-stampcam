/* 2026-11-30 — ① 가지 인출선(번호 하나가 두 곳 이상) ② 이어받은 손글씨를 목록에서 바꾸면 엑셀 「손글씨」에서 빠짐
   ③ 도면 층을 바꾸면 예전 도면 층이 든 결함도 새 층으로 ④ 도면 순서 끌어 바꾸기 · 왼쪽 목록 폭 조절 ⑤ 워터마크

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     node tests/test-1130.mjs                                                       */
import { connect, drag, click } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ((process.env.BASE_URL || 'http://localhost:8125') + '/defect-marker-stampcam/index.html');
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, { 실제: a, 바람: b });
const shot = async (n) => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + n, Buffer.from(data, 'base64')); };
const D = '__markerDbg.getActiveDrawing()';
const X = '__markerDbg.t1130';

async function boot(tablet, w = 1500, h = 900) {
  await cdp.send('DOM.enable');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: !!tablet, maxTouchPoints: tablet ? 5 : 1 });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','${tablet ? 'on' : 'off'}'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1400);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: !!tablet, maxTouchPoints: tablet ? 5 : 1 });
  await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(800);
  await ev(`__markerDbg.setSketchTool(null); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`); await sleep(150);
}
// 캔버스 픽셀 → 화면 좌표
const toClient = (px, py) => ev(`(()=>{const c=document.getElementById('mainCanvas');const r=c.getBoundingClientRect();
  return { x: Math.round(r.left + ${px}*r.width/c.width), y: Math.round(r.top + ${py}*r.height/c.height) };})()`);
const pctToPx = (xp, yp) => ev(`(()=>{const c=document.getElementById('mainCanvas');return {x:${xp}/100*c.width, y:${yp}/100*c.height}})()`);
const elCenter = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);

/* ---------------- ① 가지 인출선 ---------------- */
console.log('\n[1. 가지 인출선 — 번호 하나가 두 곳 이상]');
await boot(false);
await ev(`(()=>{const d=${D};d.markers=[{id:'a',uid:'a0000000',typeKey:'wall',xPct:40,yPct:40,angle:180,lenMult:1,rptMember:'벽체'},
  {id:'r',uid:'r0000000',typeKey:'wall_area',xPct:70,yPct:70,rectXPct:60,rectYPct:60,rectWPct:5,rectHPct:5}];
  __markerDbg.renderCanvas();__markerDbg.renderTable();return true})()`); await sleep(200);
ok(await ev(`!!document.getElementById('btnBranchAdd') && getComputedStyle(document.getElementById('leaderShapeGroup')).display!=='none'`), '떠 있는 바 「인출선」 묶음에 「+ 가지」 단추가 보인다');
// 고른 것이 없으면 안내만
await ev(`${X}.selectedIds.clear(); ${X}.startBranchPlace(); true`);
ok(!(await ev(`${X}.branchPlace`)), '고른 마킹이 없으면 가지 모드로 들어가지 않는다');
// 범위 마킹에는 못 붙임
await ev(`${X}.selectedIds.clear(); ${X}.selectedIds.add('r'); ${X}.startBranchPlace(); true`);
ok(!(await ev(`${X}.branchPlace`)), '범위 마킹에는 가지를 붙이지 않는다');
// 마킹 a 를 골라 「+ 가지」 → 도면을 누른 곳이 가지 끝
await ev(`${X}.selectedIds.clear(); ${X}.selectedIds.add('a'); __markerDbg.renderCanvas(); true`);
const addBtn = await elCenter('#btnBranchAdd');
await click(cdp, addBtn.x, addBtn.y); await sleep(200);
ok(!!(await ev(`${X}.branchPlace`)), '「+ 가지」를 누르면 끝 자리를 기다린다');
ok(await ev(`document.getElementById('btnBranchAdd').classList.contains('active')`), '  단추가 눌린 표시');
ok(/가지 인출선/.test(await ev(`document.getElementById('modeHint').textContent`)), '  안내 줄에 「가지 인출선」 설명');
const nMarkers0 = await ev(`${D}.markers.length`);
const target = await pctToPx(40, 70);
const tc = await toClient(target.x, target.y);
await click(cdp, tc.x, tc.y); await sleep(300);
eq(await ev(`${D}.markers.length`), nMarkers0, '도면을 눌러도 새 마킹이 생기지 않는다(가지 끝을 놓음)');
const br = await ev(`${D}.markers.find(m=>m.id==='a').branches`);
ok(Array.isArray(br) && br.length === 1, '마킹 a 에 가지 1개', br);
const tip = await ev(`(()=>{const d=${D};const c=document.getElementById('mainCanvas');const m=d.markers.find(x=>x.id==='a');
  const r=${X}.markerRadiusFor(d,c.width,c.height);return ${X}.branchTipsFor(m,m.xPct/100*c.width,m.yPct/100*c.height,r)[0]})()`);
ok(tip && Math.hypot(tip.x - target.x, tip.y - target.y) < 4, '  가지 끝 = 누른 자리', { tip, target });
ok(!(await ev(`${X}.branchPlace`)), '  가지를 놓으면 모드가 끝난다');
// 가지 선을 눌러도 그 마킹이 잡힌다
const badge = await pctToPx(40, 40);
const mid = { x: (badge.x + tip.x) / 2, y: (badge.y + tip.y) / 2 };
eq(await ev(`(${X}.hitTestMarker(${D}, ${mid.x}, ${mid.y})||{}).id`), 'a', '가지 선 가운데를 눌러도 마킹 a 가 잡힌다');
eq(await ev(`(()=>{const h=${X}.hitTestBranchHandle(${D}, ${tip.x}, ${tip.y}, false);return h&&[h.marker.id,h.idx]})()`), ['a', 0], '가지 끝은 손잡이(끌어서 방향·길이)');
// 끝을 끌어 옮기기
const to = await pctToPx(60, 40);
await drag(cdp, [await toClient(tip.x, tip.y), await toClient(to.x, to.y)]); await sleep(300);
const tip2 = await ev(`(()=>{const d=${D};const c=document.getElementById('mainCanvas');const m=d.markers.find(x=>x.id==='a');
  const r=${X}.markerRadiusFor(d,c.width,c.height);return ${X}.branchTipsFor(m,m.xPct/100*c.width,m.yPct/100*c.height,r)[0]})()`);
ok(tip2 && Math.hypot(tip2.x - to.x, tip2.y - to.y) < 4, '가지 끝을 끌면 그 자리로 옮겨진다', { tip2, to });
eq(await ev(`${D}.markers.find(m=>m.id==='a').angle`), 180, '  본 인출선 방향은 그대로');
// 두 번째 가지
await ev(`${X}.selectedIds.clear(); ${X}.selectedIds.add('a'); true`);
await click(cdp, addBtn.x, addBtn.y); await sleep(150);
const t3 = await toClient((await pctToPx(25, 20)).x, (await pctToPx(25, 20)).y);
await click(cdp, t3.x, t3.y); await sleep(300);
eq(await ev(`${D}.markers.find(m=>m.id==='a').branches.length`), 2, '가지를 하나 더 — 2개');
await shot('1130-branch.png');
// 내보내기 그림에 가지 끝이 빨갛게 찍힌다
const exportRed = await ev(`(()=>{const d=${D};const off=${X}.buildExportCanvasFor(d,'png',false);const m=d.markers.find(x=>x.id==='a');
  const r=${X}.markerRadiusFor(d,off.width,off.height);
  const tips=${X}.branchTipsFor(m,m.xPct/100*off.width,m.yPct/100*off.height,r);
  const ctx=off.getContext('2d');
  return tips.map(t=>{ const a=Math.atan2(t.y-m.yPct/100*off.height,t.x-m.xPct/100*off.width);
    const px=ctx.getImageData(Math.round(t.x-Math.cos(a)*r*0.5),Math.round(t.y-Math.sin(a)*r*0.5),1,1).data; return px[0]>180&&px[1]<80&&px[2]<80; });})()`);
eq(exportRed, [true, true], 'PNG 저장 그림에 가지 화살표 2개');
// 빼기 · 실행취소
const rmBtn = await elCenter('#btnBranchRemove');
await click(cdp, rmBtn.x, rmBtn.y); await sleep(200);
eq(await ev(`${D}.markers.find(m=>m.id==='a').branches.length`), 1, '「− 가지」 = 마지막 가지를 뺀다');
await click(cdp, rmBtn.x, rmBtn.y); await sleep(200);
eq(await ev(`'branches' in ${D}.markers.find(m=>m.id==='a')`), false, '  다 빼면 필드도 없어진다');
ok(await ev(`document.getElementById('btnBranchRemove').disabled`), '  뺄 것이 없으면 「− 가지」 흐림');
await ev(`${X}.undo(); true`); await sleep(200);
eq(await ev(`(${D}.markers.find(m=>m.id==='a').branches||[]).length`), 1, '실행취소로 가지가 돌아온다');
// Esc 로 취소
await ev(`${X}.selectedIds.clear(); ${X}.selectedIds.add('a'); true`);
await click(cdp, addBtn.x, addBtn.y); await sleep(150);
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(150);
ok(!(await ev(`${X}.branchPlace`)), 'Esc 로 가지 놓기를 그만둔다');
// 도면 90° 회전 — 가지도 함께 돈다
const angBefore = await ev(`${D}.markers.find(m=>m.id==='a').branches[0].angle`);
await ev(`${X}.rotateDrawing(90); true`); await sleep(900);
const angAfter = await ev(`${D}.markers.find(m=>m.id==='a').branches[0].angle`);
ok(Math.abs((((angAfter - angBefore) % 360) + 360) % 360 - 90) < 0.01, '도면을 90° 돌리면 가지 각도도 90° 돈다', { angBefore, angAfter });
// 프로젝트 저장 모양에 그대로 실린다(마커 객체째)
ok(await ev(`JSON.stringify(${D}.markers.find(m=>m.id==='a')).includes('"branches"')`), '가지는 마커에 저장(프로젝트·자동저장에 실림)');

/* ---------------- ② 이어받은 손글씨 → 목록에서 다른 결함 ---------------- */
console.log('\n[2. 이어받은 손글씨를 목록 단추로 바꾸면 손글씨 시트에서 빠짐]');
await boot(true, 1280, 800);
await ev(`(()=>{const d=${D};const INK=(t,st)=>({s:[[0,0,10,10,20,0]],w:100,h:40,st:st||'pending',text:t||''});
  const mk=(id,x,o)=>Object.assign({id,uid:id+'0000000',typeKey:'wall',xPct:x,yPct:40,angle:180,lenMult:1,rptFloor:'지상1층',rptLoc:'거실',rptType:'벽체',rptMember:'콘크리트'},o||{});
  d.markers=[
    mk('a',20,{rptDefect:'균열', ink:{rptDefect:Object.assign(INK('균열','done'),{eng:'google'})}}),
    mk('b',40,{rptDefect:'', ink:{rptDefect:Object.assign(INK('', 'pending'),{carried:true})}}),
    mk('c',60,{rptDefect:'균열', ink:{rptDefect:Object.assign(INK('균열','done'),{eng:'google',carried:true})}}),
    mk('e',80,{rptDefect:'', ink:{rptDefect:Object.assign(INK('', 'pending'),{carried:true})}})];
  __markerDbg.renderCanvas();__markerDbg.renderTable();return true})()`); await sleep(200);
const sheetIds = () => ev(`(()=>{const s=${X}.buildInkSheet();if(!s)return [];return s.rows.map(r=>r.cells[1])})()`);
const imgRows = () => ev(`(()=>{const s=${X}.buildInkSheet();if(!s)return [];return Array.from(new Set(s.images.map(i=>i.row)))})()`);
eq((await imgRows()).length, 4, '처음엔 손글씨 시트에 4건 모두 그림');
// b : 이어받은 (아직 안 바뀐) 손글씨 → 결함 단추 「백태」
await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='b');__markerDbg.ink.openQuickInputSheetFor(m);return true})()`); await sleep(300);
await ev(`${X}.pickQuickTax('rptDefect','백태'); true`); await sleep(200);
const b = await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='b');return {v:m.rptDefect, ink:!!(m.ink&&m.ink.rptDefect)}})()`);
eq(b, { v: '백태', ink: false }, 'b : 단추로 고르면 값은 백태, 이어받은 손글씨는 이 칸에서 빠진다');
// c : 이어받은 (균열로 바뀐) 손글씨 → 단추로 「백태」를 더하면 균열/백태, 손글씨 빠짐
await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='c');__markerDbg.ink.openQuickInputSheetFor(m);return true})()`); await sleep(300);
await ev(`${X}.pickQuickTax('rptDefect','균열'); true`); await sleep(150);   // 균열 빼기
await ev(`${X}.pickQuickTax('rptDefect','백태'); true`); await sleep(150);
const c = await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='c');return {v:m.rptDefect, ink:!!(m.ink&&m.ink.rptDefect)}})()`);
eq(c, { v: '백태', ink: false }, 'c : 이어받은 「균열」을 빼고 백태 → 손글씨 빠짐');
// a : 이 결함에서 직접 쓴 손글씨 → 다른 결함을 고르면 원본은 남되 시트에는 안 나옴
await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='a');__markerDbg.ink.openQuickInputSheetFor(m);return true})()`); await sleep(300);
await ev(`${X}.pickQuickTax('rptDefect','균열'); true`); await sleep(150);
await ev(`${X}.pickQuickTax('rptDefect','박리'); true`); await sleep(150);
const a = await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='a');const e=m.ink&&m.ink.rptDefect;return {v:m.rptDefect, ink:!!e, eng:e&&e.eng}})()`);
eq(a, { v: '박리', ink: true, eng: 'pick' }, 'a : 직접 쓴 원본은 남기고 「목록에서 고름」으로 적는다');
await ev(`__markerDbg.ink.hideQuickInputSheet(); true`);
// e : 결함 목록 카드 칸에 쳐 넣기(▼·자판) → 이어받은 손글씨 빠짐
await ev(`(()=>{const el=document.querySelector('#markerTable .marker-card[data-id="e"] [data-role="rptDefect"]');el.value='누수';
  el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`); await sleep(200);
const e = await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='e');return {v:m.rptDefect, ink:!!(m.ink&&m.ink.rptDefect)}})()`);
eq(e, { v: '누수', ink: false }, 'e : 카드에서 다른 결함을 넣어도 이어받은 손글씨가 빠진다');
eq(await imgRows(), [], '엑셀 「손글씨」 시트 : 목록으로 바꾼 칸의 글씨 그림이 하나도 없다');
eq(await ev(`(()=>{const s=${X}.buildInkSheet();return s?s.rows.length:0})()`), 0, '  (그림이 남은 결함이 없으니 시트 자체를 만들지 않음)');
// 다음 결함이 옛 손글씨를 다시 물려받지 않는다
ok(!(await ev(`!!${X}.lastCarryInk.rptDefect`)), '단추로 고른 뒤에는 다음 결함이 옛 손글씨를 물려받지 않는다');

/* ---------------- ③ 도면 층 바꾸기 ---------------- */
console.log('\n[3. 도면 층을 바꾸면 결함 목록 층도 따라감]');
await ev(`(()=>{const d=${D};d.floor='';d.markers=[
  {id:'p',uid:'p0000000',typeKey:'wall',xPct:20,yPct:20,angle:180,lenMult:1,rptFloor:''},
  {id:'q',uid:'q0000000',typeKey:'wall',xPct:30,yPct:20,angle:180,lenMult:1,rptFloor:''},
  {id:'s',uid:'s0000000',typeKey:'wall',xPct:40,yPct:20,angle:180,lenMult:1,rptFloor:'지하1층'}];return true})()`);
await ev(`${X}.setDrawingFloor(${D}, '지상1층'); true`); await sleep(150);
const fl = () => ev(`${D}.markers.map(m=>m.rptFloor)`);
eq(await fl(), ['지상1층', '지상1층', '지하1층'], '「층 미정」→ 지상1층 : 빈 결함에 넣고 다른 층은 그대로');
await ev(`${X}.setDrawingFloor(${D}, '지상2층'); true`); await sleep(150);
eq(await fl(), ['지상2층', '지상2층', '지하1층'], '지상1층 → 지상2층 : 도면 층으로 들어간 결함이 따라 바뀐다');
eq(await ev(`document.querySelector('.drawing-tab.active .dt-floor').textContent`), '지상2층', '  도면 탭 표시도 지상2층');
await ev(`${X}.undo(); true`); await sleep(150);
eq(await fl(), ['지상1층', '지상1층', '지하1층'], '  실행취소 한 번에 원래대로');
await ev(`${X}.setDrawingFloor(${D}, '지상2층'); true`); await sleep(150);
await ev(`(()=>{const m=${D}.markers.find(x=>x.id==='q');m.rptFloor='지상3층';return true})()`);
await ev(`${X}.setDrawingFloor(${D}, '지상4층'); true`); await sleep(150);
eq(await fl(), ['지상4층', '지상3층', '지하1층'], '결함에서 따로 바꾼 층(지상3층)은 건드리지 않는다');
await ev(`${X}.setDrawingFloor(${D}, ''); true`); await sleep(150);
eq(await fl(), ['', '지상3층', '지하1층'], '「정하지 않음」 : 도면 층으로 들어간 것만 비운다');
// 새로 찍는 결함은 새 도면 층
await ev(`${X}.setDrawingFloor(${D}, '지상5층'); true`);
const rows = await ev(`Array.from(document.querySelectorAll('#markerTable .mc-group-head')).map(e=>e.textContent)`);
ok(!rows.some(t => /지상1층|지상2층|지상4층/.test(t)), '결함 목록 층 머리줄에 옛 층이 남지 않는다', rows);

/* ---------------- ④ 도면 순서 · 왼쪽 폭 ---------------- */
console.log('\n[4. 도면 순서 끌어 바꾸기 · 왼쪽 목록 폭 조절]');
await boot(false);
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(700);
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(700);
await ev(`(()=>{const ds=${X}.drawings;ds[0].name='A';ds[1].name='B';ds[2].name='C';
  ds[0].markers=[{id:'x1',uid:'x1000000',typeKey:'wall',xPct:20,yPct:20,angle:180,lenMult:1}];__markerDbg.renderDrawingTabs ? __markerDbg.renderDrawingTabs() : null;return true})()`);
await ev(`document.querySelectorAll('.app-toast').forEach(e=>e.remove()); true`);
// 이름을 바꿨으니 탭을 다시 그린다(도면 전환으로)
await ev(`__markerDbg.t1127.setActiveDrawing(${X}.drawings[1].id); true`); await sleep(300);
const names = () => ev(`${X}.drawings.map(d=>d.name)`);
eq(await names(), ['A', 'B', 'C'], '처음 순서 A·B·C');
ok(await ev(`document.querySelectorAll('#drawingTabs .drawing-tab .dt-grip').length === 3`), '탭마다 ⋮⋮ 손잡이');
const gA = await elCenter('#drawingTabs .drawing-tab:nth-child(1) .dt-grip');
const tC = await ev(`(()=>{const r=document.querySelector('#drawingTabs .drawing-tab:nth-child(3)').getBoundingClientRect();return {x:Math.round(r.left+20),y:Math.round(r.bottom-3)}})()`);
await drag(cdp, [gA, tC]); await sleep(300);
eq(await names(), ['B', 'C', 'A'], 'A 의 손잡이를 C 아래로 끌면 B·C·A');
eq(await ev(`Array.from(document.querySelectorAll('#drawingTabs .drawing-tab .name')).map(e=>e.textContent)`), ['B', 'C', 'A'], '  탭 표시도 같은 순서');
eq(await ev(`${D}.name`), 'B', '  끄는 동안 보던 도면이 바뀌지 않는다');
eq(await ev(`${X}.drawings[2].markers.length`), 1, '  A 의 결함은 A 에 그대로');
const gA2 = await elCenter('#drawingTabs .drawing-tab:nth-child(3) .dt-grip');
const t1 = await ev(`(()=>{const r=document.querySelector('#drawingTabs .drawing-tab:nth-child(1)').getBoundingClientRect();return {x:Math.round(r.left+20),y:Math.round(r.top+3)}})()`);
await drag(cdp, [gA2, t1]); await sleep(300);
eq(await names(), ['A', 'B', 'C'], 'A 를 맨 위로 다시 끌면 A·B·C');
// 왼쪽 폭
const lw = () => ev(`Math.round(document.querySelector('.sidebar.left').getBoundingClientRect().width)`);
const w0 = await lw();
eq(w0, 210, '왼쪽 도면 목록 기본 폭 210px');
const hd = await elCenter('#leftSidebarResizer');
ok(!!hd, '왼쪽 목록 오른쪽 가장자리에 폭 조절 손잡이');
await drag(cdp, [hd, { x: hd.x + 120, y: hd.y }]); await sleep(300);
eq(await lw(), 330, '손잡이를 오른쪽으로 120px 끌면 330px');
eq(await ev(`localStorage.getItem('defectMarkerLeftSidebarWidth_v1')`), '330', '  폭을 기억한다');
await drag(cdp, [await elCenter('#leftSidebarResizer'), { x: 20, y: hd.y }]); await sleep(300);
eq(await lw(), 170, '아주 좁히면 170px 에서 멈춘다');
await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
eq(await lw(), 170, '다시 열어도 그 폭');
const hd2 = await elCenter('#leftSidebarResizer');
await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hd2.x, y: hd2.y, button: 'left', buttons: 1, clickCount: 1 });
await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hd2.x, y: hd2.y, button: 'left', buttons: 0, clickCount: 1 });
await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hd2.x, y: hd2.y, button: 'left', buttons: 1, clickCount: 2 });
await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hd2.x, y: hd2.y, button: 'left', buttons: 0, clickCount: 2 });
await sleep(300);
eq(await lw(), 210, '손잡이를 두 번 누르면 기본 폭');
// 태블릿 서랍은 폭 조절의 영향을 받지 않는다
await ev(`localStorage.setItem('defectMarkerLeftSidebarWidth_v1','400'); localStorage.setItem('defectMarkerTabletMode_v1','on'); true`);
await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
eq(await ev(`Math.round(document.querySelector('.sidebar.left').getBoundingClientRect().width)`), 300, '태블릿 서랍은 저장된 폭과 상관없이 300px');
ok(await ev(`getComputedStyle(document.getElementById('leftSidebarResizer')).display === 'none'`), '  태블릿에서는 손잡이 숨김');

/* ---------------- ⑤ 워터마크 ---------------- */
console.log('\n[5. 워터마크]');
await boot(false);
await ev(`(()=>{const d=${D};d.markers=[{id:'a',uid:'a0000000',typeKey:'wall',xPct:40,yPct:40,angle:180,lenMult:1}];return true})()`);
ok(await ev(`!!document.getElementById('watermarkToggle') && !document.getElementById('watermarkToggle').checked`), '내보내기 › 저장 모양에 「워터마크」(기본 끔)');
ok(await ev(`document.getElementById('watermarkPanel').style.display === 'none'`), '  끄면 글자·모양 칸 숨김');
const sig = `(()=>{const off=${X}.buildExportCanvasFor(${D},'png',false);const c=off.getContext('2d');const W=off.width,H=off.height;
  let n=0,cr=0;const im=c.getImageData(0,0,W,H).data;for(let i=0;i<im.length;i+=4){ if(im[i]<250||im[i+1]<250||im[i+2]<250) n++; }
  const q=c.getImageData(Math.round(W*0.75),Math.round(H*0.9),Math.round(W*0.25),Math.round(H*0.1)).data;for(let i=0;i<q.length;i+=4){ if(q[i]<250) cr++; }
  return {n,cr,W,H}})()`;
const off0 = await ev(sig);
await ev(`(()=>{const t=document.getElementById('watermarkToggle');t.checked=true;t.dispatchEvent(new Event('change'));return true})()`); await sleep(150);
eq(await ev(`document.getElementById('watermarkText').value`), '검토용', '켜면 글자 기본값 「검토용」');
ok(await ev(`document.getElementById('watermarkPanel').style.display === ''`), '  글자·모양·진하기 칸이 나온다');
const on1 = await ev(sig);
ok(on1.n > off0.n + 5000, '켜면 PNG 에 워터마크가 찍힌다(비스듬히 반복)', { off: off0.n, on: on1.n });
await ev(`(()=>{const m=document.getElementById('watermarkMode');m.value='corner';m.dispatchEvent(new Event('change'));return true})()`);
const on2 = await ev(sig);
ok(on2.cr > off0.cr && on2.n < on1.n, '「오른쪽 아래 작게」 = 오른쪽 아래에만', { off: off0.cr, corner: on2.cr });
await ev(`(()=>{const m=document.getElementById('watermarkMode');m.value='center';m.dispatchEvent(new Event('change'));return true})()`);
const on3 = await ev(sig);
ok(on3.n > off0.n + 5000, '「가운데 크게」', on3.n);
await ev(`(()=>{const t=document.getElementById('watermarkText');t.value='대외비 ABC';t.dispatchEvent(new Event('input'));
  const o=document.getElementById('watermarkOpacity');o.value='30';o.dispatchEvent(new Event('input'));return true})()`);
eq(await ev(`document.getElementById('watermarkOpacityVal').textContent`), '30%', '진하기 표시 30%');
eq(await ev(`JSON.parse(localStorage.getItem('defectMarkerWatermark_v1'))`), { on: true, text: '대외비 ABC', mode: 'center', opacity: 30 }, '설정을 기억한다');
await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
eq(await ev(`[document.getElementById('watermarkToggle').checked, document.getElementById('watermarkText').value, document.getElementById('watermarkMode').value]`), [true, '대외비 ABC', 'center'], '다시 열어도 그대로');
// 도면틀 + PDF 경로도 같은 그림에서
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(800);
const tb = await ev(`(()=>{const off=${X}.buildExportCanvasFor(${D},'pdf',true);return off.width>0})()`);
ok(tb, '도면틀 켠 PDF 그림도 만들어진다');
// 작업 화면에는 안 찍힌다
const screenDark = await ev(`(()=>{const c=document.getElementById('mainCanvas');const im=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<im.length;i+=4){if(im[i]<250)n++;}return n})()`);
ok(screenDark < 2000, '작업 화면 도면에는 워터마크가 없다', screenDark);
const onNow = await ev(sig);
await ev(`(()=>{const t=document.getElementById('watermarkToggle');t.checked=false;t.dispatchEvent(new Event('change'));return true})()`);
const off2 = await ev(sig);
ok(onNow.n > off2.n + 5000 && off2.n < 50, '끄면 다시 빠진다(빈 도면 = 거의 흰색)', { on: onNow.n, off: off2.n });

console.log(`\n${passes} 통과 · ${fails} 실패`);
process.exit(fails ? 1 : 0);
