/* 2026-12-04 고른 것 축척(캐드 SCALE) · 캐드로 복사
     ① 「선택」으로 고르면 위에 작은 줄 [축척] [캐드로 복사]
     ② 축척 — 기준점(실제 마우스) → 배율 적기 → 미리보기 → Esc 취소 / Enter 적용 / 실행취소
     ③ 축척 — 참조(지금 길이 두 점 → 새 길이 숫자 · 두 점), 캐드 단위
     ④ 캐드로 복사 — 명령어 글을 명령 순서대로 풀어 보면 DXF 와 같은 도형 · 고른 것만 · 클립보드 · Ctrl+Shift+C
     ⑤ 고른 것만 DXF(ezdxf 검사) · .scr(CP949) · 창
     ⑥ 캐드 → 웹앱 — DXF 끌어다 놓기·붙여넣기(파일) → 「지금 도면 위에 선으로」 기본 → 제자리 · 골라진 채
     ⑦ 휴대폰 폭

     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     python -m pip install ezdxf matplotlib
     node tests/test-1204.mjs                                                       */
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
const X = '__markerDbg.t1204';
const X3 = '__markerDbg.t1203';
const waitFor = async (expr, ms = 8000) => { for (let i = 0; i < ms / 100; i++) { if (await ev(expr)) return true; await sleep(100); } return false; };
await cdp.send('Runtime.enable');

