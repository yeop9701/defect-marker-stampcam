// node tests/cad/parse-check.cjs  — cad.js 읽기를 ezdxf 정답(ref_*.json)과 비교 (브라우저 없이)
global.window = {};
require('../../cad/cad.js');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../../test-fixtures/cad');
let fails = 0;
const ok = (c, m, x)=>{ if(!c) fails++; console.log((c?'  OK   ':'  FAIL ')+m+(!c&&x!==undefined?'  → '+JSON.stringify(x):'')); };
for(const name of ['r2000_cp949','r2018_utf8','r12']){
  console.log('\n['+name+']');
  const buf = fs.readFileSync(path.join(dir, name+'.dxf'));
  const ref = JSON.parse(fs.readFileSync(path.join(dir, 'ref_'+name+'.json'), 'utf8'));
  const r = window.Cad.parseDxf(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.length));
  console.log('   encoding', r.encoding, 'version', r.version, 'counts', JSON.stringify(r.counts), 'skipped', JSON.stringify(r.skipped));
  const refLayers = Object.keys(ref.layers).filter(n=> n!=='Defpoints');
  ok(refLayers.every(n=> r.layers[n]), '층 이름(한글) 모두 읽음', Object.keys(r.layers));
  refLayers.forEach(n=>{ if(r.layers[n]) ok(r.layers[n].frozen === ref.layers[n].frozen, `  ${n} 얼림=${ref.layers[n].frozen}`); });
  const bb = window.Cad.primsBBox(r.prims);
  const e = ref.ext, f = bb.full;
  const tol = Math.max(e[2]-e[0], e[3]-e[1]) * 0.02;
  // ezdxf 범위는 글자 폭까지 포함하므로 글자 빼고 비교하면 작을 수 있다 → 2% 안팎
  ok(Math.abs(f.x0-e[0])<tol && Math.abs(f.y0-e[1])<tol*3 && Math.abs(f.x1-e[2])<tol && Math.abs(f.y1-e[3])<tol, '범위가 ezdxf 와 같음', { cad: [f.x0,f.y0,f.x1,f.y1].map(Math.round), ezdxf: e.map(Math.round) });
  const texts = r.prims.filter(p=> p.k==='text').map(p=> p.text);
  console.log('   글자:', JSON.stringify(texts));
  if(name !== 'r12'){
    ok(texts.includes('1층 평면도'), 'TEXT 한글');
    ok(texts.includes('굵게\n둘째 줄 1/2 끝'), 'MTEXT 서식 걷어냄', texts);
    ok(texts.includes('⌀100 철근'), '%%c → ⌀');
    ok(['C1','C2','C3'].every(t=> texts.includes(t)), '블록 속성(ATTRIB) 글자');
    ok(texts.some(t=> /^10000/.test(t)), '치수 글자(치수 블록)', texts);
    const mc = r.prims.find(p=> p.k==='circle' && Math.abs(p.r-300)<1e-6);
    ok(mc && Math.abs(mc.c[0]+7000)<1e-6 && Math.abs(mc.c[1]-3000)<1e-6, '거울(-Z) 원 중심 = (-7000, 3000)', mc && mc.c);
    const arcM = r.prims.filter(p=> p.k==='poly' && p.curve && p.pts.some(q=> Math.abs(q[0]+8400)<1 && Math.abs(q[1]-4000)<1));
    ok(arcM.length===1, '거울(-Z) 호 끝점 (-8400, 4000)');
    const col = r.prims.filter(p=> p.k==='poly' && p.closed && p.layer==='벽체' && p.pts.length===5);
    ok(col.length >= 4, '블록 안 층 0 도형 → 끼운 층(벽체)', col.length);
    const byblock = r.prims.filter(p=> p.k==='poly' && p.pts.length===2 && p.color==='#00ffff');
    ok(byblock.length >= 3, 'BYBLOCK 선 → 블록 색(4 하늘)', byblock.length);
    const rot45 = r.prims.find(p=> p.k==='poly' && p.closed && p.pts.length===5 && p.pts.some(q=> Math.abs(q[0]-9000)<1 && Math.abs(q[1]-(5000+400*Math.SQRT2))<1));
    ok(!!rot45, '45° 2배 블록 꼭짓점 (9000, 5565.7)');
    const fills = r.prims.filter(p=> p.k==='fill');
    ok(fills.length===3, '채우기 3개', fills.length);
    const h3 = fills.find(p=> p.rings[0].some(q=> Math.abs(q[1]-1300)<2 && Math.abs(q[0]-5300)<2));
    ok(!!h3, '시계 방향 호 모서리(ezdxf 와 같게 아래로 볼록 5300, 1300)', fills.map(f=> f.rings[0].map(q=> q.map(Math.round))).slice(2));
    if(h3){ const rg = h3.rings[0]; let jump = 0; for(let i=1;i<rg.length;i++) jump = Math.max(jump, Math.hypot(rg[i][0]-rg[i-1][0], rg[i][1]-rg[i-1][1])); ok(jump <= 601, '  고리가 끊기지 않고 이어짐(가장 긴 한 칸 ≤ 600)', jump); }
    ok(!r.prims.some(p=> p.pts && p.pts.some(q=> q[0]>99000)), '종이 공간은 뺌');
    ok(r.layers['숨김'] && r.layers['숨김'].count===1, '얼린 층 도형도 읽어 두고(끌지 고를 수 있게)');
  } else {
    ok(texts.includes('한글 글자'), 'R12 \U+ 한글 또는 cp949', texts);
  }
}
console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
process.exit(fails ? 1 : 0);
