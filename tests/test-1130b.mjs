/* 2026-11-30 2차 — ① 도면 합치기(새 도면 한 장으로) ② 도면 복사 → 붙여넣기(위에 놓기·오른쪽·아래·새 도면) ③ 범례 글자 고치기(도면마다)

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     node tests/test-1130b.mjs                                                       */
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
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, m, { 실제: a, 바람: b });
const shot = async (n) => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + n, Buffer.from(data, 'base64')); };
const D = '__markerDbg.getActiveDrawing()';
const X = '__markerDbg.t1130b';
const DS = '__markerDbg.t1130.drawings';

async function boot(w = 1500, h = 900) {
  await cdp.send('DOM.enable');
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false, maxTouchPoints: 1 });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','off'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1400);
}
// 색이 칠해진 작은 도면 하나를 만든다 (가로 W, 세로 H, 바탕색)
const addColored = (W, H, color, name) => ev(`new Promise(res=>{const c=document.createElement('canvas');c.width=${W};c.height=${H};const x=c.getContext('2d');
  x.fillStyle='${color}';x.fillRect(0,0,${W},${H});x.fillStyle='#000';x.fillRect(0,0,${W},4);
  const src=c.toDataURL('image/png');const img=new Image();img.onload=()=>{__markerDbg.addBlankDrawing();setTimeout(()=>{const d=${D};
  d.imgSrc=src;d.imgEl=img;d.naturalW=${W};d.naturalH=${H};d.name='${name}';d.baseW=${W};d.baseH=${H};__markerDbg.renderCanvas();res(true)},500)};img.src=src;})`);
// 마킹 끝점(결함 자리)을 그림 픽셀로
const tipsOf = (sel) => ev(`(()=>{const d=${sel};const w=d.naturalW,h=d.naturalH;const r=__markerDbg.t1130.markerRadiusFor(d,w,h);
  return d.markers.map(m=>{const g=${X}.leaderGeomFor(d,m,w,h,r);return {id:m.id,uid:m.uid,tx:g.tx,ty:g.ty,bx:g.bx,by:g.by,seq:m.seq}})})()`);

/* ---------------- ① 도면 합치기 ---------------- */
console.log('\n[1. 도면 합치기 — 새 도면 한 장으로]');
await boot();
await addColored(800, 600, '#ffe0e0', 'A');
await addColored(400, 300, '#e0e0ff', 'B');
await ev(`(()=>{const ds=${DS};
  ds[0].markers=[{id:'a1',uid:'a1000000',typeKey:'wall',xPct:50,yPct:50,angle:0,lenMult:1,rptMember:'벽체',photos:['data:image/png;base64,AA=='],branches:[{angle:90,lenMult:1}]},
                 {id:'a2',uid:'a2000000',typeKey:'wall_area',xPct:20,yPct:20,rectXPct:10,rectYPct:60,rectWPct:20,rectHPct:20}];
  ds[0].sketch=[{id:'s1',tool:'line',pts:[{x:10,y:10},{x:90,y:10}],width:1,color:'#000'}];
  ds[1].markers=[{id:'b1',uid:'b1000000',typeKey:'flat',xPct:25,yPct:75,angle:180,lenMult:1.5}];
  ds[0].floor='지상1층';ds[1].floor='지상1층';return true})()`);
