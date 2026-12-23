/* 2026-12-15 층 구역 — 한 장에 여러 층 평면이 있을 때 층마다 번호 1부터
     ① 구역 없으면 예전과 같은 번호(1,2,3…)
     ② 구역 둘(1층·2층) → 층마다 1부터, 층 칸 자동, 목록이 층 순서로 묶임, 구역 밖은 뒤
     ③ 실제 마우스 : 「층 구역 나누기」 → 끌어 구역 → 층 고르기 → 안에 마킹 찍기 → 그 층 · 1번
     ④ 구역 옮기기·모서리 크기 → 번호 다시, 실행취소 · 다시하기
     ⑤ 회전 · 자르기 · 합치기(층 다른 두 도면 → 구역 자동) · 저장/열기 왕복
     ⑥ 번호 칸 직접 입력은 같은 층 안에서만
     ⑦ 이름 바꾸기 / 지우기 / Esc

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     node tests/test-1215.mjs                                                       */
import { connect } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:8125';
const APP = process.env.APP_URL || (BASE + '/defect-marker-stampcam/index.html');
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const D = '__markerDbg.getActiveDrawing()';
const Z = '__markerDbg.t1215';
await cdp.send('Runtime.enable');

async function boot(w = 1400, h = 900, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','off'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
  await ev(`Ink.saveSettings({on:false}); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
}
const clientOf = (pct) => ev(`(()=>{const c=document.getElementById('mainCanvas');const r=c.getBoundingClientRect();return [r.left+${pct.x}/100*r.width, r.top+${pct.y}/100*r.height]})()`);
async function drag(a, b, steps = 8) {
  const A = await clientOf(a), B = await clientOf(b);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: A[0], y: A[1] });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: A[0], y: A[1], button: 'left', clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: A[0] + (B[0] - A[0]) * i / steps, y: A[1] + (B[1] - A[1]) * i / steps, button: 'left', buttons: 1 });
    await sleep(15);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: B[0], y: B[1], button: 'left', clickCount: 1 });
  await sleep(150);
}
const clickPct = (x, y) => drag({ x, y }, { x, y }, 1);
async function key(k, code, mods = 0, vk) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await sleep(150);
}
async function shot(name) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
}
// 층 고르기 창(.cell-menu-step) : 짐작 단추(data-step-v)가 있으면 그것, 없으면 「1-9층」 → 「N층」
async function pickFloor(n) {
  const want = '지상' + n + '층';
  const direct = await ev(`(()=>{const m=document.querySelector('.cell-menu-step'); if(!m) return 'no menu'; const b=[...m.querySelectorAll('[data-step-v]')].find(x=>x.dataset.stepV==='${want}'); if(b){b.click(); return 'lead';} return null})()`);
  if (direct) return direct;
  await ev(`(()=>{const m=document.querySelector('.cell-menu-step'); const b=[...m.querySelectorAll('button')].find(x=>/^1-9층$/.test(x.textContent.trim())); b && b.click(); return true})()`);
  await sleep(150);
  return ev(`(()=>{const m=document.querySelector('.cell-menu-step'); if(!m) return 'menu gone'; const b=m.querySelector('[data-floor-n="${n}"]'); if(b){b.click(); return 'step';} return [...m.querySelectorAll('button')].map(x=>x.textContent.trim()).join('|')})()`);
}
const shown = (id) => ev(`(()=>{const e=document.getElementById('${id}');return !!e && getComputedStyle(e).display!=='none'})()`);
// 마킹 요약 : 배열 순서대로 [id, 번호, 층]
const summary = () => ev(`(()=>{const d=${D};__markerDbg.renderTable();return d.markers.map(m=>[m.id,m.seq,m.rptFloor||''])})()`);
const seqOf = async () => Object.fromEntries((await summary()).map(r => [r[0], r[1]]));
const floorOf = async () => Object.fromEntries((await summary()).map(r => [r[0], r[2]]));
// 점 마킹(dot)은 번호 자리(xPct)에서 오른쪽으로 인출선 — 구역 판단은 화살표 끝. 각도 0, 길이 짧게 해서 같은 구역 안에 두도록
const SETUP = `(()=>{const d=${D};
  const mk=(id,x,y,o)=>Object.assign({id,uid:id+'0000000',typeKey:'wall',xPct:x,yPct:y,angle:0,lenMult:0.3},o||{});
  d.markers=[mk('a',10,30),mk('b',60,30),mk('c',20,60),mk('d',70,60),mk('e',30,40),mk('f',95,95)];
  d.markers.forEach((m,i)=>m.seq=i+1); d.zones=[]; d.floor='';
  __markerDbg.renderCanvas(); __markerDbg.renderTable(); return true})()`;

/* ================================================================== */
console.log('\n[⓪ 켜기]');
await boot();
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(700);
await ev(`__markerDbg.zoomToFit(); true`); await sleep(200);
ok(await ev(`typeof ${Z}.startZoneEdit==='function'`), '층 구역 기능 있음');
ok(await ev(`document.body.innerHTML.includes('sc38')`), '버전 sc38');
ok(fs.readFileSync(path.join(HERE, '..', 'service-worker.js'), 'utf8').includes("CACHE_VERSION = 'sc38'"), '서비스워커 sc38');
ok(await ev(`!!document.getElementById('btnZoneMenu')`), '메뉴에 「층 구역 나누기」');

console.log('\n[① 구역 없으면 예전 번호]');
await ev(SETUP);
let s = await seqOf();
ok(JSON.stringify(s) === JSON.stringify({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 }), '1~6 그대로', s);

console.log('\n[② 구역 둘 → 층마다 1부터]');
// 왼쪽 반 = 1층, 오른쪽 반 = 2층, f(95,95)는 2층 구역(0~90)의 밖
await ev(`(()=>{const d=${D}; d.zones=${Z}.sanitizeZones([{id:'z1',floor:'지상1층',x:0,y:0,w:50,h:90},{id:'z2',floor:'지상2층',x:50,y:0,w:40,h:90}]); return true})()`);
let sm = await summary();
ok(JSON.stringify(sm.map(r => r[0])) === JSON.stringify(['a', 'c', 'e', 'b', 'd', 'f']), '목록 순서 : 1층(a,c,e) → 2층(b,d) → 구역 밖(f)', sm.map(r => r[0]));
s = await seqOf();
ok(s.a === 1 && s.c === 2 && s.e === 3, '1층 1·2·3', s);
ok(s.b === 1 && s.d === 2, '2층 1·2', s);
ok(s.f === 1, '구역 밖도 따로 1', s);
let fl = await floorOf();
ok(fl.a === '지상1층' && fl.c === '지상1층' && fl.b === '지상2층' && fl.d === '지상2층', '층 칸 자동', fl);
ok(fl.f === '', '구역 밖은 층 칸 그대로(빈칸)', fl);
// 따로 적은 층은 건드리지 않음
await ev(`(()=>{const d=${D}; d.markers.find(m=>m.id==='c').rptFloor='계단실'; return true})()`);
fl = await floorOf();
ok(fl.c === '계단실', '따로 적은 층(계단실)은 그대로', fl);
await ev(`(()=>{const d=${D}; d.markers.find(m=>m.id==='c').rptFloor='지상2층'; return true})()`);
fl = await floorOf();
ok(fl.c === '지상1층', '다른 구역 층 이름이면 자기 구역 층으로', fl);
// 화살표 끝 기준 : 번호는 1층(48)인데 끝이 2층으로 넘어가면 2층
await ev(`(()=>{const d=${D}; const m=d.markers.find(m=>m.id==='e'); m.xPct=48; m.lenMult=3; return true})()`);
const tip = await ev(`(()=>{const d=${D};return __markerDbg.t1215.zoneOfMarker(d,d.markers.find(m=>m.id==='e')).id})()`);
ok(tip === 'z2', '화살표 끝이 2층 구역이면 2층', tip);
s = await seqOf();
ok(s.a === 1 && s.c === 2 && s.e === 1 && s.b === 2 && s.d === 3, '옮긴 e는 2층으로(목록 순서대로 2층 1번, 1층은 1·2)', s);
await ev(`(()=>{const d=${D}; const m=d.markers.find(m=>m.id==='e'); m.xPct=30; m.lenMult=0.3; return true})()`);
// 엑셀(내보내기 자료)도 같은 순서·번호
const exp = await ev(`(()=>{const x=__markerDbg.buildDefectExportData ? __markerDbg.buildDefectExportData() : null; return x ? JSON.stringify(x).slice(0,4000) : null})()`);
ok(exp !== null, '내보내기 자료 만들어짐');

console.log('\n[⑥ 번호 칸 직접 입력은 같은 층 안에서]');
const posChanged = await ev(`(()=>{const card=[...document.querySelectorAll('[data-role="pos"]')].find(i=>{const c=i.closest('[data-id]');return c && c.dataset.id==='e'}); if(!card) return 'no card'; card.value='1'; card.dispatchEvent(new Event('change',{bubbles:true})); return true})()`);
ok(posChanged === true, 'e 카드 번호 칸 찾음', posChanged);
s = await seqOf();
ok(s.e === 1 && s.a === 2 && s.c === 3 && s.b === 1 && s.d === 2, 'e→1번 : 1층 안에서만 밀림(2층 번호 그대로)', s);
await ev(`__markerDbg.undo(); true`); await sleep(100);
s = await seqOf();
ok(s.a === 1 && s.c === 2 && s.e === 3, '실행취소로 돌아옴', s);

console.log('\n[③ 실제 마우스로 구역 그리기]');
await ev(SETUP);
await ev(`document.getElementById('btnZoneMenu').click(); true`); await sleep(200);
ok(await shown('zoneEditBar'), '구역 고치기 줄 보임');
ok(!!(await ev(`!!${Z}.zoneEdit`)), '구역 고치기 상태');
await drag({ x: 2, y: 5 }, { x: 48, y: 85 });
let zs = await ev(`JSON.parse(JSON.stringify(${D}.zones))`);
ok(zs.length === 1 && Math.abs(zs[0].x - 2) < 0.6 && Math.abs(zs[0].w - 46) < 0.8, '끌어서 구역 하나', zs);
ok(await ev(`!!document.querySelector('.cell-menu-step')`), '구역 그리면 층 고르기 창이 바로 뜸');
await shot('1215-zone-floor-popup');
const picked = await pickFloor(1);
ok(picked === 'step', '1-9층 → 1층', picked);
await sleep(200);
zs = await ev(`JSON.parse(JSON.stringify(${D}.zones))`);
ok(zs[0].floor === '지상1층', '구역 층 = 지상1층', zs.map(z => z.floor));
await drag({ x: 52, y: 5 }, { x: 90, y: 85 });
await sleep(150);
const guessBtn = await pickFloor(2);
ok(guessBtn === 'lead', '두 번째 구역은 「지상2층」 짐작 단추로 바로', guessBtn);
await sleep(200);
zs = await ev(`JSON.parse(JSON.stringify(${D}.zones))`);
ok(zs.length === 2 && zs[1].floor === '지상2층', '구역 둘 : 지상1층 · 지상2층', zs.map(z => z.floor));
await shot('1215-zones-edit');
// 탭 단추
const tabLabel = await ev(`(()=>{const t=document.querySelector('.drawing-tab.active .dt-floor');return t?t.textContent:null})()`);
ok(tabLabel === '지상1층·지상2층', '도면 탭 단추 = 지상1층·지상2층', tabLabel);
s = await seqOf();
ok(s.a === 1 && s.c === 2 && s.e === 3 && s.b === 1 && s.d === 2, '그린 구역대로 층마다 번호', s);
// Esc 로 끝내고, 마킹 모드로 2층 안에 하나 더 찍기
await key('Escape', 'Escape', 0, 27);
ok(!(await shown('zoneEditBar')), 'Esc 로 구역 고치기 끝');
await key('Escape', 'Escape', 0, 27);   // 빈 도면은 그리기 모드로 시작 — 한 번 더 Esc 로 마킹 모드
await ev(`document.querySelectorAll('.app-toast').forEach(e=>e.remove()); true`);
const before = await ev(`${D}.markers.length`);
await clickPct(75, 45);
await sleep(300);
await ev(`(()=>{const b=document.querySelector('#quickInputBackdrop, .quick-sheet'); if(b && b.style) b.style.display='none'; return true})()`);
const after = await ev(`${D}.markers.length`);
ok(after === before + 1, '마킹 하나 찍힘', [before, after]);
const nm = await ev(`(()=>{const d=${D};__markerDbg.renderTable();const m=d.markers.reduce((a,b)=> (a && a.uid>b.uid)?a:b,null); const last=d.markers.find(x=>!['a','b','c','d','e','f'].includes(x.id)); return last?{seq:last.seq,floor:last.rptFloor,idx:d.markers.indexOf(last)}:null})()`);
ok(nm && nm.floor === '지상2층', '새 마킹 층 = 지상2층(구역에서)', nm);
ok(nm && nm.seq === 3, '새 마킹 번호 = 2층 3번', nm);
await shot('1215-marked');

console.log('\n[④ 구역 옮기기 · 크기 · 실행취소]');
await ev(`${Z}.startZoneEdit(); true`); await sleep(100);
// 2층 구역(52~90)을 눌러 고르고, 왼쪽 모서리를 끌어 c(20,60)까지 덮게 넓힌다 → 작은 쪽 우선이라 1층 구역보다 2층 구역이 크면 1층 유지
await clickPct(70, 20);
ok(await ev(`${Z}.zoneEdit.sel === ${D}.zones[1].id`), '구역 눌러 고르기');
ok(await shown('btnZoneDel') && await shown('btnZoneFloor'), '고르면 [층 바꾸기][구역 지우기]');
// 옮기기 : 2층 구역을 왼쪽 아래로 조금 — 점 d(70,60)가 여전히 안
const z2a = await ev(`JSON.parse(JSON.stringify(${D}.zones[1]))`);
await drag({ x: 70, y: 20 }, { x: 72, y: 25 });
const z2b = await ev(`JSON.parse(JSON.stringify(${D}.zones[1]))`);
ok(Math.abs((z2b.x - z2a.x) - 2) < 0.6 && Math.abs((z2b.y - z2a.y) - 5) < 0.6, '구역 끌어 옮김', [z2a, z2b]);
await ev(`__markerDbg.undo(); true`); await sleep(100);
const z2c = await ev(`JSON.parse(JSON.stringify(${D}.zones[1]))`);
ok(Math.abs(z2c.x - z2a.x) < 0.01 && Math.abs(z2c.y - z2a.y) < 0.01, '실행취소로 구역 제자리', z2c);
await ev(`__markerDbg.redo(); true`); await sleep(100);
const z2d = await ev(`JSON.parse(JSON.stringify(${D}.zones[1]))`);
ok(Math.abs(z2d.x - z2b.x) < 0.01, '다시하기', z2d);
// 모서리 크기 : 고른 구역 오른쪽 아래 모서리를 끌어 f(95,95)를 감싸게
await clickPct(z2d.x + 5, z2d.y + 5);
const corner = { x: z2d.x + z2d.w, y: z2d.y + z2d.h };
await drag(corner, { x: 99, y: 99 });
const z2e = await ev(`JSON.parse(JSON.stringify(${D}.zones[1]))`);
ok(z2e.x + z2e.w > 98.5 && z2e.y + z2e.h > 98.5, '모서리 끌어 크기', z2e);
s = await seqOf();
fl = await floorOf();
ok(fl.f === '지상2층', '넓힌 구역에 들어온 f → 지상2층', fl);
ok(s.f === 4, 'f 번호 = 2층 4번', s);
// 이름 바꾸기 : 2층 → 3층, 그 구역 마킹 층도 따라감
await ev(`document.getElementById('btnZoneFloor').click(); true`); await sleep(200);
const p3 = await pickFloor(3);
await sleep(200);
fl = await floorOf();
ok(fl.b === '지상3층' && fl.d === '지상3층' && fl.f === '지상3층', '구역 이름 바꾸면 그 구역 마킹 층도', [p3, fl]);
// 지우기 : Delete 키
const nZ = await ev(`${D}.zones.length`);
await key('Delete', 'Delete', 0, 46);
ok(await ev(`${D}.zones.length`) === nZ - 1, 'Delete 키로 구역 지우기');
s = await seqOf();
ok(s.a === 1 && s.c === 2 && s.e === 3, '1층 번호 그대로', s);
ok(s.b === 1 && s.d === 2 && s.f === 4 && Object.values(s).filter(v=>v===3).length === 2, '지운 구역 마킹(b,d,새 것,f)은 「구역 밖」 묶음으로 1~4', s);
await ev(`__markerDbg.undo(); true`); await sleep(100);
ok(await ev(`${D}.zones.length`) === nZ, '실행취소로 구역 돌아옴');
await key('Escape', 'Escape', 0, 27);
// 구역 하나도 없으면 예전 번호
await ev(`(()=>{const d=${D}; d.zones=[]; return true})()`);
s = await seqOf();
ok(Object.values(s).sort((a, b) => a - b).join(',') === '1,2,3,4,5,6,7', '구역을 다 없애면 도면 전체 1~7', s);

console.log('\n[⑤ 회전 · 자르기 · 저장 왕복]');
await ev(SETUP);
await ev(`(()=>{const d=${D}; d.zones=${Z}.sanitizeZones([{id:'z1',floor:'지상1층',x:0,y:0,w:50,h:90},{id:'z2',floor:'지상2층',x:50,y:0,w:40,h:90}]); return true})()`);
const s0 = await seqOf();
await ev(`__markerDbg.renderCanvas(); true`);
await ev(`${Z}.rotateDrawing(90); true`); await sleep(600);
zs = await ev(`JSON.parse(JSON.stringify(${D}.zones))`);
// 90° : (x,y) → (1-y, x) — 1층 구역 (0~50, 0~90) → x 10~100, y 0~50
ok(Math.abs(zs[0].x - 10) < 0.01 && Math.abs(zs[0].y - 0) < 0.01 && Math.abs(zs[0].w - 90) < 0.01 && Math.abs(zs[0].h - 50) < 0.01, '회전하면 구역도 돈다', zs[0]);
s = await seqOf();
ok(JSON.stringify(s) === JSON.stringify(s0), '회전해도 번호 그대로', [s0, s]);
await ev(`__markerDbg.undo(); true`); await sleep(600);
zs = await ev(`JSON.parse(JSON.stringify(${D}.zones))`);
ok(Math.abs(zs[0].x) < 0.01 && Math.abs(zs[0].w - 50) < 0.01, '회전 실행취소로 구역 제자리', zs[0]);
// 자르기 : 왼쪽 60% 만 — 2층 구역은 50~60 만 남음
const crop = await ev(`(async()=>{const d=${D}; await ${Z}.cropDrawingTo(d,{nx:0,ny:0,nw:Math.round(d.naturalW*0.6),nh:d.naturalH}); return JSON.parse(JSON.stringify(d.zones))})()`);
ok(crop.length === 2 && Math.abs(crop[1].x - 83.33) < 0.2 && Math.abs(crop[1].w - 16.67) < 0.2, '자르면 구역도 잘림', crop);
await ev(`(async()=>{const d=${D}; await ${Z}.cropDrawingTo(d,{nx:0,ny:0,nw:Math.round(d.naturalW*0.5),nh:d.naturalH}); return true})()`);
crop.length;
const crop2 = await ev(`JSON.parse(JSON.stringify(${D}.zones))`);
ok(crop2.length === 1 && crop2[0].floor === '지상1층', '밖으로 나간 구역은 버림', crop2);
// 저장 왕복
await ev(SETUP);
await ev(`(()=>{const d=${D}; d.zones=${Z}.sanitizeZones([{id:'z1',floor:'지상1층',x:0,y:0,w:50,h:90},{id:'z2',floor:'지상2층',x:50,y:0,w:40,h:90}]); return true})()`);
const s1 = await seqOf();
const snapHas = await ev(`(()=>{const p=${Z}.buildProjectSnapshot(); const m=${Z}.buildProjectMetaSnapshot(); return [p.drawings.at(-1).zones.length, m.drawings.at(-1).zones.length]})()`);
ok(snapHas[0] === 2 && snapHas[1] === 2, '프로젝트 파일·자동저장에 구역', snapHas);
await ev(`(()=>{window.__proj=JSON.stringify(${Z}.buildProjectSnapshot()); return true})()`);
await ev(`(()=>{window.confirm=()=>true; __markerDbg.applyProjectData(JSON.parse(window.__proj),{silent:true}); return true})()`);
await sleep(1500);
const rt = await ev(`(()=>{const d=${D}; return {n:d.zones.length, f:d.zones.map(z=>z.floor)}})()`);
ok(rt.n === 2 && rt.f.join() === '지상1층,지상2층', '불러오면 구역 그대로', rt);
s = await seqOf();
ok(JSON.stringify(s) === JSON.stringify(s1), '불러온 뒤 번호 그대로', [s1, s]);
// 엉터리 값은 걸러짐
const bad = await ev(`JSON.stringify(${Z}.sanitizeZones([{x:'a'},{x:10,y:10,w:0.1,h:5},{x:-20,y:-20,w:40,h:40,floor:'<b>1층</b>'.repeat(10)}, null, 5]))`);
ok(bad.includes('"x":0') && JSON.parse(bad).length === 1 && JSON.parse(bad)[0].floor.length <= 40, '엉터리 구역 값 거름', bad);

console.log('\n[⑤-2 합치기 : 층 다른 두 도면 → 구역 자동]');
await boot();
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(600);
await ev(`(()=>{const d=${D}; d.floor='지상1층'; d.name='1층 평면도'; d.markers=[{id:'p',uid:'p0000000',typeKey:'wall',xPct:30,yPct:30,angle:0,lenMult:0.3,rptFloor:'지상1층'},{id:'q',uid:'q0000000',typeKey:'wall',xPct:60,yPct:60,angle:0,lenMult:0.3,rptFloor:'지상1층'}]; return true})()`);
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(600);
await ev(`(()=>{const d=${D}; d.floor='지상2층'; d.name='2층 평면도'; d.markers=[{id:'r',uid:'r0000000',typeKey:'wall',xPct:40,yPct:40,angle:0,lenMult:0.3,rptFloor:'지상2층'}]; return true})()`);
const mres = await ev(`(async()=>{
  const tabs=[...document.querySelectorAll('.drawing-tab')].map(t=>t.dataset.id);
  const get=id=>{__markerDbg.setActiveDrawing(id); return __markerDbg.getActiveDrawing();};
  const d1=get(tabs[0]), d2=get(tabs[1]);
  const items=[{snap:${Z}.snapshotDrawing(d1),x:0,y:0,k:1},{snap:${Z}.snapshotDrawing(d2),x:d1.naturalW,y:0,k:1}];
  const res=await ${Z}.composeDrawingImage(items);
  const nd=${Z}.addComposedDrawing(res,'1층 + 2층',items[0].snap); __markerDbg.setActiveDrawing(nd.id); __markerDbg.renderTable();
  return {zones:nd.zones.map(z=>[z.floor,Math.round(z.x),Math.round(z.w)]), seq:nd.markers.map(m=>[m.rptFloor,m.seq])}})()`);
ok(mres.zones.length === 2 && mres.zones[0][0] === '지상1층' && mres.zones[1][0] === '지상2층', '합친 도면에 층 구역 둘 자동', mres);
ok(JSON.stringify(mres.seq) === JSON.stringify([['지상1층', 1], ['지상1층', 2], ['지상2층', 1]]), '합친 뒤 번호 : 1층 1·2, 2층 1', mres.seq);
await shot('1215-merged');
const tl = await ev(`(()=>{const t=document.querySelector('.drawing-tab.active .dt-floor');return t?t.textContent:null})()`);
ok(tl === '지상1층·지상2층', '합친 도면 탭 = 지상1층·지상2층', tl);
// 같은 층 둘을 합치면 구역 안 만듦
const same = await ev(`(async()=>{
  const tabs=[...document.querySelectorAll('.drawing-tab')].map(t=>t.dataset.id);
  __markerDbg.setActiveDrawing(tabs[1]); const d2=__markerDbg.getActiveDrawing(); d2.floor='지상1층';
  __markerDbg.setActiveDrawing(tabs[0]); const d1=__markerDbg.getActiveDrawing();
  const res=await ${Z}.composeDrawingImage([{snap:${Z}.snapshotDrawing(d1),x:0,y:0,k:1},{snap:${Z}.snapshotDrawing(d2),x:d1.naturalW,y:0,k:1}]);
  return res.zones.length})()`);
ok(same === 0, '같은 층끼리 합치면 구역 없음', same);

console.log('\n[⑦ 휴대폰 폭 · 저장 그림엔 안 나옴]');
await boot(390, 800, true);
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(600);
await ev(SETUP);
await ev(`(()=>{const d=${D}; d.zones=${Z}.sanitizeZones([{id:'z1',floor:'지상1층',x:0,y:0,w:50,h:90},{id:'z2',floor:'지상2층',x:50,y:0,w:40,h:90}]); return true})()`);
await ev(`${Z}.startZoneEdit(); true`); await sleep(200);
const bar = await ev(`(()=>{const b=document.getElementById('zoneEditBar').getBoundingClientRect();return [Math.round(b.left),Math.round(b.right),innerWidth]})()`);
ok(bar[0] >= 0 && bar[1] <= bar[2], '휴대폰 폭에서 구역 줄이 화면 안', bar);
await shot('1215-mobile');
await ev(`${Z}.cancelZoneEdit(); true`);

console.log(`\n결과 : ${passes} 통과, ${fails} 실패`);
process.exit(fails ? 1 : 0);
