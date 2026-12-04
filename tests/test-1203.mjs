/* 2026-12-03 캐드(DXF) 주고받기
     ① 기준점 맞추기 — 도면 위 두 점 누르기(실제 마우스) → 캐드 좌표 적기 → 닮음 변환
     ② DXF 로 저장 — 마킹(화살표·점·범위·가지)·번호·그린 선이 캐드 좌표 제자리에. ezdxf 로 열어 검사(audit)
     ③ 자르기·회전·붙여넣기·실행취소·프로젝트 저장/열기 뒤에도 기준점이 맞음
     ④ DXF → 새 도면(층 고르기·영역·좌표 자동) · 지금 도면 위 「그리기」 선
     ⑤ 도면 추가 단추·휴대폰 선택 창에 DXF

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     python -m pip install ezdxf matplotlib       (DXF 검사용)
     node tests/test-1203.mjs                                                       */
import { connect } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:8125';
const APP = process.env.APP_URL || (BASE + '/defect-marker-stampcam/index.html');
const FIX = (process.env.FIX_URL || (BASE + '/defect-marker-stampcam/test-fixtures/cad/'));
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const D = '__markerDbg.getActiveDrawing()';
const X = '__markerDbg.t1203';
const waitFor = async (expr, ms = 8000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(expr)) return true; await sleep(100); } return false; };
const errors = [];
await cdp.send('Runtime.enable');