const tipsA = await tipsOf(`${DS}[0]`), tipsB = await tipsOf(`${DS}[1]`);
await ev(`__markerDbg.t1127.setActiveDrawing(${DS}[1].id); true`);
await ev(`${X}.openMergeModal(); true`); await sleep(200);
ok(await ev(`document.getElementById('mergeBackdrop').style.display==='flex'`), '「도면 합치기」 창이 열린다');
eq(await ev(`${X}.mergePick.map(id=>${DS}.find(d=>d.id===id).name)`), ['B', 'A'], '  지금 도면(B)과 다른 한 장이 미리 골라져 있다');
// 둘 다 빼고 A → B 순으로 누른다
for (const i of [1, 0, 0, 1]) await ev(`(()=>{document.querySelector('#mergeList .merge-item[data-id="'+${DS}[${i}].id+'"]').click();return true})()`);
ok(/2장/.test(await ev(`document.getElementById('mergeNote').textContent`)), '  미리보기 아래에 장수·크기 안내', await ev(`document.getElementById('mergeNote').textContent`));
await shot('1130b-merge-modal.png');
await ev(`${X}.runMerge(); true`); await sleep(1500);
const nd = await ev(`(()=>{const d=${D};return {name:d.name,W:d.naturalW,H:d.naturalH,n:d.markers.length,sk:d.sketch.length,floor:d.floor,count:${DS}.length}})()`);
eq(nd.count, 3, '새 도면이 하나 더 생기고 원래 두 장은 그대로');
eq(nd.name, 'A + B', '  이름 「A + B」');
// 가로로 나란히 + 크기 맞춤 : 높이 600, B 는 2배 → 폭 800 + 갭 18 + 800
eq([nd.W, nd.H], [800 + 18 + 800, 600], '  가로 배치·높이 맞춤 = 1618×600');
eq([nd.n, nd.sk], [3, 1], '  마킹 3건 · 그린 선 1개가 함께');
eq(nd.floor, '지상1층', '  층이 같으면 도면 층도 이어받는다');
// 결함 자리(화살표 끝)가 그림 위 같은 곳을 가리키는지
const tipsM = await tipsOf(D);
const a1 = tipsA.find(t => t.id === 'a1'), m1 = tipsM[0];
near(m1.tx, a1.tx, 1.5, '  A 마킹 끝 x 가 합친 그림에서도 같은 자리');
near(m1.ty, a1.ty, 1.5, '  A 마킹 끝 y 도 같은 자리');
const b1 = tipsB[0], m3 = tipsM[2];
near(m3.tx, 818 + b1.tx * 2, 2, '  B 마킹 끝 x = 818 + 원래×2');
near(m3.ty, b1.ty * 2, 2, '  B 마킹 끝 y = 원래×2');
const m = await ev(`${D}.markers.map(m=>({id:m.id,uid:m.uid,ph:(m.photos||[]).length,br:(m.branches||[]).length,seq:m.seq}))`);
ok(m.every(x => !['a1', 'a2', 'b1'].includes(x.id)), '  마킹 id 는 새로(원본과 겹치지 않게)', m);
eq(m.map(x => [x.ph, x.br]), [[1, 1], [0, 0], [0, 0]], '  사진·가지 인출선도 함께');
eq(m.map(x => x.seq), [1, 2, 3], '  번호는 1·2·3 으로 이어진다');
const rect = await ev(`(()=>{const m=${D}.markers[1];return [m.rectXPct,m.rectYPct,m.rectWPct,m.rectHPct].map(v=>Math.round(v*100)/100)})()`);
eq(rect, [+(80 / 1618 * 100).toFixed(2), 60, +(160 / 1618 * 100).toFixed(2), 20], '  범위 마킹 사각형도 같은 자리');
const sk = await ev(`(()=>{const s=${D}.sketch[0];return [s.pts[0].x,s.pts[1].x].map(v=>Math.round(v*100)/100)})()`);
eq(sk, [+(80 / 1618 * 100).toFixed(2), +(720 / 1618 * 100).toFixed(2)], '  그린 선도 같은 자리');
// 그림 : 왼쪽은 분홍(A), 오른쪽은 파랑(B)
const px = await ev(`(()=>{const d=${D};const c=document.createElement('canvas');c.width=d.naturalW;c.height=d.naturalH;const x=c.getContext('2d');x.drawImage(d.imgEl,0,0);
  const g=(a,b)=>Array.from(x.getImageData(a,b,1,1).data).slice(0,3);return {a:g(400,300),gap:g(809,300),b:g(1200,300)}})()`);
eq(px, { a: [255, 224, 224], gap: [255, 255, 255], b: [224, 224, 255] }, '  합친 그림 : A · 흰 틈 · B(2배)');
await shot('1130b-merged.png');
// 실행취소 = 합친 도면이 없어진다
await ev(`__markerDbg.t1130.undo(); true`); await sleep(300);
eq(await ev(`${DS}.length`), 2, '실행취소로 합친 도면이 사라진다');
// 세로 · 격자
await ev(`${X}.openMergeModal(); true`); await sleep(100);
await ev(`(()=>{${X}.mergePick=[${DS}[0].id,${DS}[1].id];const s=document.getElementById('mergeLayout');s.value='v';s.dispatchEvent(new Event('change'));return true})()`);
await ev(`${X}.runMerge(); true`); await sleep(1500);
eq(await ev(`[${D}.naturalW,${D}.naturalH]`), [800, 600 + 24 + 600], '세로로 쌓기·폭 맞춤 = 800×1224');
await ev(`__markerDbg.t1130.undo(); true`); await sleep(300);
await ev(`${X}.openMergeModal(); true`); await sleep(100);
await ev(`(()=>{${X}.mergePick=[${DS}[0].id,${DS}[1].id];const s=document.getElementById('mergeLayout');s.value='h';s.dispatchEvent(new Event('change'));
  const c=document.getElementById('mergeSameSize');c.checked=false;c.dispatchEvent(new Event('change'));return true})()`);