function dump(dxfB64, name) {
  const f = path.join(OUT, name + '.dxf');
  fs.writeFileSync(f, Buffer.from(dxfB64, 'base64'));
  const out = execFileSync('python', ['-I', '-X', 'utf8', path.join(HERE, 'cad', 'dxf_dump.py'), f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out.trim().split('\n').pop());
}
async function boot(w = 1400, h = 900, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','off'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
  await ev(`Ink.saveSettings({on:false}); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
}
const clientOf = (pct) => ev(`(()=>{const c=document.getElementById('mainCanvas');const r=c.getBoundingClientRect();return [r.left+${pct.x}/100*r.width, r.top+${pct.y}/100*r.height]})()`);
async function click(x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(120);
}
const clickPct = async (x, y) => { const c = await clientOf({ x, y }); await click(c[0], c[1]); };
async function key(k, code, mods = 0, vk) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await sleep(120);
}
async function typeText(t) { await cdp.send('Input.insertText', { text: t }); await sleep(120); }
async function shot(name) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
}
const shown = (id) => ev(`(()=>{const e=document.getElementById('${id}');return !!e && getComputedStyle(e).display!=='none'})()`);
const loadFixture = (name) => ev(`(async()=>{const r=await fetch('${FIX}${name}');const b=await r.blob();window.__fx=new File([b],'${name}');return b.size})()`);
const setInput = (id, v) => ev(`(()=>{const e=document.getElementById('${id}');e.value='${v}';e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
const geom = () => ev(`(()=>{const d=${D};const r=__markerDbg.t1203.markerRadiusNatural(d);
  const m=id=>d.markers.find(x=>x.id===id); const g=id=>{const mm=m(id);const q=__markerDbg.t1203.leaderGeomFor(d,mm,d.naturalW,d.naturalH,r);return {bx:q.bx/d.naturalW*100,by:q.by/d.naturalH*100,tx:q.tx/d.naturalW*100,ty:q.ty/d.naturalH*100}};
  const s=id=>JSON.parse(JSON.stringify(d.sketch.find(x=>x.id===id)));
  return {a:JSON.parse(JSON.stringify(m('a'))), ga:g('a'), c:JSON.parse(JSON.stringify(m('c'))), b:JSON.parse(JSON.stringify(m('b'))), t1:s('t1'), t4:s('t4'), t2:s('t2')}})()`);

// 명령어 글을 오토캐드가 묻는 순서대로 따라가며 도형을 모은다(틀리면 이유를 돌려준다)
function runScript(text) {
  const L = text.split('\r\n');
  if (L[L.length - 1] === '') L.pop();
  let i = 0; const ents = []; const err = [];
  let layer = '0', color = 'BYLAYER'; const layers = {};
  const next = () => L[i++];
  const pt = () => {
    const a = next(), b = next();
    if (a !== '_non') { err.push(`줄 ${i - 1}: _non 이 아님 (${a})`); return [NaN, NaN]; }
    const m = /^\*(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(b || '');
    if (!m) { err.push(`줄 ${i}: 점 모양이 아님 (${b})`); return [NaN, NaN]; }
    return [Number(m[1]), Number(m[2])];
  };
  const isPt = () => L[i] === '_non';
  const expect = (v) => { const g = next(); if (g !== String(v)) err.push(`줄 ${i}: ${JSON.stringify(v)} 이어야 하는데 ${JSON.stringify(g)}`); };
  while (i < L.length && err.length === 0) {
    const c = next();
    if (c === '_.UNDO') { const o = next(); if (o !== '_BE' && o !== '_E') err.push('UNDO 옵션 ' + o); continue; }
    if (c === '_.-LAYER') { expect('_M'); const nm = next(); expect('_C'); const ci = next(); expect(''); expect(''); layers[nm] = Number(ci); layer = nm; if (/\s/.test(nm)) err.push('층 이름에 빈칸 ' + nm); continue; }
    if (c === 'CECOLOR') { color = next(); continue; }
    if (c === '_.-STYLE') { expect('KOREAN'); expect('malgun.ttf'); expect('0'); expect('1'); expect('0'); expect('_N'); expect('_N'); continue; }
    if (c === '_.LINE') { const pts = []; while (isPt()) pts.push(pt()); expect(''); ents.push({ type: 'LINE', layer, color, pts }); continue; }
    if (c === '_.PLINE') { const pts = [pt()]; expect('_W'); expect('0'); expect('0'); while (isPt()) pts.push(pt()); const e = next(); if (e !== '' && e !== '_C') err.push('PLINE 끝 ' + e); ents.push({ type: 'PLINE', layer, color, pts, closed: e === '_C' }); continue; }
    if (c === '_.CIRCLE') { const p = pt(); const r = Number(next()); ents.push({ type: 'CIRCLE', layer, color, c: p, r }); continue; }
    if (c === '_.DONUT') { expect('0'); const dd = Number(next()); const p = pt(); expect(''); ents.push({ type: 'DONUT', layer, color, c: p, r: dd / 2 }); continue; }
    if (c === '_.SOLID') { const pts = []; while (isPt()) pts.push(pt()); if (pts.length === 3) expect(''); expect(''); ents.push({ type: 'SOLID', layer, color, pts }); continue; }
    if (c === '_.TEXT') {
      let just = 'L';
      if (L[i] === '_J') { next(); just = next().replace(/^_/, ''); }
      const p = pt(); const h = Number(next()); const rot = Number(next()); const t = next(); expect('');
      ents.push({ type: 'TEXT', layer, color, p, h, rot, text: t, just }); continue;
    }
    err.push(`줄 ${i}: 모르는 명령 ${JSON.stringify(c)}`);
  }
  return { ents, err, layers, last: L.slice(-4) };
}

/* ================================================================== */
console.log('\n[⓪ 켜기]');
await boot();
await cdp.send('Browser.grantPermissions', { origin: new URL(APP).origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
ok(await ev(`document.body.innerHTML.includes('sc35')`), '버전 sc35');
const sw = fs.readFileSync(path.join(HERE, '..', 'service-worker.js'), 'utf8');
ok(sw.includes("CACHE_VERSION = 'sc35'"), '서비스워커 sc35');
ok(await ev(`typeof Cad.ScriptWriter==='function'`), 'cad.js 에 ScriptWriter');

await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(700);
await ev(`__markerDbg.zoomToFit(); true`); await sleep(200);
const NW = await ev(`${D}.naturalW`), NH = await ev(`${D}.naturalH`);
// 기준점 : 그림 (10%,20%) = 캐드 (1000, 9000), 1px = 10, 회전 없음
await ev(`(()=>{const d=${D};d.cad=__markerDbg.t1203.sanitizeCadRef({p:[{x:10,y:20},{x:60,y:20}],c:[{X:1000,Y:9000},{X:1000+0.5*d.naturalW*10,Y:9000}],src:'manual'});
  const mk=(id,k,x,y,o)=>Object.assign({id,uid:id+'0000000',typeKey:k,xPct:x,yPct:y,angle:0,lenMult:1},o||{});
  d.markers=[mk('a','wall',30,40,{angle:30, branches:[{angle:200,lenMult:1.2}]}), mk('b','flat',50,40,{angle:120}),
    mk('c','wall_area',70,30,{rectXPct:60,rectYPct:45,rectWPct:12,rectHPct:10,rectAngle:0})];
  d.markers.forEach((m,i)=>m.seq=i+1);
  d.sketch=[{id:'t1',tool:'line',color:'#FF0000',width:1,pts:[{x:10,y:20},{x:60,y:20}]},
    {id:'t2',tool:'rect',color:'#0047AB',width:1,angle:30,pts:[{x:20,y:60},{x:35,y:80}]},
    {id:'t4',tool:'text',color:'#0b0b0b',width:1,text:'2층 계단실',fontSize:2.4,angle:0,boxBorder:true,boxBorderColor:'#8a8a8a',pts:[{x:55,y:85}]},
    {id:'t5',tool:'arrow',color:'#c46a00',width:1,pts:[{x:80,y:80},{x:90,y:90}]},
    {id:'t6',tool:'pen',color:'#0b0b0b',width:1,pts:[{x:5,y:90},{x:8,y:85},{x:12,y:92},{x:15,y:86}]}];
  __markerDbg.renderCanvas();return true})()`);

/* ================================================================== */
console.log('\n[① 고른 것 작업 줄]');
await ev(`__markerDbg.setSketchTool('pick'); true`);
ok(!(await shown('selActBar')), '「선택」만 켜고 아무것도 안 고르면 줄 없음');
await ev(`__markerDbg.selectedIds=['a','c']; __markerDbg.selectedSketchIds=['t1','t4']; __markerDbg.renderCanvas(); true`);
ok(await shown('selActBar'), '고르면 위에 작은 줄');
ok((await ev(`document.getElementById('selActText').textContent`)) === '마킹 2 · 그린 것 2', '  「마킹 2 · 그린 것 2」', await ev(`document.getElementById('selActText').textContent`));
ok(await ev(`!!document.getElementById('btnSelScale') && !!document.getElementById('btnSelCadCopy')`), '  [축척] [캐드로 복사]');
await shot('1204-selbar');
await ev(`__markerDbg.setSketchTool('line'); true`);
ok(!(await shown('selActBar')), '그리기 도구로 바꾸면 줄 없음');
await ev(`__markerDbg.setSketchTool('pick'); __markerDbg.selectedIds=['a','c']; __markerDbg.selectedSketchIds=['t1','t4']; __markerDbg.renderCanvas(); true`);

/* ================================================================== */
console.log('\n[② 축척 — 기준점 + 배율]');
const g0 = await geom();
await ev(`document.getElementById('btnSelScale').click(); true`);
ok(await shown('scaleCmdBar') && !(await shown('selActBar')), '[축척] → 축척 줄(작업 줄은 숨김)');
ok((await ev(`document.getElementById('scaleCmdBar').textContent`)).includes('기준점'), '  「기준점을 누르세요」');
ok((await ev(`document.getElementById('scaleCmdBar').textContent`)).includes('4개'), '  「4개」');
// 기준점 : 아무것도 없는 (40, 50)
await clickPct(40, 50);
const sc1 = await ev(`${X}.scaleCmd`);
ok(sc1 && sc1.step === 'factor' && near(sc1.base.x, 40, 0.3) && near(sc1.base.y, 50, 0.3), '도면을 누르면 기준점 (40, 50) → 배율 칸', sc1 && sc1.base);
ok(await ev(`document.activeElement && document.activeElement.id==='scaleCmdK'`), '  배율 칸에 바로 글자를 적을 수 있음(포커스)');
await typeText('0.5');
let g1 = await geom();
const B = sc1.base;
const S = (v, b, k) => b + (v - b) * k;
ok(near(g1.t1.pts[0].x, S(10, B.x, 0.5), 1e-6) && near(g1.t1.pts[1].x, S(60, B.x, 0.5), 1e-6) && near(g1.t1.pts[0].y, S(20, B.y, 0.5), 1e-6), '적는 동안 미리보기 : 직선 끝점이 기준점 쪽으로 ½', g1.t1.pts);
ok(near(g1.a.xPct, S(30, B.x, 0.5), 1e-6) && near(g1.a.yPct, S(40, B.y, 0.5), 1e-6) && near(g1.a.lenMult, 0.5, 1e-9), '  마킹 배지 자리 ½ · 인출선 길이 ½', [g1.a.xPct, g1.a.yPct, g1.a.lenMult]);
ok(near(g1.ga.tx, S(g0.ga.tx, B.x, 0.5), 1e-6) && near(g1.ga.ty, S(g0.ga.ty, B.y, 0.5), 1e-6), '  화살표 끝(결함 지점)도 기준점에서 ½ 자리 — 모양 그대로 줄어듦', [g1.ga, g0.ga]);
ok(near(g1.a.branches[0].lenMult, 0.6, 1e-9) && g1.a.branches[0].angle === 200, '  가지 인출선 길이도 ½(각도 그대로)', g1.a.branches);
ok(near(g1.c.rectXPct, S(60, B.x, 0.5), 1e-6) && near(g1.c.rectWPct, 6, 1e-9) && near(g1.c.rectHPct, 5, 1e-9), '  범위 사각형 자리·크기 ½', [g1.c.rectXPct, g1.c.rectWPct, g1.c.rectHPct]);
ok(near(g1.t4.fontSize, 1.2, 1e-9), '  글자 크기 ½', g1.t4.fontSize);
ok(g1.b.xPct === 50 && JSON.stringify(g1.t2) === JSON.stringify(g0.t2), '  안 고른 마킹·그린 것은 그대로');
ok(g1.t1.width === g0.t1.width, '  선 굵기는 그대로(캐드 SCALE 처럼 도형만)');
ok((await ev(`document.getElementById('scaleCmdInfo').textContent`)).includes('0.5'), '  줄에 「× 0.5」');
await shot('1204-scale-preview');
await key('Escape', 'Escape', 0, 27);
const g2 = await geom();
ok(!(await ev(`${X}.scaleCmd`)) && JSON.stringify(g2) === JSON.stringify(g0), 'Esc → 취소, 모두 처음 그대로', [g2.a.xPct, g2.t1.pts]);
ok(await shown('selActBar'), '  작업 줄이 다시 보임');

// 「가운데 기준」 + 1/2 + Enter
await ev(`document.getElementById('btnSelScale').click(); true`);
const C0 = await ev(`(()=>{const d=${D};return ${X}.selectionCenterPct(d)})()`);
await ev(`document.querySelector('#scaleCmdBar [data-scale="center"]').click(); true`);
const sc2 = await ev(`${X}.scaleCmd`);
ok(sc2.step === 'factor' && near(sc2.base.x, C0.x, 1e-9) && near(sc2.base.y, C0.y, 1e-9), '「가운데 기준」 → 고른 것 전체의 가운데가 기준점', [sc2.base, C0]);
await typeText('1/2');
await key('Enter', 'Enter', 0, 13);
const g3 = await geom();
ok(!(await ev(`${X}.scaleCmd`)), '「1/2」 + Enter → 적용, 줄 닫힘');
ok(near(g3.t1.pts[0].x, S(10, C0.x, 0.5), 1e-6) && near(g3.a.xPct, S(30, C0.x, 0.5), 1e-6) && near(g3.a.lenMult, 0.5, 1e-9), '  가운데 기준으로 ½', [g3.t1.pts[0], g3.a.xPct]);
ok(await ev(`__markerDbg.selectedIds.length===2 && __markerDbg.selectedSketchIds.length===2`), '  고른 것은 그대로 골라져 있음(이어서 옮기기·다시 축척)');
await ev(`__markerDbg.undo(); true`); await sleep(150);
const g4 = await geom();
ok(JSON.stringify(g4.t1) === JSON.stringify(g0.t1) && g4.a.xPct === 30 && g4.a.lenMult === 1 && g4.c.rectWPct === 12, '실행취소 한 번 → 처음 그대로', [g4.a.xPct, g4.a.lenMult]);

// 미리보기 중 실행취소(Ctrl+Z) = 축척 취소 · 다른 도구로 바꾸면 취소
await ev(`${X}.startScaleCmd(); true`); await clickPct(40, 50); await typeText('3');
ok(near((await geom()).a.lenMult, 3, 1e-9), '배율 3 미리보기');
await ev(`document.activeElement && document.activeElement.blur(); true`);
await key('z', 'KeyZ', 2, 90);
ok(!(await ev(`${X}.scaleCmd`)) && (await geom()).a.lenMult === 1, '미리보기 중 Ctrl+Z(칸 밖) → 축척만 취소(그 전 작업은 그대로)');
await ev(`${X}.startScaleCmd(); true`); await clickPct(40, 50); await typeText('2');
await ev(`__markerDbg.setSketchTool('line'); true`);
ok(!(await ev(`${X}.scaleCmd`)) && (await geom()).a.lenMult === 1, '미리보기 중 다른 도구 → 취소되고 처음 그대로');
await ev(`__markerDbg.setSketchTool('pick'); __markerDbg.selectedIds=['a','c']; __markerDbg.selectedSketchIds=['t1','t4']; __markerDbg.renderCanvas(); true`);
// 배율 1·글자·빈 값은 적용 안 함
await ev(`${X}.startScaleCmd(); true`); await clickPct(40, 50); await typeText('1');
await ev(`document.querySelector('#scaleCmdBar [data-scale="apply"]').click(); true`);
ok(!!(await ev(`${X}.scaleCmd`)), '배율 1 은 「적용」해도 그대로 열려 있음(바뀌는 것 없음 안내)');
await setInput('scaleCmdK', 'abc');
ok((await ev(`document.getElementById('scaleCmdInfo').textContent`)).includes('숫자'), '  글자를 적으면 「숫자를 적으세요」');
ok((await geom()).a.lenMult === 1, '  그때 미리보기는 원래 크기');
await ev(`document.querySelector('#scaleCmdBar [data-scale="k"][data-k="2"]').click(); true`);
ok(near((await geom()).a.lenMult, 2, 1e-9) && (await ev(`document.getElementById('scaleCmdK').value`)) === '2', '「2」 단추 → 배율 칸 2 · 미리보기 2배');
await ev(`document.querySelector('#scaleCmdBar [data-scale="cancel"]').click(); true`);
ok(!(await ev(`${X}.scaleCmd`)) && (await geom()).a.lenMult === 1, '「취소」 단추 → 처음 그대로');

console.log('\n[②-1 배율 글자 읽기]');
const pf = await ev(`['2','0.5','1/2','1:100','50%','2,5',' 3 ','abc','','0/0'].map(s=>${X}.parseScaleFactor(s))`);
ok(pf[0] === 2 && pf[1] === 0.5 && pf[2] === 0.5 && near(pf[3], 0.01, 1e-12) && pf[4] === 0.5 && pf[5] === 2.5 && pf[6] === 3 && isNaN(pf[7] ?? NaN) && isNaN(pf[8] ?? NaN) && isNaN(pf[9] ?? NaN),
  '2 · 0.5 · 1/2 · 1:100(=0.01) · 50% · 2,5 · 공백 · 글자·빈칸·0/0 은 안 됨', pf);

/* ================================================================== */
console.log('\n[③ 축척 — 참조 길이(캐드 단위)]');
await ev(`${X}.startScaleCmd(); true`);
// 기준점 : 직선 끝 (10,20) 에서 살짝 빗나가게 → 끝점에 붙어야
await clickPct(10.3, 20.3);
const sc3 = await ev(`${X}.scaleCmd`);
ok(sc3 && near(sc3.base.x, 10, 1e-9) && near(sc3.base.y, 20, 1e-9), '기준점도 그린 선 끝점에 붙음(캐드 스냅처럼)', sc3 && sc3.base);
await ev(`document.querySelector('#scaleCmdBar [data-scale="ref"]').click(); true`);
ok((await ev(`document.getElementById('scaleCmdBar').textContent`)).includes('첫 점'), '「참조…」 → 지금 길이의 첫 점');
await clickPct(10.2, 20.2); await clickPct(59.8, 19.8);
const sc4 = await ev(`${X}.scaleCmd`);
ok(sc4.step === 'refNew' && near(sc4.refLen, 0.5 * NW * 10, 1e-6), `두 점(끝점에 붙음) → 지금 길이 ${0.5 * NW * 10} 캐드`, sc4.refLen);
ok((await ev(`document.getElementById('scaleCmdBar').textContent`)).includes(String(0.5 * NW * 10)) && (await ev(`document.getElementById('scaleCmdBar').textContent`)).includes('캐드'), '  줄에 지금 길이와 단위(캐드)');
await shot('1204-scale-ref');
await typeText('6200');
ok(near((await ev(`${X}.scaleCmd`)).k, 6200 / (0.5 * NW * 10), 1e-9), '새 길이 6200 → 배율 = 6200 / 12400', (await ev(`${X}.scaleCmd`)).k);
await key('Enter', 'Enter', 0, 13);
const g5 = await geom();
const len5 = Math.hypot((g5.t1.pts[1].x - g5.t1.pts[0].x) / 100 * NW * 10, (g5.t1.pts[1].y - g5.t1.pts[0].y) / 100 * NH * 10);
ok(near(len5, 6200, 1e-6) && near(g5.t1.pts[0].x, 10, 1e-9), '적용 → 직선이 캐드 길이 6200, 기준점 쪽 끝은 제자리', len5);
await ev(`__markerDbg.undo(); true`);
// 새 길이도 두 점으로
await ev(`${X}.startScaleCmd(); true`); await clickPct(10, 20);
await ev(`document.querySelector('#scaleCmdBar [data-scale="ref"]').click(); true`);
await clickPct(10, 20); await clickPct(60, 20);
await ev(`document.querySelector('#scaleCmdBar [data-scale="newpts"]').click(); true`);
ok((await ev(`document.getElementById('scaleCmdBar').textContent`)).includes('새 길이'), '「두 점 찍기」 → 새 길이의 첫 점');
await clickPct(20, 70); await clickPct(45, 70);
const sc5 = await ev(`${X}.scaleCmd`);
ok(sc5.step === 'refNew' && near(sc5.k, 0.5, 0.01), '새 길이 두 점(25%) / 지금 길이(50%) → 배율 약 0.5', sc5.k);
ok(Number(await ev(`document.getElementById('scaleCmdNew').value`)) > 0, '  새 길이 칸에 잰 값이 들어감');
await ev(`document.querySelector('#scaleCmdBar [data-scale="cancel"]').click(); true`);
ok(JSON.stringify((await geom()).t1) === JSON.stringify(g0.t1), '취소 → 그대로');
// 기준점 없는 도면이면 단위가 「그림 px」
await ev(`(()=>{window.__cadSave=${D}.cad;${D}.cad=null;return true})()`);
await ev(`${X}.startScaleCmd(); true`); await clickPct(10, 20);
await ev(`document.querySelector('#scaleCmdBar [data-scale="ref"]').click(); true`);
await clickPct(10, 20); await clickPct(60, 20);
ok((await ev(`document.getElementById('scaleCmdBar').textContent`)).includes('그림 px') && near((await ev(`${X}.scaleCmd`)).refLen, 0.5 * NW, 1e-6), '기준점 없는 도면 : 길이를 그림 px 로', await ev(`${X}.scaleCmd.refLen`));
await ev(`${X}.cancelScaleCmd(); ${D}.cad=window.__cadSave; true`);
// 다른 도면으로 넘어가면 취소
await ev(`${X}.startScaleCmd(); true`); await clickPct(40, 50); await typeText('2');
const firstId = await ev(`${D}.id`);
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(500);
await ev(`__markerDbg.setActiveDrawing('${firstId}'); true`); await sleep(300);
ok(!(await ev(`${X}.scaleCmd`)) && (await geom()).a.lenMult === 1, '미리보기 중 다른 도면으로 → 취소, 처음 그대로');
await ev(`__markerDbg.deleteDrawing && __markerDbg.drawings.length>1 && (__markerDbg.drawings.splice(1,1), true); __markerDbg.setActiveDrawing('${firstId}'); true`); await sleep(300);

/* ================================================================== */
console.log('\n[④ 캐드로 복사 — 명령어]');
await ev(`__markerDbg.setSketchTool('pick'); __markerDbg.selectedIds=['a','c']; __markerDbg.selectedSketchIds=['t1','t2','t4','t5','t6']; __markerDbg.renderCanvas(); true`);
ok(await ev(`(async()=>await ${X}.copySelectionAsCadCommands())()`), '명령어로 복사 → 클립보드');
const cmd = await ev(`${X}.lastCadCommandText`);
const clip = await ev(`(async()=>{try{return await navigator.clipboard.readText()}catch(e){return 'ERR '+e.message}})()`);
ok(clip === cmd, '  클립보드 글 = 만든 명령어 글', clip.slice(0, 60));
fs.writeFileSync(path.join(OUT, '1204-commands.txt'), cmd);
ok(cmd.startsWith('_.UNDO\r\n_BE\r\n') && cmd.endsWith('CECOLOR\r\nBYLAYER\r\n_.UNDO\r\n_E\r\n'), '  UNDO 묶음으로 시작·끝(U 한 번에 되돌림) · 끝에 현재 색 BYLAYER', [cmd.slice(0, 20), cmd.slice(-40)]);
const R = runScript(cmd);
ok(R.err.length === 0, '  명령 순서대로 풀면 막힘 없음(묻는 순서에 맞는 답)', R.err.slice(0, 3));
ok(Object.keys(R.layers).includes('결함_수직부재') && Object.keys(R.layers).includes('결함_수직부재(범위)') && Object.keys(R.layers).includes('그리기') && !Object.keys(R.layers).includes('결함_수평부재'),
  '  고른 마킹의 층만(안 고른 수평부재 b 없음)', R.layers);
ok(R.layers['결함_수직부재'] === 1, '  층 색 = 계열 색(빨강 1)', R.layers);
// 같은 고른 것의 DXF 와 도형 비교
const dx = await ev(`(()=>{const r=${X}.buildSelectionCad('dxf');const p=Cad.parseDxf(r.W.toBytes().buffer);return {prims:p.prims.map(q=>({k:q.k,layer:q.layer,pts:q.pts,c:q.c,r:q.r,p:q.p,text:q.text,h:q.h})), nm:r.nm, ns:r.ns}})()`);
ok(dx.nm === 2 && dx.ns === 5, '고른 것 : 마킹 2 · 그린 것 5', [dx.nm, dx.ns]);
const countBy = (arr, f) => arr.reduce((o, e) => { const k = f(e); o[k] = (o[k] || 0) + 1; return o; }, {});
const sTexts = R.ents.filter(e => e.type === 'TEXT').map(e => e.text).sort();
const dTexts = dx.prims.filter(p => p.k === 'text').map(p => p.text).sort();
ok(JSON.stringify(sTexts) === JSON.stringify(dTexts) && sTexts.includes('2층 계단실') && sTexts.includes('1'), '  글자 = DXF 와 같음(번호 1·3, 「2층 계단실」)', [sTexts, dTexts]);
const sCirc = R.ents.filter(e => e.type === 'CIRCLE'), dCirc = dx.prims.filter(p => p.k === 'circle');
ok(sCirc.length === dCirc.length && sCirc.every(c => dCirc.some(q => near(q.c[0], c.c[0], 1e-6) && near(q.c[1], c.c[1], 1e-6) && near(q.r, c.r, 1e-6))), '  번호 원 = DXF 와 같은 자리·크기', [sCirc, dCirc]);
// 직선 t1 : 캐드 (1000,9000)-(1000+12400, 9000), 색 1
const l1 = R.ents.find(e => e.type === 'LINE' && e.layer === '그리기' && e.color === '1');
ok(l1 && near(l1.pts[0][0], 1000, 1e-6) && near(l1.pts[0][1], 9000, 1e-6) && near(l1.pts[1][0], 1000 + 0.5 * NW * 10, 1e-6), '  빨강 직선 → LINE (1000,9000)-(13400,9000), 색 1 — 캐드 도면 제자리', l1);
const sPts = R.ents.filter(e => e.type === 'LINE' || e.type === 'PLINE').reduce((n, e) => n + e.pts.length, 0);
const dPts = dx.prims.filter(p => p.k === 'poly' && !(p.pts.length === 2 && near(p.pts[0][0], p.pts[1][0], 1e-9) && near(p.pts[0][1], p.pts[1][1], 1e-9))).reduce((n, p) => n + p.pts.length, 0);
ok(Math.abs(sPts - dPts) <= dx.prims.filter(p => p.k === 'poly' && p.closed).length * 1 + 8, `  선 꼭짓점 수 비슷(명령 ${sPts} · DXF ${dPts})`, [sPts, dPts]);
const tx = R.ents.find(e => e.type === 'TEXT' && e.text === '2층 계단실');
ok(tx && tx.just === 'MC' && tx.h > 0, '  글자 가운데 정렬(MC) · 높이 > 0', tx);
ok(R.ents.some(e => e.type === 'SOLID' && e.pts.length === 3), '  화살촉 = SOLID 세 점');
ok(cmd.includes('_.-STYLE\r\nKOREAN\r\nmalgun.ttf'), '  한글 글꼴 유형(맑은 고딕)을 만들어 씀');
ok(!/[^\S\r\n]/.test(cmd.split('\r\n').filter(l => !R.ents.some(e => e.text === l)).join('\n')), '  글자 내용 말고는 빈칸이 없음(명령줄에서 빈칸 = Enter)');
// Ctrl+Shift+C
await ev(`__markerDbg.selectedIds=['b']; __markerDbg.selectedSketchIds=[]; __markerDbg.renderCanvas(); true`);
await ev(`document.activeElement && document.activeElement.blur(); true`);
await key('C', 'KeyC', 2 | 8, 67);
const cmd2 = await ev(`${X}.lastCadCommandText`);
ok(cmd2 !== cmd && cmd2.includes('결함_수평부재') && !cmd2.includes('결함_수직부재'), 'Ctrl+Shift+C → 고른 것(b)만 바로 명령어로 복사', cmd2.slice(0, 80));
ok(runScript(cmd2).err.length === 0, '  점 인출선 끝(DONUT) 도 순서 맞음', runScript(cmd2).err);
ok(runScript(cmd2).ents.some(e => e.type === 'DONUT'), '  DONUT 있음');

/* ================================================================== */
console.log('\n[⑤ 고른 것만 DXF · .scr · 창]');
await ev(`__markerDbg.selectedIds=['a','c']; __markerDbg.selectedSketchIds=['t1','t4']; __markerDbg.renderCanvas(); true`);
const b64 = await ev(`(()=>{const r=${X}.buildSelectionCad('dxf');const b=r.W.toBytes();let s='';for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));return btoa(s)})()`);
const J = dump(b64, '1204-selection');
ok(J.errors === 0, '고른 것만 DXF : ezdxf audit 오류 0', J.error_msgs);
ok(Object.keys(J.layers).includes('결함_수직부재') && !Object.keys(J.layers).includes('결함_수평부재'), '  안 고른 마킹 층 없음', Object.keys(J.layers));
ok(J.ents.filter(e => e.type === 'TEXT' && e.layer === '그리기_글자').length === 1 && J.ents.filter(e => e.layer === '그리기' && (e.type === 'LINE' || e.type === 'POLYLINE')).length === 1, '  그린 것 : 직선 1 · 글자 1', J.ents.filter(e => e.layer.startsWith('그리기')).map(e => e.type));
const scr = await ev(`(()=>{const r=${X}.buildSelectionCad('scr');return Array.from(r.W.toBytes().slice(0,4000))})()`);
const scrBuf = Buffer.from(scr);
ok(scrBuf.includes(Buffer.from([0xb0, 0xe1, 0xc7, 0xd4])), '.scr 는 CP949(「결함」 = B0E1 C7D4) — 한국어 윈도우 캐드가 읽는 방식');
await ev(`${X}.openCadCopyModal(); true`);
ok(await ev(`${X}.isCadCopyOpen()`), '「캐드로 복사」 창');
ok((await ev(`document.getElementById('cadCopySub').textContent`)).includes('마킹 2개') && (await ev(`document.getElementById('cadCopySub').textContent`)).includes('맞춤'), '  고른 것 · 기준점 맞춤 표시');
ok(await ev(`[...document.querySelectorAll('#cadCopyBackdrop [data-cadcopy]')].every(b=>!b.disabled)`), '  세 단추 켜짐');
await shot('1204-cadcopy-modal');
await key('Escape', 'Escape', 0, 27);
ok(!(await ev(`${X}.isCadCopyOpen()`)), '  Esc 로 닫힘');
await ev(`__markerDbg.selectedIds=[]; __markerDbg.selectedSketchIds=[]; __markerDbg.renderCanvas(); ${X}.openCadCopyModal(); true`);
ok(await ev(`[...document.querySelectorAll('#cadCopyBackdrop [data-cadcopy]')].every(b=>b.disabled)`) && (await ev(`document.getElementById('cadCopySub').textContent`)).includes('고른 것이 없습니다'), '고른 것이 없으면 보내기 단추는 꺼지고 캐드 → 웹앱 안내만');
await ev(`${X}.closeCadCopyModal(); true`);
await ev(`document.getElementById('btnOpenExport').click(); true`); await sleep(200);
ok(await ev(`!!document.getElementById('btnCadSelCopyMenu')`), '내보내기 › 캐드(DXF) 에 「고른 것만 캐드로 복사」');
await ev(`document.getElementById('btnExportModalClose').click(); true`);

/* ================================================================== */
console.log('\n[⑥ 캐드 → 웹앱 : 고른 것만 DXF 를 끌어다 놓기·붙여넣기]');
// 직선 t1 을 지우고, 방금 만든 「고른 것만 DXF」를 다시 넣으면 같은 자리에 돌아와야
await ev(`(()=>{const d=${D};d.sketch=d.sketch.filter(s=>s.id!=='t1'&&s.id!=='t4');__markerDbg.renderCanvas();window.__fx=new File([Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0))],'고른것.dxf');return true})()`);
await ev(`${X3}.addDrawingFiles([window.__fx]); true`);
ok(await waitFor(`${X3}.isCadImportOpen()`), 'DXF 를 끌어다 놓으면 가져오기 창');
ok(await ev(`document.querySelector('input[name="cadImportMode"][value="overlay"]').checked`), '  기준점 있는 도면이면 「지금 도면 위에 선으로」가 기본');
const before = await ev(`${D}.sketch.length`);
await ev(`document.getElementById('btnCadImportRun').click(); true`);
ok(await waitFor(`${D}.sketch.length>${before}`), '가져오기 → 선이 들어옴');
const back = await ev(`(()=>{const d=${D};const ln=d.sketch.find(s=>s.tool==='line'&&s.pts.length===2&&Math.abs(s.pts[0].y-20)<0.01);return {ln:ln&&ln.pts, sel:__markerDbg.selectedSketchIds.length, n:d.sketch.length, tool:__markerDbg.sketchTool, txt:d.sketch.filter(s=>s.tool==='text').map(s=>s.text)}})()`);
ok(back.ln && near(back.ln[0].x, 10, 1e-6) && near(back.ln[1].x, 60, 1e-6), '  지웠던 직선이 같은 자리(10%→60%, 20%)로 돌아옴 — 제자리 왕복', back.ln);
ok(back.txt.includes('2층 계단실'), '  글자도 돌아옴', back.txt);
ok(back.sel === back.n - before && back.sel > 0, `  들어온 것 ${back.sel}개가 골라진 채(바로 옮기기·축척)`, back);
ok(await shown('selActBar'), '  작업 줄이 뜸');
await ev(`__markerDbg.undo(); true`); await sleep(150);
// 탐색기에서 복사한 DXF 파일 붙여넣기
await ev(`(()=>{const dt=new DataTransfer();dt.items.add(window.__fx);const e=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.body.dispatchEvent(e);return true})()`);
ok(await waitFor(`${X3}.isCadImportOpen()`), 'DXF 파일을 Ctrl+V(붙여넣기) → 같은 가져오기 창');
ok(await ev(`document.querySelector('input[name="cadImportMode"][value="overlay"]').checked`), '  「지금 도면 위에 선으로」 기본');
await ev(`${X3}.closeCadImport(); true`);
// 기준점 없는 도면이면 예전처럼 새 도면
await ev(`(()=>{window.__cadSave=${D}.cad;${D}.cad=null;return true})()`);
await ev(`${X3}.addDrawingFiles([window.__fx]); true`);
ok(await waitFor(`${X3}.isCadImportOpen()`) && await ev(`document.querySelector('input[name="cadImportMode"][value="new"]').checked`), '기준점 없는 도면에서는 「새 도면으로」 기본(예전 그대로)');
await ev(`${X3}.closeCadImport(); ${D}.cad=window.__cadSave; true`);

/* ================================================================== */
console.log('\n[⑦ 휴대폰 폭]');
// 실제 휴대폰처럼 : 안드로이드 UA · 터치 · 태블릿 모드 켬(휴대폰 기본)
await cdp.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
await cdp.send('Page.navigate', { url: APP }); await sleep(800);
await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','on'); true`);
await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
await ev(`Ink.saveSettings({on:false}); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(700);
await ev(`(()=>{const d=${D};d.markers=[{id:'a',uid:'a0000000',typeKey:'wall',xPct:40,yPct:40,angle:30,lenMult:1,seq:1}];
  d.sketch=[{id:'t1',tool:'line',color:'#FF0000',width:1,pts:[{x:10,y:20},{x:60,y:20}]}];return true})()`);
await ev(`__markerDbg.setSketchTool('pick'); __markerDbg.selectedIds=['a']; __markerDbg.selectedSketchIds=['t1']; __markerDbg.renderCanvas(); true`);
await sleep(300);
await shot('1204-phone-selbar');
const rb = await ev(`(()=>{const r=document.getElementById('selActBar').getBoundingClientRect();return [r.left,r.right,r.width]})()`);
ok(await shown('selActBar') && rb[0] >= 0 && rb[1] <= 390, '작업 줄이 화면 안', rb);
await ev(`${X}.startScaleCmd(); document.querySelector('#scaleCmdBar [data-scale="center"]').click(); true`);
const rs = await ev(`(()=>{const r=document.getElementById('scaleCmdBar').getBoundingClientRect();return [r.left,r.right,r.height]})()`);
ok(rs[0] >= 0 && rs[1] <= 390, '축척 줄도 화면 안(줄바꿈)', rs);
ok(await ev(`document.activeElement && document.activeElement.id!=='scaleCmdK'`), '  휴대폰에서는 자판을 저절로 띄우지 않음');
await shot('1204-phone-scale');
await ev(`${X}.cancelScaleCmd(); true`);

const exc = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
ok(exc.length === 0, '페이지 오류 없음', exc.slice(0, 3));
await cdp.send('Emulation.setUserAgentOverride', { userAgent: '' }).catch(() => {});
console.log(`\n통과 ${passes} · 실패 ${fails}`);
process.exit(fails ? 1 : 0);