// dxfB64 : 앱이 내려받게 할 바이트(base64)
function dump(dxfB64, name, png) {
  const f = path.join(OUT, name + '.dxf');
  fs.writeFileSync(f, Buffer.from(dxfB64, 'base64'));
  const args = ['-I', '-X', 'utf8', path.join(HERE, 'cad', 'dxf_dump.py'), f];
  if (png) args.push(path.join(OUT, name + '.png'));
  const out = execFileSync('python', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.trim().split('\n').pop());
}
async function boot(w = 1400, h = 900, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','off'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
  await ev(`Ink.saveSettings({on:false}); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
}
// 도면 그림 % → 화면 좌표(마우스로 누를 자리)
const clientOf = (pct) => ev(`(()=>{const c=document.getElementById('mainCanvas');const r=c.getBoundingClientRect();return [r.left+${pct.x}/100*r.width, r.top+${pct.y}/100*r.height]})()`);
async function click(x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(120);
}
async function shot(name) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
}
const setVal = (id, v) => ev(`(()=>{const e=document.getElementById('${id}');e.value='${v}';e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
// 그림 px → 캐드 (지금 도면의 변환으로)
const fwd = (x, y) => ev(`${X}.cadSimFor(${D}).fwd(${x},${y})`);
const loadFixture = (name) => ev(`(async()=>{const r=await fetch('${FIX}${name}');const b=await r.blob();window.__fx=new File([b],'${name}');return b.size})()`);

/* ================================================================== */
console.log('\n[⓪ 켜기]');
await boot();
ok(await ev(`!!window.Cad && typeof Cad.parseDxf==='function'`), 'cad/cad.js 가 읽힘(window.Cad)');
ok(await ev(`document.getElementById('settingsVersionLabel')?.textContent.includes('sc35') || document.body.innerHTML.includes('sc35')`), '버전 sc35');
ok(await ev(`document.getElementById('addDrawingInput').accept.includes('.dxf')`), '「도면 추가」가 .dxf 를 받음');
ok(await ev(`document.getElementById('btnAddDrawing').textContent.includes('DXF')`), '  단추 글자에 DXF');
const sw = fs.readFileSync(path.join(HERE, '..', 'service-worker.js'), 'utf8');
ok(sw.includes("'./cad/cad.js'") && sw.includes("CACHE_VERSION = 'sc35'"), '서비스워커가 cad.js 를 미리 받음 · sc35');

/* ================================================================== */
console.log('\n[① 기준점 맞추기 — 실제 마우스로 두 점]');
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(700);
await ev(`__markerDbg.zoomToFit(); true`); await sleep(200);
const NW = await ev(`${D}.naturalW`), NH = await ev(`${D}.naturalH`);
ok(NW === 2480 && NH === 1754, '빈 도면 A4 가로 2480×1754', [NW, NH]);
ok(await ev(`${D}.cad === undefined || ${D}.cad === null`), '처음엔 기준점 없음');
// 기준점 없는 변환 : 1px = 1, 왼쪽 아래 원점
const f0 = await fwd(100, 200);
ok(near(f0[0], 100, 1e-9) && near(f0[1], NH - 200, 1e-9), '기준점 없으면 X = x, Y = 높이 − y', f0);
// 그린 선 하나 — 끝점에 붙는지 보려고
await ev(`(()=>{const d=${D};d.sketch=[{id:'s0',tool:'line',color:'#0b0b0b',width:1,pts:[{x:10,y:20},{x:60,y:20}]}];__markerDbg.renderCanvas();return true})()`);
await ev(`${X}.startCadPick(); true`);
ok(await ev(`document.getElementById('cadPickBar').style.display==='flex'`), '「기준점 맞추기」 → 위에 안내 막대');
ok((await ev(`document.getElementById('cadPickText').textContent`)).includes('①'), '  「기준점 ①을 누르세요」');
// ① : 선 끝점(10,20) 에서 조금 빗나가게 → 붙어야
let c1 = await clientOf({ x: 10.3, y: 20.4 });
await click(c1[0], c1[1]);
const p1 = await ev(`${X}.cadPick && ${X}.cadPick.pts[0]`);
ok(p1 && near(p1.x, 10, 1e-9) && near(p1.y, 20, 1e-9), '① 이 그린 선 끝점(10%, 20%)에 붙음', p1);
ok((await ev(`document.getElementById('cadPickText').textContent`)).includes('②'), '  안내가 ② 로 바뀜');
// ② 를 너무 가까이 → 거절
c1 = await clientOf({ x: 10.6, y: 20.5 });
await click(c1[0], c1[1]);
ok(await ev(`${X}.cadPick && ${X}.cadPick.pts.length===1`), '② 를 ① 바로 옆에 누르면 받지 않음');
// ② : (80%, 70%) — 붙을 것 없는 곳
c1 = await clientOf({ x: 80, y: 70 });
await click(c1[0], c1[1]);
ok(await ev(`!${X}.cadPick && ${X}.isCadRefOpen()`), '② 를 누르면 좌표 창이 열림');
await shot('1203-ref-modal');
// 캐드 좌표 : ① (1000, 9000), ② (1000 + 0.7*2480*10, 9000 - 0.5*1754*10) → 1px = 10, 회전 없음
const pts = await ev(`${X}.cadRefEdit.pts`);
const P1 = [pts[0].x / 100 * NW, pts[0].y / 100 * NH], P2 = [pts[1].x / 100 * NW, pts[1].y / 100 * NH];
const C1 = [1000, 9000], C2 = [1000 + (P2[0] - P1[0]) * 10, 9000 - (P2[1] - P1[1]) * 10];
await setVal('cadRefX1', C1[0]); await setVal('cadRefY1', C1[1]);
await setVal('cadRefX2', C2[0].toFixed(4)); await setVal('cadRefY2', C2[1].toFixed(4));
const res = await ev(`document.getElementById('cadRefResult').textContent`);
ok(res.includes('1px = 캐드 10') && !res.includes('어긋'), '창에 「도면 1px = 캐드 10」', res);
// 일부러 ①② 를 바꿔 적으면 경고
await setVal('cadRefX1', C2[0].toFixed(4)); await setVal('cadRefY1', C2[1].toFixed(4));
await setVal('cadRefX2', C1[0]); await setVal('cadRefY2', C1[1]);
ok((await ev(`document.getElementById('cadRefResult').textContent`)).includes('어긋'), '①② 를 바꿔 적으면 「축과 어긋납니다」 경고');
await setVal('cadRefX1', C1[0]); await setVal('cadRefY1', C1[1]);
await setVal('cadRefX2', C2[0].toFixed(4)); await setVal('cadRefY2', C2[1].toFixed(4));
await ev(`document.getElementById('btnCadRefSave').click(); true`);
ok(await ev(`!${X}.isCadRefOpen() && !!${D}.cad && ${D}.cad.src==='manual'`), '저장 → d.cad (manual)');
let f1 = await fwd(P1[0], P1[1]), f2 = await fwd(P2[0], P2[1]);
ok(near(f1[0], C1[0], 1e-6) && near(f1[1], C1[1], 1e-6), '① 그림 점 → 캐드 (1000, 9000)', f1);
ok(near(f2[0], C2[0], 1e-3) && near(f2[1], C2[1], 1e-3), '② 그림 점 → 캐드 ②', f2);
const k = await ev(`${X}.cadSimFor(${D}).k`);
ok(near(k, 10, 1e-6), '배율 1px = 10', k);
// 거리만 아는 경우
await ev(`(()=>{const d=${D};${X}.openCadRefModal(d,[{x:10,y:20},{x:60,y:20}]);document.querySelector('input[name="cadRefMode"][value="dist"]').checked=true;document.querySelector('input[name="cadRefMode"][value="dist"]').dispatchEvent(new Event('change'));return true})()`);
await setVal('cadRefDistVal', '12400');
ok((await ev(`document.getElementById('cadRefResult').textContent`)).includes('1px = 캐드 10'), '「거리만」 : 1240px 사이 12400 → 1px = 10');
await ev(`document.getElementById('btnCadRefClose').click(); true`);
ok(await ev(`${D}.cad.src==='manual' && ${D}.cad.c[0].X===1000`), '  창을 닫으면 저장 안 함(기존 기준점 유지)');
// 내보내기 창 상태 줄
await ev(`document.getElementById('btnOpenExport').click(); true`); await sleep(200);
ok((await ev(`document.getElementById('cadStatusLine').textContent`)).includes('맞춤'), '내보내기 창 「캐드(DXF)」 상태 : 기준점 맞춤');
await shot('1203-export-modal');
await ev(`document.getElementById('btnExportModalClose').click(); true`);

/* ================================================================== */
console.log('\n[② DXF 로 저장 — ezdxf 로 열어 검사]');
await ev(`(()=>{const d=${D};const mk=(id,k,x,y,o)=>Object.assign({id,uid:id+'0000000',typeKey:k,xPct:x,yPct:y,angle:0,lenMult:1},o||{});
  d.markers=[mk('a','wall',30,40,{angle:30}), mk('b','flat',50,40,{angle:120, branches:[{angle:200,lenMult:1.2}]}),
    mk('c','wall_area',70,30,{rectXPct:60,rectYPct:45,rectWPct:12,rectHPct:10,rectAngle:0}), mk('s','stat_v',20,70,{angle:90})];
  d.markers.forEach((m,i)=>m.seq=i+1);
  d.sketch=[{id:'t1',tool:'line',color:'#FF0000',width:1,pts:[{x:10,y:20},{x:60,y:20}]},
    {id:'t2',tool:'rect',color:'#0047AB',width:1,angle:30,pts:[{x:20,y:60},{x:35,y:80}]},
    {id:'t3',tool:'ellipse',color:'#1b7a3d',width:1,angle:0,pts:[{x:40,y:60},{x:50,y:75}]},
    {id:'t4',tool:'text',color:'#0b0b0b',width:1,text:'2층 계단실',fontSize:2.4,angle:0,boxBorder:true,boxBorderColor:'#8a8a8a',pts:[{x:55,y:85}]},
    {id:'t5',tool:'arrow',color:'#c46a00',width:1,pts:[{x:80,y:80},{x:90,y:90}]},
    {id:'t6',tool:'pen',color:'#0b0b0b',width:1,pts:[{x:5,y:90},{x:8,y:85},{x:12,y:92},{x:15,y:86}]}];
  __markerDbg.renderCanvas();return true})()`);
await sleep(200);
const dxf1 = await ev(`${X}.exportDxf('current',{download:false})`);
ok(typeof dxf1 === 'string' && dxf1.startsWith('  0\r\nSECTION'), 'DXF 글자가 만들어짐', (dxf1 || '').slice(0, 40));
const b1 = await ev(`${X}.exportDxf('current',{base64:true})`);
const raw1 = Buffer.from(b1, 'base64');
ok(raw1.includes(Buffer.from('$DWGCODEPAGE\r\n  3\r\nANSI_949')), '머리에 $DWGCODEPAGE = ANSI_949');
ok(raw1.includes(Buffer.from([0xb0, 0xe1, 0xc7, 0xd4])) && !raw1.includes(Buffer.from('\\U+ACB0')), '한글은 CP949 두 바이트(「결함」 = B0E1 C7D4) — 한국어 캐드가 쓰는 방식');
const J = dump(b1, '1203-export', true);
ok(J.version === 'AC1009', 'ezdxf : R12(AC1009) 로 읽힘', J.version);
ok(J.errors === 0, 'ezdxf audit 오류 0', J.error_msgs);
const lnames = Object.keys(J.layers);
ok(lnames.includes('결함_수직부재') && lnames.includes('결함_수평부재') && lnames.includes('결함_수직부재(범위)'), '층 : 결함_수직부재 · 결함_수평부재 · 결함_수직부재(범위) (한글 그대로)', lnames);
ok(lnames.includes('현황_현황(1)') && lnames.includes('그리기') && lnames.includes('그리기_글자'), '층 : 현황_현황(1) · 그리기 · 그리기_글자', lnames);
ok(J.layers['결함_수직부재'] === 1 && J.layers['결함_수평부재'] === 152 && J.layers['현황_현황(1)'] === 112, '  층 색 = 계열 색에 가장 가까운 캐드 색(빨강 1 · #0047AB→152 · #00B050→112)', J.layers);
ok(J.styles.KOREAN === 'malgun.ttf', '글꼴 KOREAN = malgun.ttf(한글이 ? 로 안 나오게)', J.styles);
// 마커 a : 화살표 끝의 캐드 좌표 = 앱이 계산한 끝점을 변환한 값
const tipA = await ev(`(()=>{const d=${D};const m=d.markers[0];const r=${X}.markerRadiusNatural(d);const g=${X}.leaderGeomFor(d,m,d.naturalW,d.naturalH,r);return ${X}.cadSimFor(d).fwd(g.tx,g.ty)})()`);
const solidsA = J.ents.filter(e => e.type === 'SOLID' && e.layer === '결함_수직부재');
ok(solidsA.some(s => near(s.pts[0][0], tipA[0], 1e-3) && near(s.pts[0][1], tipA[1], 1e-3)), '화살촉(SOLID) 꼭짓점 = 결함 지점의 캐드 좌표', { tipA, solids: solidsA.map(s => s.pts[0]) });
const badgeA = await ev(`${X}.cadSimFor(${D}).fwd(0.30*${NW}, 0.40*${NH})`);
const circA = J.ents.find(e => e.type === 'CIRCLE' && e.layer === '결함_수직부재');
ok(circA && near(circA.c[0], badgeA[0], 1e-3) && near(circA.c[1], badgeA[1], 1e-3), '번호 원(CIRCLE) 중심 = 배지 자리', { circA, badgeA });
const rNat = await ev(`${X}.markerRadiusNatural(${D})`);
ok(circA && near(circA.r, (rNat - Math.max(1.6, rNat * 0.24) / 2) * 10, 1e-3), '  원 반지름 = 화면 배지 테두리 × 10(배율)', [circA && circA.r, rNat]);
const tA = J.ents.find(e => e.type === 'TEXT' && e.layer === '결함_수직부재');
ok(tA && tA.text === '1' && tA.align[0] === 1 && tA.align[1] === 2 && tA.ap && near(tA.ap[0], badgeA[0], 1e-3), '번호 글자 「1」 가운데 정렬로 원 중심에', tA);
ok(tA && near(tA.h, Math.round(rNat) * 0.72 * 10, 1e-3) && tA.style === 'KOREAN', '  글자 높이 = 화면 글자 × 0.72 × 배율', tA && tA.h);
// 점 인출선 끝 = 속 찬 원(도넛) + 가지
const donuts = J.ents.filter(e => e.type === 'POLYLINE' && e.layer === '결함_수평부재' && e.width > 0 && e.bulges.every(b => b === 1));
ok(donuts.length === 2, '수평부재 점 인출선 : 끝점 도넛 2개(본선 + 가지)', donuts.length);
const tipB = await ev(`(()=>{const d=${D};const m=d.markers[1];const r=${X}.markerRadiusNatural(d);const g=${X}.leaderGeomFor(d,m,d.naturalW,d.naturalH,r);return ${X}.cadSimFor(d).fwd(g.tx,g.ty)})()`);
ok(donuts.some(p => near((p.pts[0][0] + p.pts[1][0]) / 2, tipB[0], 1e-3) && near(p.pts[0][1], tipB[1], 1e-3)), '  도넛 중심 = 점 인출선 끝(결함 지점)', tipB);
// 범위 마커 : 사각형 네 꼭짓점 + 빗금
const rectC = J.ents.find(e => e.type === 'POLYLINE' && e.layer === '결함_수직부재(범위)' && e.closed && e.pts.length === 4);
const rc0 = await ev(`${X}.cadSimFor(${D}).fwd(0.60*${NW}, 0.45*${NH})`), rc2 = await ev(`${X}.cadSimFor(${D}).fwd(0.72*${NW}, 0.55*${NH})`);
ok(rectC && near(rectC.pts[0][0], rc0[0], 1e-3) && near(rectC.pts[0][1], rc0[1], 1e-3) && near(rectC.pts[2][0], rc2[0], 1e-3) && near(rectC.pts[2][1], rc2[1], 1e-3), '범위 사각형 꼭짓점 = 캐드 좌표', rectC && rectC.pts);
const hatch = J.ents.filter(e => (e.type === 'LINE') && e.layer === '결함_수직부재(범위)');
const inRect = (p) => p[0] >= rc0[0] - 1e-3 && p[0] <= rc2[0] + 1e-3 && p[1] <= rc0[1] + 1e-3 && p[1] >= rc2[1] - 1e-3;
ok(hatch.length > 10 && hatch.filter(l => l.pts.every(inRect)).length >= hatch.length - 1, `빗금 선 ${hatch.length}개, 사각형 안쪽만(인출선 1개 제외)`, hatch.length);
// 그린 것
const redLine = J.ents.find(e => e.type === 'LINE' && e.layer === '그리기' && e.color === 1);
const l0 = await ev(`${X}.cadSimFor(${D}).fwd(0.10*${NW}, 0.20*${NH})`);
ok(redLine && near(redLine.pts[0][0], l0[0], 1e-3) && near(redLine.pts[0][1], l0[1], 1e-3), '그린 빨강 직선 → LINE(색 1), 끝점 = ① 기준점 = (1000, 9000)', redLine);
ok(near(l0[0], 1000, 1e-6) && near(l0[1], 9000, 1e-6), '  (그 끝점이 곧 기준점 ①)', l0);
const aci = await ev(`({blue:Cad.hexToAci('#0047AB'),green:Cad.hexToAci('#1b7a3d'),orange:Cad.hexToAci('#c46a00')})`);
const rot30 = J.ents.find(e => e.type === 'POLYLINE' && e.layer === '그리기' && e.closed && e.pts.length === 4 && e.color === aci.blue);
ok(rot30 && near(Math.atan2(rot30.pts[1][1] - rot30.pts[0][1], rot30.pts[1][0] - rot30.pts[0][0]) * 180 / Math.PI, -30, 0.01), '30° 눕힌 사각형 → 캐드에서도 −30°(화면 시계 방향 = 캐드 −)', rot30 && rot30.pts);
ok(J.ents.some(e => e.type === 'POLYLINE' && e.layer === '그리기' && e.closed && e.pts.length === 72 && e.color === aci.green), '타원 → 72점 닫힌 폴리선(초록 계열 색)', aci);
const txt = J.ents.find(e => e.type === 'TEXT' && e.layer === '그리기_글자');
ok(txt && txt.text === '2층 계단실' && txt.rot === 0, '글자 「2층 계단실」 (한글 그대로, 회전 0 — 360 으로 적지 않음)', txt);
ok(J.ents.some(e => e.type === 'POLYLINE' && e.layer === '그리기_글자' && e.closed && e.color === 8), '  글상자 테두리(회색 8)');
ok(J.ents.some(e => e.type === 'SOLID' && e.layer === '그리기' && e.color === aci.orange), '화살표 → 촉(SOLID, 주황 계열 색)');
ok(J.ents.some(e => e.type === 'POLYLINE' && e.layer === '그리기' && !e.closed && e.pts.length > 10), '자유선 → 곡선을 잘게 나눈 폴리선');
// 현황 끄면 빠짐
await ev(`(()=>{const t=document.getElementById('statusExportToggle');if(t&&t.checked){t.click();}return true})()`);
const dxfNoStat = await ev(`${X}.exportDxf('current',{download:false})`);
ok(!dxfNoStat.includes('현황_') && dxf1.includes('현황_'), '「현황사진 마킹」 저장을 끄면 현황 마킹은 DXF 에서도 빠짐');
await ev(`(()=>{const t=document.getElementById('statusExportToggle');if(t&&!t.checked){t.click();}return true})()`);
// 같은 파일을 앱이 다시 읽으면
const back = await ev(`(()=>{const r=Cad.parseDxf(${JSON.stringify(dxf1)});return {n:r.prims.length, texts:r.prims.filter(p=>p.k==='text').map(p=>p.text), layers:Object.keys(r.layers)}})()`);
ok(back.texts.includes('2층 계단실') && back.layers.includes('결함_수직부재'), '저장한 DXF 를 앱이 다시 읽어도 한글 그대로', back.texts);

/* ================================================================== */
console.log('\n[③ 자르기·회전·붙여넣기·실행취소·저장 뒤에도 맞음]');
const tipBefore = tipA;
const tipNow = () => ev(`(()=>{const d=${D};const m=d.markers.find(x=>x.id==='a');const r=${X}.markerRadiusNatural(d);const g=${X}.leaderGeomFor(d,m,d.naturalW,d.naturalH,r);return ${X}.cadSimFor(d).fwd(g.tx,g.ty)})()`);
// 회전 : 마커 배지는 돌아가지만 인출선 길이가 반지름 비율이라, 결함 지점(배지 자리)으로 비교
const badgeNow = (id) => ev(`(()=>{const d=${D};const m=d.markers.find(x=>x.id==='${id}');return ${X}.cadSimFor(d).fwd(m.xPct/100*d.naturalW, m.yPct/100*d.naturalH)})()`);
const badgeA0 = await badgeNow('a');
await ev(`${X}.rotateDrawing(90); true`);
await waitFor(`${D}.naturalW===${NH}`);
const badgeA1 = await badgeNow('a');
ok(near(badgeA1[0], badgeA0[0], 0.5) && near(badgeA1[1], badgeA0[1], 0.5), '90° 회전 뒤에도 마킹의 캐드 좌표 그대로', { badgeA0, badgeA1 });
const rotNow = await ev(`${X}.cadSimFor(${D}).rotDeg`);
ok(near(Math.abs(rotNow), 90, 1e-6), '  변환에 회전 90° 가 들어감', rotNow);
const dxfRot = await ev(`${X}.exportDxf('current',{base64:true})`);
const Jr = dump(dxfRot, '1203-export-rot');
const rl = Jr.ents.find(e => e.type === 'LINE' && e.layer === '그리기' && e.color === 1);
ok(rl && near(rl.pts[0][0], 1000, 0.5) && near(rl.pts[0][1], 9000, 0.5), '  회전 뒤 저장해도 빨강 선 끝 = (1000, 9000)', rl && rl.pts);
await ev(`${X}.undo(); true`);
await waitFor(`${D}.naturalW===${NW}`);
await sleep(200);
const badgeA2 = await badgeNow('a');
const rotBack = await ev(`${X}.cadSimFor(${D}).rotDeg`);
ok(near(badgeA2[0], badgeA0[0], 1e-4) && near(badgeA2[1], badgeA0[1], 1e-4) && near(rotBack, 0, 1e-6), '실행취소 → 그림·기준점 함께 되돌아옴', { badgeA2, rotBack });
// 자르기 (가운데 일부만)
await ev(`(async()=>{const d=${D};${X}.pushImageUndo(d);await ${X}.cropDrawingTo(d,{nx:200,ny:100,nw:1800,nh:1400});__markerDbg.renderCanvas();return true})()`);
await waitFor(`${D}.naturalW===1800`);
const badgeA3 = await badgeNow('a');
ok(near(badgeA3[0], badgeA0[0], 0.5) && near(badgeA3[1], badgeA0[1], 0.5), '자르기 뒤에도 캐드 좌표 그대로', { badgeA0, badgeA3 });
await ev(`${X}.undo(); true`); await waitFor(`${D}.naturalW===${NW}`);
// 오른쪽에 이어 붙이기 → 도면이 넓어져도 그대로
await ev(`(()=>{${X}.copyActiveDrawing();return true})()`);
await ev(`${X}.pasteDrawingAs('right')`); await waitFor(`${D}.naturalW>${NW}`);
const badgeA4 = await badgeNow('a');
ok(near(badgeA4[0], badgeA0[0], 0.5) && near(badgeA4[1], badgeA0[1], 0.5), '오른쪽에 도면 붙이기 뒤에도 그대로', { badgeA0, badgeA4 });
await ev(`${X}.undo(); true`); await waitFor(`${D}.naturalW===${NW}`);
await sleep(200);
// 프로젝트 저장 → 열기
const cadSaved = await ev(`JSON.stringify(${D}.cad)`);
await ev(`(()=>{const snap=__markerDbg.buildProjectSnapshot();window.__snap=JSON.parse(JSON.stringify(snap));return true})()`);
ok(await ev(`!!window.__snap.drawings[0].cad && window.__snap.drawings[0].cad.c[0].X===1000`), '프로젝트 파일에 cad 가 실림');
ok(await ev(`!!__markerDbg.buildProjectMetaSnapshot().drawings[0].cad`), '  자동저장(메타)에도 실림');
await ev(`__markerDbg.applyProjectData(window.__snap); true`);
await waitFor(`__markerDbg.drawings.length===1 && !!${D} && !!${D}.cad`);
ok(await ev(`JSON.stringify(${D}.cad)`) === cadSaved, '다시 열면 기준점 그대로', await ev(`JSON.stringify(${D}.cad)`));
ok(await ev(`${X}.sanitizeCadRef({p:[{x:1,y:1},{x:1,y:1}],c:[{X:0,Y:0},{X:1,Y:1}]})===null && ${X}.sanitizeCadRef({p:[{x:'a'}],c:[]})===null`), '잘못된 기준점(같은 점·깨진 값)은 버림');

/* ================================================================== */
console.log('\n[④-1 DXF → 새 도면]');
await boot();
ok(await loadFixture('r2000_cp949.dxf') > 1000, '샘플 DXF (R2000, 한글 cp949)');
await ev(`${X}.addDrawingFiles([window.__fx]); true`);
ok(await waitFor(`${X}.isCadImportOpen()`), '「도면 추가」로 DXF 를 넣으면 가져오기 창');
const layerRows = await ev(`[...document.querySelectorAll('#cadLayerList input')].map(i=>i.dataset.layer+(i.checked?'✓':''))`);
ok(layerRows.includes('벽체✓') && layerRows.includes('글자✓') && layerRows.includes('숨김'), '층 목록 : 얼린 층(숨김)은 꺼진 채, 나머지는 켜짐', layerRows);
ok((await ev(`document.getElementById('cadImportSub').textContent`)).includes('euc-kr'), '  글자 인코딩 표시(euc-kr)');
await shot('1203-import-modal');
// 층 끄기 → 개수 바뀜
const cnt1 = await ev(`document.getElementById('cadImportCount').textContent`);
await ev(`(()=>{const cb=[...document.querySelectorAll('#cadLayerList input')].find(i=>i.dataset.layer==='글자');cb.click();return true})()`);
const cnt2 = await ev(`document.getElementById('cadImportCount').textContent`);
ok(cnt1 !== cnt2, '층을 끄면 도형 개수가 바뀜', [cnt1, cnt2]);
await ev(`(()=>{const cb=[...document.querySelectorAll('#cadLayerList input')].find(i=>i.dataset.layer==='글자');cb.click();return true})()`);
await ev(`document.getElementById('btnCadImportRun').click(); true`);
ok(await waitFor(`!${X}.isCadImportOpen() && __markerDbg.drawings.length===1 && !!${D}.imgEl`, 15000), '가져오기 → 도면 1장');
const nd = await ev(`(()=>{const d=${D};return {name:d.name,W:d.naturalW,H:d.naturalH,cad:d.cad}})()`);
ok(nd.cad && nd.cad.src === 'dxf' && Math.max(nd.W, nd.H) === 3200, `새 도면 ${nd.W}×${nd.H}, 기준점 자동(src dxf)`, nd);
// 캐드 점이 그림 어디인지 — 그 자리가 검은 선이어야
const darkAt = (X0, Y0) => ev(`(()=>{const d=${D};const q=${X}.cadSimFor(d).inv(${X0},${Y0});const c=document.createElement('canvas');c.width=d.naturalW;c.height=d.naturalH;const g=c.getContext('2d');g.drawImage(d.imgEl,0,0);
  let m=255;for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){const p=g.getImageData(Math.round(q[0])+dx,Math.round(q[1])+dy,1,1).data;m=Math.min(m,p[0]);}return m})()`);
ok(await darkAt(5000, 0) < 100, '캐드 (5000, 0) = 아래 벽선 위 → 그림에서 검정', await darkAt(5000, 0));
ok(await darkAt(10000, 3000) < 100, '캐드 (10000, 3000) = 오른쪽 벽선 위', await darkAt(10000, 3000));
ok(await darkAt(5500, 3000) < 100, '캐드 (5500, 3000) = 원(중심 5000,3000 반지름 500) 위', await darkAt(5500, 3000));
ok(await darkAt(5000, 3000) > 200, '  원 중심은 비어 있음(흰색)', await darkAt(5000, 3000));
// 이 도면에 마킹 → DXF → 원래 캐드 좌표
await ev(`(()=>{const d=${D};const q=${X}.cadSimFor(d).inv(5000,3500);d.markers=[{id:'z',uid:'z0000000',typeKey:'wall',xPct:q[0]/d.naturalW*100,yPct:q[1]/d.naturalH*100,angle:0,lenMult:1,seq:1}];__markerDbg.renderCanvas();return true})()`);
const Jz = dump(await ev(`${X}.exportDxf('current',{base64:true})`), '1203-dxf-roundtrip', true);
const cz = Jz.ents.find(e => e.type === 'CIRCLE');
ok(cz && near(cz.c[0], 5000, 1e-3) && near(cz.c[1], 3500, 1e-3), 'DXF 로 만든 도면에 찍은 번호 원 → 캐드 (5000, 3500) 그대로', cz && cz.c);
ok(Jz.errors === 0, '  ezdxf audit 오류 0');
await shot('1203-imported-drawing');

console.log('\n[④-2 영역만 · R2018(UTF-8) · R12]');
ok(await loadFixture('r2018_utf8.dxf') > 1000, '샘플 DXF (R2018, UTF-8)');
await ev(`${X}.openCadImport(window.__fx,'new'); true`);
ok(await waitFor(`${X}.isCadImportOpen()`), '가져오기 창');
ok((await ev(`document.getElementById('cadImportSub').textContent`)).includes('utf-8'), '  인코딩 utf-8');
// 미리보기에서 실제로 끌어 영역 잡기 : 캐드 (0,0)~(10000,6000) 근처
const pv = await ev(`(()=>{const ci=${X}.cadImport;const v=ci.view;const r=document.getElementById('cadImportPreview').getBoundingClientRect();
  const P=(x,y)=>[r.left+(x-v.x0)*v.s, r.top+(v.y1-y)*v.s];return [P(-200,6200),P(10200,-200)]})()`);
await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pv[0][0], y: pv[0][1], button: 'left', clickCount: 1 });
for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pv[0][0] + (pv[1][0] - pv[0][0]) * i / 6, y: pv[0][1] + (pv[1][1] - pv[0][1]) * i / 6, button: 'left', buttons: 1 });
await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pv[1][0], y: pv[1][1], button: 'left', clickCount: 1 });
await sleep(200);
const reg = await ev(`${X}.cadImport.region`);
ok(reg && near(reg.x0, -200, 150) && near(reg.x1, 10200, 150) && near(reg.y0, -200, 150) && near(reg.y1, 6200, 150), '미리보기를 끌어 영역을 잡음', reg);
ok((await ev(`document.getElementById('btnCadImportRun').textContent`)).includes('영역'), '  단추가 「이 영역을 도면으로」');
await shot('1203-import-region');
await ev(`document.getElementById('btnCadImportRun').click(); true`);
ok(await waitFor(`__markerDbg.drawings.length===2`, 15000), '영역 → 도면 한 장 더(창은 열린 채 — 다음 영역을 이어서)');
ok(await ev(`${X}.isCadImportOpen() && ${X}.cadImport.region===null`), '  창이 남고 영역은 풀림');
const reg2 = await ev(`(()=>{const d=${D};const T=${X}.cadSimFor(d);return {a:T.fwd(0,0),b:T.fwd(d.naturalW,d.naturalH),name:d.name}})()`);
ok(near(reg2.a[0], reg.x0 - (reg.x1 - reg.x0 > reg.y1 - reg.y0 ? (reg.x1 - reg.x0) : (reg.y1 - reg.y0)) * 0.02, 1) && reg2.name.includes('영역 1'), '영역 도면의 왼쪽 위 = 영역 + 여백 2%, 이름 「(영역 1)」', reg2);
ok(await darkAt(5000, 0) < 100, '  영역 도면에서도 캐드 (5000, 0) = 벽선', await darkAt(5000, 0));
await ev(`${X}.closeCadImport(); true`);
ok(await loadFixture('r12.dxf') > 100, '샘플 DXF (R12)');
await ev(`${X}.openCadImport(window.__fx,'new'); true`); await waitFor(`${X}.isCadImportOpen()`);
await ev(`document.getElementById('btnCadImportRun').click(); true`);
ok(await waitFor(`__markerDbg.drawings.length===3 && !${X}.isCadImportOpen()`, 15000), 'R12 DXF 도 도면으로');