await ev(`${X}.runMerge(); true`); await sleep(1500);
eq(await ev(`[${D}.naturalW,${D}.naturalH]`), [800 + 18 + 400, 600], '크기 맞춤 끔 = 원본 크기 그대로(1218×600)');
await ev(`__markerDbg.t1130.undo(); true`); await sleep(300);
// 한 장만 고르면 합치기 단추가 흐림
await ev(`${X}.openMergeModal(); true`); await sleep(100);
await ev(`(()=>{${X}.mergePick=[${DS}[0].id];return true})()`);
ok(await ev(`document.getElementById('btnMergeRun').disabled`), '한 장만 고르면 「합치기」 흐림');
await ev(`document.getElementById('btnMergeCancel').click(); true`);

/* ---------------- ② 복사 · 붙여넣기 ---------------- */
console.log('\n[2. 도면 복사 · 붙여넣기]');
ok(await ev(`document.getElementById('btnDrawingPaste').style.display==='none'`), '복사 전에는 「붙여넣기」 단추가 없다');
await ev(`__markerDbg.t1127.setActiveDrawing(${DS}[1].id); true`); await sleep(200);
await ev(`document.getElementById('btnDrawingCopy').click(); true`); await sleep(200);
ok(/붙여넣기 : B/.test(await ev(`document.getElementById('btnDrawingPaste').textContent`)), '「도면 복사」 → 「붙여넣기 : B」 단추가 나타난다');
// A 로 가서 오른쪽에 이어 붙이기
await ev(`__markerDbg.t1127.setActiveDrawing(${DS}[0].id); true`); await sleep(200);
const aIds = await ev(`${D}.markers.map(m=>m.id)`);
await ev(`document.getElementById('btnDrawingPaste').click(); true`); await sleep(200);
ok(await ev(`document.getElementById('pasteBackdrop').style.display==='flex'`), '「붙여넣기」 → 붙이는 방법 고르는 창');
await ev(`document.querySelector('#pasteBackdrop [data-paste="right"]').click(); true`); await sleep(1500);
eq(await ev(`[${D}.naturalW,${D}.naturalH,${DS}.length]`), [1618, 600, 2], '오른쪽에 이어 붙이기 : 1618×600, 도면 수는 그대로');
eq(await ev(`${D}.markers.slice(0,2).map(m=>m.id)`), aIds, '  원래 마킹은 id 그대로(사진 메모·연결 유지)');
eq(await ev(`${D}.markers.length`), 3, '  붙인 B 의 마킹 1건이 더해진다');
await ev(`__markerDbg.t1130.undo(); true`); await sleep(800);
eq(await ev(`[${D}.naturalW,${D}.naturalH,${D}.markers.length]`), [800, 600, 2], '  실행취소 한 번에 원래 그림·마킹으로');
// 아래에 이어 붙이기
await ev(`${X}.pasteDrawingAs('below'); true`); await sleep(1500);
eq(await ev(`[${D}.naturalW,${D}.naturalH]`), [800, 600 + 18 + 600], '아래에 이어 붙이기 : 폭 맞춤 800×1218');
await ev(`__markerDbg.t1130.undo(); true`); await sleep(800);
// 새 도면으로
await ev(`${X}.pasteDrawingAs('new'); true`); await sleep(1200);
eq(await ev(`[${D}.name,${D}.naturalW,${D}.markers.length,${DS}.length]`), ['B (복사)', 400, 1, 3], '새 도면으로 : 「B (복사)」 한 장 더(마킹 포함)');
const cp = await ev(`${D}.markers[0]`);
ok(cp.id !== 'b1' && cp.uid !== 'b1000000', '  복사본 마킹은 새 id', cp);
await ev(`__markerDbg.t1130.undo(); true`); await sleep(300);
// 지금 도면 위에 놓기 — 끌어서 옮기고 크기 바꾸기
await ev(`__markerDbg.t1127.setActiveDrawing(${DS}[0].id); true`); await sleep(300);
await ev(`${X}.pasteDrawingAs('place'); true`); await sleep(300);
const pp0 = await ev(`(()=>{const p=${X}.pastePlace;return p&&{x:p.x,y:p.y,k:p.k}})()`);
ok(pp0 && Math.abs(pp0.k - 0.9) < 1e-6, '위에 놓기 : 처음엔 도면의 45% 크기로 가운데', pp0);
ok(await ev(`document.getElementById('pastePlaceBar').style.display==='flex'`), '  「붙이기 / 취소」 줄이 뜬다');
const toCl = (gx, gy) => ev(`(()=>{const c=document.getElementById('mainCanvas');const r=c.getBoundingClientRect();const d=${D};
  return {x:Math.round(r.left+${gx}/d.naturalW*r.width), y:Math.round(r.top+${gy}/d.naturalH*r.height)}})()`);
const nMk = await ev(`${D}.markers.length`);
// 조각 가운데를 잡아 왼쪽 위로 (그림 픽셀로 -100,-50)
const c0 = await toCl(pp0.x + 180, pp0.y + 135), c1 = await toCl(pp0.x + 80, pp0.y + 85);
await drag(cdp, [c0, c1]); await sleep(300);
const pp1 = await ev(`(()=>{const p=${X}.pastePlace;return {x:p.x,y:p.y,k:p.k}})()`);
near(pp1.x, pp0.x - 100, 3, '  조각을 끌면 따라 옮겨진다(x)');
near(pp1.y, pp0.y - 50, 3, '  (y)');
eq(await ev(`${D}.markers.length`), nMk, '  놓는 동안 도면을 눌러도 마킹이 찍히지 않는다');
// 오른쪽 아래 모서리를 끌어 크기
const h0 = await toCl(pp1.x + 400 * pp1.k, pp1.y + 300 * pp1.k), h1 = await toCl(pp1.x + 400 * pp1.k + 90, pp1.y + 300 * pp1.k + 60);
await drag(cdp, [h0, h1]); await sleep(300);
const pp2 = await ev(`(()=>{const p=${X}.pastePlace;return {x:p.x,y:p.y,k:p.k}})()`);
near(pp2.k, (360 + 90) / 400, 0.02, '  모서리를 끌면 비율 그대로 커진다', pp2);
await shot('1130b-place.png');
await ev(`document.getElementById('btnPastePlaceApply').click(); true`); await sleep(1500);
eq(await ev(`[${D}.naturalW,${D}.naturalH,${D}.markers.length]`), [800, 600, 3], '「붙이기」 : 도면 안에 놓았으니 크기 그대로, 마킹 1건 더');
const tipP = (await tipsOf(D))[2];
near(tipP.tx, pp2.x + b1.tx * pp2.k, 2.5, '  붙인 마킹 끝이 조각 위 같은 자리(x)');
near(tipP.ty, pp2.y + b1.ty * pp2.k, 2.5, '  (y)');
const pix = await ev(`(()=>{const d=${D};const c=document.createElement('canvas');c.width=d.naturalW;c.height=d.naturalH;const x=c.getContext('2d');x.drawImage(d.imgEl,0,0);
  return Array.from(x.getImageData(Math.round(${pp2.x}+100),Math.round(${pp2.y}+100),1,1).data).slice(0,3)})()`);
eq(pix, [224, 224, 255], '  그림에 B 가 그 자리에 찍혔다');
await ev(`__markerDbg.t1130.undo(); true`); await sleep(800);
// 도면 밖으로 걸치게 놓으면 도면이 넓어진다
await ev(`${X}.startPastePlace(${D}, ${X}.drawingClipboard); true`);
await ev(`(()=>{const p=${X}.pastePlace;p.x=700;p.y=-100;p.k=1;return true})()`);
await ev(`${X}.applyPastePlace(); true`); await sleep(1500);
eq(await ev(`[${D}.naturalW,${D}.naturalH]`), [1100, 700], '도면 밖으로 걸치면 그만큼 넓어진다(1100×700)');
const shiftTip = (await tipsOf(D))[0];
near(shiftTip.ty, a1.ty + 100, 2, '  원래 마킹은 넓어진 만큼 내려가 같은 그림 자리를 가리킨다');
await ev(`__markerDbg.t1130.undo(); true`); await sleep(800);
// Esc 로 취소
await ev(`${X}.pasteDrawingAs('place'); true`); await sleep(200);
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
ok(!(await ev(`${X}.pastePlace`)) && await ev(`document.getElementById('pastePlaceBar').style.display==='none'`), 'Esc 로 놓기를 그만둔다');