console.log('\n[④-3 지금 도면 위에 「그리기」 선으로]');
await ev(`__markerDbg.setActiveDrawing(__markerDbg.drawings[0].id); true`); await sleep(300);
ok(await loadFixture('r2000_cp949.dxf') > 1000, '샘플 DXF 다시');
await ev(`${X}.openCadImport(window.__fx,'overlay'); true`); await waitFor(`${X}.isCadImportOpen()`);
ok(await ev(`document.querySelector('input[name="cadImportMode"][value="overlay"]').checked`), '「DXF 선 가져오기」 → 「지금 도면 위에 선으로」가 골라짐');
ok((await ev(`document.getElementById('btnCadImportRun').textContent`)).includes('선으로'), '  단추 「선으로 가져오기」');
await shot('1203-overlay-modal');
const sk0 = await ev(`${D}.sketch.length`);
await ev(`document.getElementById('btnCadImportRun').click(); true`);
ok(await waitFor(`${D}.sketch.length>${sk0}`), '「그리기」 선이 늘어남');
const ov = await ev(`(()=>{const d=${D};const T=${X}.cadSimFor(d);const P=p=>T.fwd(p.x/100*d.naturalW,p.y/100*d.naturalH);
  const line=d.sketch.find(s=>s.tool==='line'&&s.pts.length===2&&Math.abs(P(s.pts[0])[1])<1&&Math.abs(P(s.pts[1])[1])<1);
  const circ=d.sketch.find(s=>s.tool==='ellipse');
  const txt=d.sketch.filter(s=>s.tool==='text').map(s=>s.text);
  return {line: line? [P(line.pts[0]),P(line.pts[1])]:null, circ: circ? [P(circ.pts[0]),P(circ.pts[1])]:null, txt, n:d.sketch.length}})()`);