/* ---------------- ③ 범례 글자 ---------------- */
console.log('\n[3. 범례 글자 고치기 — 도면마다]');
await ev(`(()=>{const t=document.getElementById('legendToggle');t.checked=true;t.dispatchEvent(new Event('change'));return true})()`);
await ev(`__markerDbg.t1127.setActiveDrawing(${DS}[0].id); true`); await sleep(200);
const items = await ev(`${X}.overlayLegendItems(${D}).map(i=>i.type.key)`);
ok(items.length >= 2, '범례 줄이 있다', items);
await ev(`${X}.openLegendEdit(); true`); await sleep(200);
ok(await ev(`document.getElementById('legendEditBackdrop').style.display==='flex'`), '「범례 글자 고치기」 창');
eq(await ev(`document.querySelectorAll('#legendEditBody [data-le]').length`), items.length + 1, '  제목 + 줄마다 칸');
eq(await ev(`document.querySelector('#legendEditBody [data-le="__title"]').placeholder`), 'NOTE', '  제목 기본은 NOTE(빈 칸의 안내 글자)');
await ev(`(()=>{document.querySelector('#legendEditBody [data-le="__title"]').value='범례 — 결함 위치와 현황 사진 표시 (2026년 정밀점검)';
  document.querySelector('#legendEditBody [data-le="wall"]').value='벽체 균열';return true})()`);
await ev(`document.getElementById('btnLegendEditApply').click(); true`); await sleep(200);
eq(await ev(`[${X}.legendTitleFor(${D}), ${X}.legendLabelFor(${D}, __markerDbg.t1127.DEFECT_TYPES.find(t=>t.key==='wall')), ${X}.legendLabelFor(${D}, __markerDbg.t1127.DEFECT_TYPES.find(t=>t.key==='flat'))]`),
  ['범례 — 결함 위치와 현황 사진 표시 (2026년 정밀점검)', '벽체 균열', '수평부재'], '제목·고친 줄은 바뀌고, 안 고친 줄은 기본');
eq(await ev(`${DS}[1].legendTitle||''`), '', '  다른 도면(B) 범례는 그대로');
// 저장 그림에 실제로 적힌다 — 범례 상자 폭이 늘어나는지로 본다
const boxW = await ev(`(()=>{const d=${D};${X}.buildExportCanvasFor(d,'png',false);return Math.round(d.__tbLegendBox.w)})()`);
await ev(`(()=>{const d=${D};d.__saveT=d.legendTitle;d.legendTitle='';return true})()`);
const boxW0 = await ev(`(()=>{const d=${D};${X}.buildExportCanvasFor(d,'png',false);return Math.round(d.__tbLegendBox.w)})()`);
await ev(`(()=>{const d=${D};d.legendTitle=d.__saveT;return true})()`);
ok(boxW > boxW0, '  긴 제목이면 저장 그림의 범례 상자가 그만큼 넓어진다', { boxW, boxW0 });
// 프로젝트 저장·자동저장에 실린다
const snap = await ev(`(()=>{const s=__markerDbg.buildProjectSnapshot();const m=__markerDbg.buildProjectMetaSnapshot();const f=x=>x.drawings.find(d=>d.name==='A');
  return [f(s).legendTitle, f(s).legendLabels, f(m).legendTitle]})()`);
eq(snap, ['범례 — 결함 위치와 현황 사진 표시 (2026년 정밀점검)', { wall: '벽체 균열' }, '범례 — 결함 위치와 현황 사진 표시 (2026년 정밀점검)'], '프로젝트 파일·자동저장에 실린다');
// 프로젝트 파일로 다시 열면 그대로(자동저장 복구도 같은 불러오기 길)
await ev(`(()=>{window.__snapJ=JSON.stringify(__markerDbg.buildProjectSnapshot());return true})()`);
await ev(`(()=>{__markerDbg.applyProjectData(JSON.parse(window.__snapJ));return true})()`); await sleep(2500);
const re = await ev(`(()=>{const d=${DS}.find(d=>d.name==='A');return d?[d.legendTitle,d.legendLabels]:null})()`);
eq(re, ['범례 — 결함 위치와 현황 사진 표시 (2026년 정밀점검)', { wall: '벽체 균열' }], '프로젝트를 다시 열어도 범례 글자 그대로');
// 모두 기본으로
await ev(`__markerDbg.t1127.setActiveDrawing(${DS}.find(d=>d.name==='A').id); true`); await sleep(200);
await ev(`${X}.openLegendEdit(); true`); await sleep(100);
await ev(`document.getElementById('btnLegendEditReset').click(); document.getElementById('btnLegendEditApply').click(); true`); await sleep(200);
eq(await ev(`[${X}.legendTitleFor(${D}), ${D}.legendLabels]`), ['NOTE', null], '「모두 기본으로」 → NOTE·기본 글자');

console.log(`\n${passes} 통과 · ${fails} 실패`);
process.exit(fails ? 1 : 0);