ok(ov.line && near(ov.line[0][0], 0, 1) && near(ov.line[1][0], 10000, 1), '캐드 LINE (0,0)-(10000,0) → 같은 자리의 「그리기」 직선', ov.line);
ok(ov.circ && near((ov.circ[0][0] + ov.circ[1][0]) / 2, 5000, 1) && near(Math.abs(ov.circ[1][0] - ov.circ[0][0]) / 2, 500, 1), '캐드 원 → 「그리기」 원(중심 5000, 반지름 500)', ov.circ);
ok(ov.txt.includes('1층 평면도') && ov.txt.includes('굵게') && ov.txt.includes('둘째 줄 1/2 끝'), '캐드 글자(MTEXT 줄마다) → 「그리기」 글자', ov.txt);
await ev(`${X}.undo(); true`); await sleep(200);
ok(await ev(`${D}.sketch.length`) === sk0, '실행취소 한 번으로 가져온 선 전부 빠짐');
// 기준점 없는 도면이면 선 가져오기를 막음
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(600);
await ev(`document.getElementById('btnCadImportOverlay').click(); true`); await sleep(200);
ok((await ev(`[...document.querySelectorAll('.app-toast')].map(t=>t.textContent).join(' ')`)).includes('기준점'), '기준점 없는 도면에서 「DXF 선 가져오기」 → 기준점부터 맞추라는 안내');

/* ================================================================== */
console.log('\n[⑤ 전체 도면 DXF · DWG 안내 · 휴대폰]');
const dAll = await ev(`${X}.exportDxf('all',{base64:true})`);
const Ja = dump(dAll, '1203-export-all');
const pre = Object.keys(Ja.layers).filter(n => n.endsWith('_결함_수직부재'));
ok(Ja.errors === 0 && pre.length >= 1, '전체 도면 DXF : 층 이름 앞에 도면 이름(「도면이름_결함_수직부재」)', Object.keys(Ja.layers));
ok(!Object.keys(Ja.layers).some(n => n.startsWith('빈 도면')), '  기준점 없는 도면은 빠짐');
await ev(`${X}.addDrawingFiles([new File(['x'],'평면도.dwg')]); true`); await sleep(200);
ok((await ev(`[...document.querySelectorAll('.app-toast')].map(t=>t.textContent).join(' ')`)).includes('DWG'), 'DWG 를 넣으면 「DXF 로 바꿔 넣어 주세요」 안내');
// 휴대폰 도면 추가 선택 창
await boot(412, 860, true);
await cdp.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
await ev(`__markerDbg.t1127.openAddDrawingPicker(); true`); await sleep(150);
ok(await ev(`[...document.querySelectorAll('#addDrawingPicker button')].some(b=>b.dataset.k==='dxf')`), '휴대폰 「도면 추가」 선택 창에 「📐 캐드 도면 (DXF)」');
await shot('1203-mobile-picker');
await cdp.send('Emulation.setUserAgentOverride', { userAgent: '' });

const exc = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
ok(exc.length === 0, '페이지 오류 없음', exc.slice(0, 3));
console.log(`\n통과 ${passes} · 실패 ${fails}`);
process.exit(fails ? 1 : 0);
