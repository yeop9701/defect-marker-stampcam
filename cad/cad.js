/* 캐드(DXF) 주고받기 — 2026-12-03
 *
 * window.Cad
 *   parseDxf(ArrayBuffer|string)  → { prims, layers, bbox, version, encoding, counts, skipped }
 *       모형 공간(model space)의 그림을 블록까지 풀어서 단순한 도형 목록(prims)으로 바꾼다.
 *       prim : { k:'poly', pts:[[x,y]…], closed, layer, color, curve }
 *              { k:'circle', c:[x,y], r, layer, color }
 *              { k:'text', p:[x,y], h, rot(도), text, ha:'left|center|right', va:'baseline|bottom|middle|top', wf, layer, color }
 *              { k:'fill', rings:[[[x,y]…]…], solid, layer, color }
 *       좌표는 캐드 좌표 그대로(X 오른쪽, Y 위쪽). color 는 '#rrggbb'.
 *   renderPrims(ctx, prims, view, opts)  — 캔버스에 그린다. view = { x0, y1, s, ox, oy } (px = ox+(X-x0)*s, py = oy+(y1-Y)*s)
 *   primsBBox(prims, filterFn)   — 범위 { x0,y0,x1,y1 } (멀리 떨어진 몇 개 때문에 그림이 쪼그라들지 않게 trimmed 도 같이)
 *   makeSim(p1,p2,P1,P2)          — 그림 px(아래로 +y) 두 점 ↔ 캐드 좌표 두 점으로 닮음 변환(이동·회전·배율)
 *   DxfWriter                     — R12(AC1009) 글자 DXF 쓰기. 한글은 \U+XXXX 로 적어 어떤 캐드·어떤 언어 설정에서도 같게 읽힌다.
 *   aciToHex(i) / hexToAci(hex)
 *
 * DWG 는 읽지 못한다(공개 규격이 아니다) — 캐드에서 「다른 이름으로 저장 → DXF」 로 바꿔 넣는다.
 */
(function(){
  'use strict';

  // ---------- 색(ACI 256) ----------
  const ACI_HEX = ('000000,ff0000,ffff00,00ff00,00ffff,0000ff,ff00ff,ffffff,808080,c0c0c0,ff0000,ff7f7f,a50000,a55252,7f0000,7f3f3f,4c0000,4c2626,260000,261313,ff3f00,ff9f7f,a52900,a56752,7f1f00,7f4f3f,4c1300,4c2f26,260900,261713,ff7f00,ffbf7f,a55200,a57c52,7f3f00,7f5f3f,4c2600,4c3926,261300,261c13,ffbf00,ffdf7f,a57c00,a59152,7f5f00,7f6f3f,4c3900,4c4226,261c00,262113,ffff00,ffff7f,a5a500,a5a552,7f7f00,7f7f3f,4c4c00,4c4c26,262600,262613,bfff00,dfff7f,7ca500,91a552,5f7f00,6f7f3f,394c00,424c26,1c2600,212613,7fff00,bfff7f,52a500,7ca552,3f7f00,5f7f3f,264c00,394c26,132600,1c2613,3fff00,9fff7f,29a500,67a552,1f7f00,4f7f3f,134c00,2f4c26,092600,172613,00ff00,7fff7f,00a500,52a552,007f00,3f7f3f,004c00,264c26,002600,132613,00ff3f,7fff9f,00a529,52a567,007f1f,3f7f4f,004c13,264c2f,002609,135817,00ff7f,7fffbf,00a552,52a57c,007f3f,3f7f5f,004c26,264c39,002613,13581c,00ffbf,7fffdf,00a57c,52a591,007f5f,3f7f6f,004c39,264c42,00261c,135858,00ffff,7fffff,00a5a5,52a5a5,007f7f,3f7f7f,004c4c,264c4c,002626,135858,00bfff,7fdfff,007ca5,5291a5,005f7f,3f6f7f,00394c,26427e,001c26,135858,007fff,7fbfff,0052a5,527ca5,003f7f,3f5f7f,00264c,26397e,001326,131c58,003fff,7f9fff,0029a5,5267a5,001f7f,3f4f7f,00134c,262f7e,000926,131758,0000ff,7f7fff,0000a5,5252a5,00007f,3f3f7f,00004c,26267e,000026,131358,3f00ff,9f7fff,2900a5,6752a5,1f007f,4f3f7f,13004c,2f267e,090026,171358,7f00ff,bf7fff,5200a5,7c52a5,3f007f,5f3f7f,26004c,39267e,130026,1c1358,bf00ff,df7fff,7c00a5,9152a5,5f007f,6f3f7f,39004c,42264c,1c0026,581358,ff00ff,ff7fff,a500a5,a552a5,7f007f,7f3f7f,4c004c,4c264c,260026,581358,ff00bf,ff7fdf,a5007c,a55291,7f005f,7f3f6f,4c0039,4c2642,26001c,581358,ff007f,ff7fbf,a50052,a5527c,7f003f,7f3f5f,4c0026,4c2639,260013,58131c,ff003f,ff7f9f,a50029,a55267,7f001f,7f3f4f,4c0013,4c262f,260009,581317,000000,656565,666666,999999,cccccc,ffffff').split(',');
  function aciToHex(i){
    i = Math.abs(i|0);
    if(i === 7 || i === 0 || i >= 256) return '#000000';   // 7 = 바탕이 흰색이면 검정으로 보이는 색
    return '#' + ACI_HEX[i];
  }
  function hexRGB(hex){
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex||''));
    if(!m) return [0,0,0];
    const n = parseInt(m[1], 16);
    return [(n>>16)&255, (n>>8)&255, n&255];
  }
  // 앱 색 → 가장 가까운 ACI. 아주 어두운 색은 7(바탕에 따라 검정/흰색)으로 — 검정 바탕 캐드에서도 보이게.
  function hexToAci(hex){
    const [r,g,b] = hexRGB(hex);
    if(Math.max(r,g,b) < 60) return 7;
    let best = 1, bd = Infinity;
    for(let i=1;i<250;i++){
      if(i === 7) continue;
      const [R,G,B] = hexRGB(ACI_HEX[i]);
      const d = (r-R)*(r-R)*0.30 + (g-G)*(g-G)*0.59 + (b-B)*(b-B)*0.11;
      if(d < bd){ bd = d; best = i; }
    }
    return best;
  }

  // ---------- 글자 풀기 ----------
  const CODEPAGES = { ANSI_949:'euc-kr', ANSI_1361:'euc-kr', ANSI_932:'shift_jis', ANSI_936:'gbk', ANSI_950:'big5',
    ANSI_1250:'windows-1250', ANSI_1251:'windows-1251', ANSI_1252:'windows-1252', ANSI_1253:'windows-1253',
    ANSI_1254:'windows-1254', ANSI_1255:'windows-1255', ANSI_1256:'windows-1256', ANSI_1257:'windows-1257',
    ANSI_874:'windows-874', UTF8:'utf-8', 'UTF-8':'utf-8' };
  function decodeBytes(buf){
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const head = new TextDecoder('latin1').decode(u8.subarray(0, Math.min(u8.length, 60000)));
    if(/^AutoCAD Binary DXF/.test(head)) throw new Error('이진(Binary) DXF 는 읽지 못합니다 — 캐드에서 「DXF(글자)」 로 다시 저장해 주세요.');
    const ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d+)/.exec(head) || [])[1] || '';
    const cp = ((/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*([^\r\n]+)/.exec(head) || [])[1] || '').trim().toUpperCase();
    const verN = parseInt(ver.slice(2), 10) || 0;
    let enc;
    if(verN >= 1021) enc = 'utf-8';
    else enc = CODEPAGES[cp] || null;
    if(!enc){
      // 코드 페이지가 없으면 UTF-8 로 읽어 보고, 깨지면 한글(EUC-KR)로
      try{ return { text: new TextDecoder('utf-8', { fatal:true }).decode(u8), enc:'utf-8', ver }; }
      catch(e){ enc = 'euc-kr'; }
    }
    let text;
    try{ text = new TextDecoder(enc).decode(u8); }
    catch(e){ enc = 'utf-8'; text = new TextDecoder('utf-8').decode(u8); }
    return { text, enc, ver };
  }
  // \U+XXXX(유니코드)·\M+NXXXX(다바이트) — R2004 이하 DXF 의 모든 문자열에 쓰인다
  function decodeEscapes(s){
    if(s.indexOf('\\') < 0) return s;
    s = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h)=> String.fromCharCode(parseInt(h, 16)));
    s = s.replace(/\\M\+([1-5])([0-9A-Fa-f]{4})/g, (m, n, h)=>{
      const enc = { '1':'shift_jis', '2':'big5', '3':'euc-kr', '4':'euc-kr', '5':'gbk' }[n];
      try{ return new TextDecoder(enc).decode(new Uint8Array([parseInt(h.slice(0,2),16), parseInt(h.slice(2),16)])); }
      catch(e){ return ''; }
    });
    return s;
  }
  // %%c ⌀ · %%d ° · %%p ±
  function decodePercent(s){
    return s.replace(/%%([cdpCDPuUoO%]|\d{3})/g, (m, c)=>{
      const l = c.toLowerCase();
      if(l === 'c') return '⌀'; if(l === 'd') return '°'; if(l === 'p') return '±';
      if(l === 'u' || l === 'o') return '';
      if(c === '%') return '%';
      return String.fromCharCode(parseInt(c, 10));
    });
  }
  // MTEXT 서식 코드 걷어내기 → 줄 배열
  function mtextPlain(s){
    let out = '';
    for(let i=0;i<s.length;i++){
      const ch = s[i];
      if(ch === '{' || ch === '}'){ continue; }
      if(ch !== '\\'){ out += ch; continue; }
      const n = s[i+1];
      if(n === undefined) break;
      if(n === 'P' || n === 'p' && false){ out += '\n'; i++; continue; }
      if(n === 'P'){ out += '\n'; i++; continue; }
      if(n === '~'){ out += ' '; i++; continue; }
      if(n === '\\' || n === '{' || n === '}'){ out += n; i++; continue; }
      if('LlOoKkNX'.indexOf(n) >= 0){ i++; continue; }
      if(n === 'S'){ // 쌓기 \Sa^b; → a/b
        const end = s.indexOf(';', i+2);
        const body = end < 0 ? s.slice(i+2) : s.slice(i+2, end);
        out += body.replace(/[\^#]/g, '/');
        i = end < 0 ? s.length : end; continue;
      }
      if('fFHhWwQqTtAaCcp'.indexOf(n) >= 0){ // 값이 ; 까지 붙는 서식
        const end = s.indexOf(';', i+2);
        i = end < 0 ? s.length : end; continue;
      }
      i++; // 모르는 코드는 글자만 건너뜀
    }
    return out.split('\n');
  }

  // ---------- 태그 읽기 ----------
  function readTags(text){
    const lines = text.split(/\r\n|\r|\n/);
    const codes = new Int32Array(Math.ceil(lines.length/2));
    const vals = new Array(codes.length);
    let n = 0;
    for(let i=0;i+1<lines.length;i+=2){
      const c = parseInt(lines[i], 10);
      if(!isFinite(c)) continue;
      codes[n] = c; vals[n] = lines[i+1]; n++;
    }
    return { codes, vals, n };
  }

  // 그림 요소 하나 = { type, tags:[[code, value]…], sub:[…] }(POLYLINE 의 VERTEX, INSERT 의 ATTRIB)
  function groupEntities(T, from, to){
    const list = [];
    let cur = null;
    for(let i=from;i<to;i++){
      const c = T.codes[i], v = T.vals[i];
      if(c === 0){
        const type = v.trim();
        if(type === 'VERTEX' || type === 'ATTRIB'){
          if(cur && (cur.type === 'POLYLINE' || cur.type === 'INSERT')){ const sub = { type, tags:[] }; (cur.sub = cur.sub || []).push(sub); cur._sub = sub; continue; }
        }
        if(type === 'SEQEND'){ if(cur){ cur._sub = null; cur._seqend = true; } cur = { type:'SEQEND', tags:[] }; continue; }
        cur = { type, tags:[] };
        list.push(cur);
        continue;
      }
      if(!cur) continue;
      if(cur._sub && !cur._seqend) cur._sub.tags.push([c, v]); else cur.tags.push([c, v]);
    }
    return list;
  }

  function parseSections(T){
    const sec = {};
    let i = 0;
    while(i < T.n){
      if(T.codes[i] === 0 && T.vals[i].trim() === 'SECTION' && T.codes[i+1] === 2){
        const name = T.vals[i+1].trim();
        let j = i+2;
        while(j < T.n && !(T.codes[j] === 0 && T.vals[j].trim() === 'ENDSEC')) j++;
        sec[name] = [i+2, j];
        i = j+1; continue;
      }
      i++;
    }
    return sec;
  }

  // ---------- 좌표 변환 ----------
  // 2차원 아핀 [a,b,c,d,e,f] : X = a*x + c*y + e, Y = b*x + d*y + f
  const IDENT = [1,0,0,1,0,0];
  function mul(m, n){ // m ∘ n (n 먼저)
    return [ m[0]*n[0] + m[2]*n[1], m[1]*n[0] + m[3]*n[1],
             m[0]*n[2] + m[2]*n[3], m[1]*n[2] + m[3]*n[3],
             m[0]*n[4] + m[2]*n[5] + m[4], m[1]*n[4] + m[3]*n[5] + m[5] ];
  }
  function ap(m, x, y){ return [ m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5] ]; }
  function mScale(m){ return Math.sqrt(Math.abs(m[0]*m[3] - m[1]*m[2])) || 1; }
  function mRot(m){ return Math.atan2(m[1], m[0]) * 180 / Math.PI; }
  function mMirrored(m){ return (m[0]*m[3] - m[1]*m[2]) < 0; }
  // OCS(돌출 방향) → WCS. 평면 도면의 돌출은 거의 (0,0,±1) — (0,0,-1)은 X 를 뒤집는 것과 같다.
  // 그 밖의 방향(입체)은 임의축 알고리즘으로 X·Y 만 옮긴다.
  function ocsMatrix(ex, ey, ez){
    if(ex === undefined || (Math.abs(ex) < 1e-9 && Math.abs(ey) < 1e-9)){
      return (ez !== undefined && ez < 0) ? [-1,0,0,1,0,0] : IDENT;
    }
    const N = norm([ex, ey, ez]);
    const Ax = (Math.abs(N[0]) < 1/64 && Math.abs(N[1]) < 1/64) ? norm(cross([0,1,0], N)) : norm(cross([0,0,1], N));
    const Ay = norm(cross(N, Ax));
    return [Ax[0], Ax[1], Ay[0], Ay[1], 0, 0];
  }
  function cross(a, b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function norm(v){ const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l]; }

  // ---------- 곡선 잘게 ----------
  function arcPts(cx, cy, r, a0, a1, segPerCircle){
    // a0 → a1 반시계(도). 같으면 원 한 바퀴.
    let sweep = a1 - a0;
    while(sweep <= 0) sweep += 360;
    if(sweep > 360) sweep = 360;
    const n = Math.max(2, Math.ceil((segPerCircle || 72) * sweep / 360));
    const out = [];
    for(let i=0;i<=n;i++){
      const t = (a0 + sweep*i/n) * Math.PI/180;
      out.push([cx + r*Math.cos(t), cy + r*Math.sin(t)]);
    }
    return out;
  }
  function bulgePts(p, q, b){
    if(!b || Math.abs(b) < 1e-9) return [q];
    const th = 4*Math.atan(b);
    const dx = q[0]-p[0], dy = q[1]-p[1];
    const chord = Math.hypot(dx, dy);
    if(chord < 1e-12) return [q];
    const r = chord / (2*Math.sin(Math.abs(th)/2));
    const mx = (p[0]+q[0])/2, my = (p[1]+q[1])/2;
    const h = r*Math.cos(th/2);                    // 현 가운데 → 원 중심 거리(부호 있음)
    const sgn = b > 0 ? 1 : -1;
    const cx = mx - sgn*h*dy/chord, cy = my + sgn*h*dx/chord;
    const a0 = Math.atan2(p[1]-cy, p[0]-cx);
    const n = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI*2) * 72));
    const out = [];
    for(let i=1;i<=n;i++){
      const t = a0 + th*i/n;
      out.push([cx + Math.abs(r)*Math.cos(t), cy + Math.abs(r)*Math.sin(t)]);
    }
    out[out.length-1] = q;
    return out;
  }
  // NURBS 한 점 (de Boor)
  function nurbsPts(deg, knots, ctrl, weights, nOut){
    const n = ctrl.length;
    if(n < 2 || knots.length < n + deg + 1) return ctrl.slice();
    const w = (weights && weights.length === n) ? weights : null;
    const lo = knots[deg], hi = knots[n];
    const out = [];
    for(let s=0;s<=nOut;s++){
      let t = lo + (hi - lo) * s / nOut;
      if(s === nOut) t = hi - 1e-10*(hi-lo || 1);
      let k = deg;
      while(k < n-1 && t >= knots[k+1]) k++;
      const d = [];
      for(let j=0;j<=deg;j++){
        const P = ctrl[k-deg+j], ww = w ? w[k-deg+j] : 1;
        d.push([P[0]*ww, P[1]*ww, ww]);
      }
      for(let r=1;r<=deg;r++){
        for(let j=deg;j>=r;j--){
          const i = k-deg+j;
          const den = knots[i+deg-r+1] - knots[i];
          const a = den === 0 ? 0 : (t - knots[i]) / den;
          d[j] = [ (1-a)*d[j-1][0] + a*d[j][0], (1-a)*d[j-1][1] + a*d[j][1], (1-a)*d[j-1][2] + a*d[j][2] ];
        }
      }
      const q = d[deg];
      out.push([q[0]/q[2], q[1]/q[2]]);
    }
    return out;
  }

  // ---------- 읽기 본체 ----------
  function tagMap(tags){ // 처음 나온 값만(반복 코드는 따로 읽는다)
    const m = {};
    for(const [c, v] of tags) if(!(c in m)) m[c] = v;
    return m;
  }
  const num = (v, d)=>{ const x = parseFloat(v); return isFinite(x) ? x : (d === undefined ? 0 : d); };

  function parseDxf(input){
    let text, enc = 'utf-8', ver = '';
    if(typeof input === 'string') text = input;
    else { const r = decodeBytes(input); text = r.text; enc = r.enc; ver = r.ver; }
    if(!ver) ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d+)/.exec(text.slice(0, 60000)) || [])[1] || '';
    const verN = parseInt(String(ver).slice(2), 10) || 0;
    const esc = verN < 1021 ? decodeEscapes : (s=> s);
    const T = readTags(text);
    const S = parseSections(T);
    if(!S.ENTITIES) throw new Error('DXF 안에서 그림(ENTITIES)을 찾지 못했습니다.');

    // 층(레이어)
    const layers = {};
    if(S.TABLES){
      const ents = groupEntities(T, S.TABLES[0], S.TABLES[1]);
      ents.forEach(e=>{
        if(e.type !== 'LAYER') return;
        const m = tagMap(e.tags);
        const name = esc(String(m[2] || '0').trim());
        const ci = parseInt(m[62], 10);
        const tc = m[420] !== undefined ? parseInt(m[420], 10) : null;
        const flags = parseInt(m[70], 10) || 0;
        layers[name] = {
          name,
          color: tc !== null && isFinite(tc) ? '#' + (tc & 0xffffff).toString(16).padStart(6,'0') : aciToHex(isFinite(ci) ? Math.abs(ci) : 7),
          off: isFinite(ci) && ci < 0,
          frozen: !!(flags & 1),
          count: 0,
        };
      });
    }
    // 블록
    const blocks = {};
    if(S.BLOCKS){
      const ents = groupEntities(T, S.BLOCKS[0], S.BLOCKS[1]);
      let cur = null;
      ents.forEach(e=>{
        if(e.type === 'BLOCK'){
          const m = tagMap(e.tags);
          cur = { name: esc(String(m[2] || m[3] || '').trim()), base: [num(m[10]), num(m[20])], ents: [] };
          blocks[cur.name.toUpperCase()] = cur;
          return;
        }
        if(e.type === 'ENDBLK'){ cur = null; return; }
        if(cur) cur.ents.push(e);
      });
    }
    const prims = [];
    const skipped = {};
    const counts = {};
    const layerOf = (name)=>{
      if(!layers[name]) layers[name] = { name, color:'#000000', off:false, frozen:false, count:0 };
      return layers[name];
    };
    // ctx : { m(변환), layer(블록 안 '0' 층이 물려받을 층), color(BYBLOCK 이 물려받을 색), depth }
    function resolve(e, m, ctx){
      let layer = esc(String(m[8] !== undefined ? m[8] : '0').trim());
      if(layer === '0' && ctx.layer) layer = ctx.layer;
      const L = layerOf(layer);
      let color;
      if(m[420] !== undefined){ const tc = parseInt(m[420], 10); color = '#' + (tc & 0xffffff).toString(16).padStart(6,'0'); }
      else {
        const ci = m[62] !== undefined ? parseInt(m[62], 10) : 256;
        if(ci === 0) color = ctx.color || L.color;          // BYBLOCK
        else if(ci === 256 || !isFinite(ci)) color = (ctx.layer && layer === ctx.layer && ctx.byLayerColor) ? ctx.byLayerColor : L.color; // BYLAYER
        else color = aciToHex(Math.abs(ci));
      }
      return { layer, color };
    }
    function push(p){ prims.push(p); const L = layers[p.layer]; if(L) L.count++; }

    function emitEntity(e, X, ctx){
      const tags = e.tags;
      const m = tagMap(tags);
      if(m[67] !== undefined && parseInt(m[67], 10) === 1) return;   // 종이 공간
      const { layer, color } = resolve(e, m, ctx);
      const oc = ocsMatrix(m[210] !== undefined ? num(m[210]) : undefined, num(m[220]), m[230] !== undefined ? num(m[230]) : 1);
      const XO = mul(X, oc);
      const t = e.type;
      counts[t] = (counts[t] || 0) + 1;
      const poly = (pts, closed, curve)=>{
        if(pts.length < 2) return;
        push({ k:'poly', pts: pts.map(p=> ap(XO, p[0], p[1])), closed: !!closed, layer, color, curve: !!curve });
      };
      const polyW = (pts, closed, curve)=>{ // 이미 WCS(블록 변환만 남음)
        if(pts.length < 2) return;
        push({ k:'poly', pts: pts.map(p=> ap(X, p[0], p[1])), closed: !!closed, layer, color, curve: !!curve });
      };
      switch(t){
        case 'LINE': {
          const a = [num(m[10]), num(m[20])], b = [num(m[11]), num(m[21])];
          polyW([a, b], false);
          break;
        }
        case 'XLINE': case 'RAY': break;
        case 'LWPOLYLINE': {
          const flags = parseInt(m[70], 10) || 0;
          const vs = [];
          for(const [c, v] of tags){
            if(c === 10) vs.push({ x: num(v), y: 0, b: 0 });
            else if(c === 20 && vs.length) vs[vs.length-1].y = num(v);
            else if(c === 42 && vs.length) vs[vs.length-1].b = num(v);
          }
          const closed = !!(flags & 1);
          polylineFromVerts(vs, closed, poly);
          break;
        }
        case 'POLYLINE': {
          const flags = parseInt(m[70], 10) || 0;
          if(flags & (16 | 64)) { skipped[t+'(면)'] = (skipped[t+'(면)']||0)+1; break; }   // 메시·면은 건너뜀
          const vs = [];
          (e.sub || []).forEach(sv=>{
            const vm = tagMap(sv.tags);
            const vf = parseInt(vm[70], 10) || 0;
            if(vf & 16) return;   // 스플라인 뼈대 점
            vs.push({ x: num(vm[10]), y: num(vm[20]), b: num(vm[42]) });
          });
          const closed = !!(flags & 1);
          if(flags & 8) polyW(vs.map(v=> [v.x, v.y]).concat(closed && vs.length ? [[vs[0].x, vs[0].y]] : []), false);  // 3D 폴리선 = WCS
          else polylineFromVerts(vs, closed, poly);
          break;
        }
        case 'CIRCLE': {
          const c = [num(m[10]), num(m[20])], r = num(m[40]);
          if(!(r > 0)) break;
          const cw = ap(XO, c[0], c[1]);
          const s = mScale(XO);
          const c1 = Math.hypot(XO[0], XO[1]), c2 = Math.hypot(XO[2], XO[3]);
          if(Math.abs(c1 - c2) < 1e-6 * (c1 + c2) && Math.abs(XO[0]*XO[2] + XO[1]*XO[3]) < 1e-6 * (c1*c2 + 1e-12))
            push({ k:'circle', c: cw, r: r*s, layer, color });
          else poly(arcPts(c[0], c[1], r, 0, 360), true, true);
          break;
        }
        case 'ARC': {
          const c = [num(m[10]), num(m[20])], r = num(m[40]);
          if(!(r > 0)) break;
          poly(arcPts(c[0], c[1], r, num(m[50]), num(m[51])), false, true);
          break;
        }
        case 'ELLIPSE': {
          // 중심·장축 끝(상대)은 WCS. 돌출이 -Z 이면 짧은 축 방향이 뒤집힌다.
          const c = [num(m[10]), num(m[20])], M = [num(m[11]), num(m[21])];
          const ratio = num(m[40], 1), ez = m[230] !== undefined ? num(m[230]) : 1;
          let t0 = num(m[41], 0), t1 = num(m[42], Math.PI*2);
          const mn = [ -M[1]*ratio*(ez < 0 ? -1 : 1), M[0]*ratio*(ez < 0 ? -1 : 1) ];
          let sweep = t1 - t0; while(sweep <= 0) sweep += Math.PI*2;
          const n = Math.max(8, Math.ceil(72 * sweep / (Math.PI*2)));
          const pts = [];
          for(let i=0;i<=n;i++){ const tt = t0 + sweep*i/n; pts.push([c[0] + Math.cos(tt)*M[0] + Math.sin(tt)*mn[0], c[1] + Math.cos(tt)*M[1] + Math.sin(tt)*mn[1]]); }
          polyW(pts, sweep >= Math.PI*2 - 1e-6, true);
          break;
        }
        case 'SPLINE': {
          const deg = parseInt(m[71], 10) || 3;
          const knots = [], ctrl = [], fit = [], wts = [];
          let lastArr = null;
          for(const [c, v] of tags){
            if(c === 40) knots.push(num(v));
            else if(c === 41) wts.push(num(v));
            else if(c === 10){ ctrl.push([num(v), 0]); lastArr = ctrl; }
            else if(c === 11){ fit.push([num(v), 0]); lastArr = fit; }
            else if((c === 20 || c === 21) && lastArr && lastArr.length) lastArr[lastArr.length-1][1] = num(v);
          }
          let pts;
          if(ctrl.length >= 2) pts = nurbsPts(deg, knots, ctrl, wts.length === ctrl.length ? wts : null, Math.max(16, ctrl.length * 8));
          else pts = fit;
          polyW(pts, (parseInt(m[70], 10) || 0) & 1, true);
          break;
        }
        case 'SOLID': case 'TRACE': {
          const p = [[num(m[10]), num(m[20])], [num(m[11]), num(m[21])], [num(m[13]), num(m[23])], [num(m[12]), num(m[22])]];
          push({ k:'fill', rings: [p.map(q=> ap(XO, q[0], q[1]))], solid: true, layer, color });
          break;
        }
        case '3DFACE': {
          const p = [[num(m[10]), num(m[20])], [num(m[11]), num(m[21])], [num(m[12]), num(m[22])], [num(m[13]), num(m[23])]];
          polyW(p, true);
          break;
        }
        case 'TEXT': case 'ATTRIB': {
          if(t === 'ATTRIB' && ((parseInt(m[70], 10) || 0) & 1)) break;   // 숨은 속성
          const raw = String(m[1] || '');
          const s = decodePercent(esc(raw)).trim();
          if(!s) break;
          const ha = parseInt(m[72], 10) || 0, va = parseInt(t === 'ATTRIB' ? m[74] : m[73], 10) || 0;
          const useAlign = (ha || va) && m[11] !== undefined;
          const p0 = useAlign ? [num(m[11]), num(m[21])] : [num(m[10]), num(m[20])];
          let h = num(m[40], 1), rot = num(m[50], 0), wf = num(m[41], 1);
          let haS = ['left','center','right','left','center','left'][ha] || 'left';
          let vaS = ['baseline','bottom','middle','top'][va] || 'baseline';
          if(ha === 4){ haS = 'center'; vaS = 'middle'; }
          if((ha === 3 || ha === 5) && m[11] !== undefined){  // 맞춤·채움 : 두 점 가운데 기준
            const a = [num(m[10]), num(m[20])], b = [num(m[11]), num(m[21])];
            p0[0] = (a[0]+b[0])/2; p0[1] = (a[1]+b[1])/2; haS = 'center';
            rot = Math.atan2(b[1]-a[1], b[0]-a[0]) * 180/Math.PI;
          }
          pushText(XO, p0, h, rot, [s], haS, vaS, wf, layer, color);
          break;
        }
        case 'MTEXT': {
          let raw = '';
          for(const [c, v] of tags){ if(c === 3) raw += v; }
          raw += (m[1] || '');
          const lines = mtextPlain(decodePercent(esc(raw))).map(x=> x.replace(/\s+$/,''));
          if(!lines.some(x=> x.trim())) break;
          const h = num(m[40], 1);
          let rot = num(m[50], NaN);
          if(!isFinite(rot)) rot = m[11] !== undefined ? Math.atan2(num(m[21]), num(m[11])) * 180/Math.PI : 0;
          const att = parseInt(m[71], 10) || 1;
          const haS = ['left','center','right'][(att-1) % 3];
          const vaS = ['top','middle','bottom'][Math.floor((att-1)/3)] || 'top';
          // MTEXT 의 11(방향)은 WCS 라 블록 변환만, 글자 자리는 WCS
          pushText(X, [num(m[10]), num(m[20])], h, rot, lines, haS, vaS === 'bottom' ? 'bottom' : vaS, 1, layer, color, true);
          break;
        }
        case 'INSERT': {
          if(ctx.depth > 12) break;
          const name = esc(String(m[2] || '').trim());
          const blk = blocks[name.toUpperCase()];
          const sx = num(m[41], 1), sy = num(m[42], 1), rot = num(m[50], 0) * Math.PI/180;
          const cols = Math.max(1, parseInt(m[70], 10) || 1), rows = Math.max(1, parseInt(m[71], 10) || 1);
          const cs = num(m[44], 0), rs = num(m[45], 0);
          const ins = [num(m[10]), num(m[20])];
          if(blk){
            const cosr = Math.cos(rot), sinr = Math.sin(rot);
            for(let r=0;r<Math.min(rows, 200);r++) for(let c=0;c<Math.min(cols, 200);c++){
              // 배열 간격은 블록 회전 축을 따른다
              const ox = c*cs, oy = r*rs;
              const loc = [ cosr*sx, sinr*sx, -sinr*sy, cosr*sy,
                ins[0] + cosr*ox - sinr*oy, ins[1] + sinr*ox + cosr*oy ];
              const B = mul(loc, [1,0,0,1,-blk.base[0],-blk.base[1]]);
              const M2 = mul(XO, B);
              const sub = { layer, color, byLayerColor: layers[layer] ? layers[layer].color : null, depth: ctx.depth + 1 };
              blk.ents.forEach(be=> emitEntity(be, M2, sub));
            }
          }
          (e.sub || []).forEach(sv=>{ if(sv.type === 'ATTRIB') emitEntity({ type:'ATTRIB', tags: sv.tags }, X, ctx); });
          break;
        }
        case 'DIMENSION': {
          const name = esc(String(m[2] || '').trim());
          const blk = blocks[name.toUpperCase()];
          if(blk && ctx.depth < 12){
            const sub = { layer, color, byLayerColor: layers[layer] ? layers[layer].color : null, depth: ctx.depth + 1 };
            blk.ents.forEach(be=> emitEntity(be, X, sub));
          }
          break;
        }
        case 'LEADER': {
          const pts = [];
          for(const [c, v] of tags){ if(c === 10) pts.push([num(v), 0]); else if(c === 20 && pts.length) pts[pts.length-1][1] = num(v); }
          polyW(pts, false);
          break;
        }
        case 'HATCH': {
          const rings = hatchRings(tags);
          if(!rings.length) break;
          const solid = (parseInt(m[70], 10) || 0) === 1 || /^SOLID$/i.test(String(m[2]||'').trim());
          push({ k:'fill', rings: rings.map(rg=> rg.map(q=> ap(XO, q[0], q[1]))), solid, layer, color });
          break;
        }
        case 'POINT': case 'VIEWPORT': case 'ATTDEF': case 'WIPEOUT': case 'IMAGE': case 'OLE2FRAME': case 'MLINE': case 'MULTILEADER': case 'MLEADER': case 'REGION': case '3DSOLID': case 'BODY':
          skipped[t] = (skipped[t] || 0) + 1; break;
        default:
          skipped[t] = (skipped[t] || 0) + 1;
      }
    }
    function polylineFromVerts(vs, closed, poly){
      if(vs.length < 2) return;
      const pts = [[vs[0].x, vs[0].y]];
      let curve = false;
      const segN = closed ? vs.length : vs.length - 1;
      for(let i=0;i<segN;i++){
        const a = vs[i], b = vs[(i+1) % vs.length];
        if(a.b) curve = true;
        bulgePts([a.x, a.y], [b.x, b.y], a.b).forEach(q=> pts.push(q));
      }
      poly(pts, closed, curve);
    }
    function pushText(M, p, h, rot, lines, ha, va, wf, layer, color, isM){
      const q = ap(M, p[0], p[1]);
      const s = mScale(M);
      push({ k:'text', p: q, h: h*s, rot: rot + mRot(M), text: lines.join('\n'), lines, ha, va, wf: wf || 1, layer, color, mtext: !!isM, mirror: mMirrored(M) });
    }

    const top = groupEntities(T, S.ENTITIES[0], S.ENTITIES[1]);
    const rootCtx = { layer: null, color: null, depth: 0 };
    top.forEach(e=> emitEntity(e, IDENT, rootCtx));
    // $INSUNITS
    let insunits = 0;
    if(S.HEADER){
      for(let i=S.HEADER[0]; i<S.HEADER[1]; i++){
        if(T.codes[i] === 9 && T.vals[i].trim() === '$INSUNITS' && T.codes[i+1] === 70){ insunits = parseInt(T.vals[i+1], 10) || 0; break; }
      }
    }
    return { prims, layers, version: ver, encoding: enc, counts, skipped, insunits };
  }

  // 모서리를 고리에 이어 붙인다 — 앞 모서리 끝과 이 모서리 끝이 더 가까우면 뒤집어서(방향이 거꾸로 적힌 파일 대비)
  function joinEdge(ring, pts){
    if(ring.length && pts.length > 1){
      const L = ring[ring.length-1];
      const d0 = Math.hypot(pts[0][0]-L[0], pts[0][1]-L[1]), d1 = Math.hypot(pts[pts.length-1][0]-L[0], pts[pts.length-1][1]-L[1]);
      if(d1 < d0) pts = pts.slice().reverse();
    }
    pts.forEach(p=> ring.push(p));
  }
  // HATCH 테두리 — 폴리선 경로와 선·호·타원호 경로(스플라인 모서리는 조절점으로 어림)
  function hatchRings(tags){
    const rings = [];
    let i = 0;
    const N = tags.length;
    while(i < N && tags[i][0] !== 91) i++;
    if(i >= N) return rings;
    const nPaths = parseInt(tags[i][1], 10) || 0; i++;
    for(let pth=0; pth<nPaths && i<N; pth++){
      while(i < N && tags[i][0] !== 92) i++;
      if(i >= N) break;
      const flag = parseInt(tags[i][1], 10) || 0; i++;
      const ring = [];
      if(flag & 2){ // 폴리선
        let hasBulge = 0, nv = 0;
        while(i < N && tags[i][0] !== 10){
          if(tags[i][0] === 72) hasBulge = parseInt(tags[i][1], 10) || 0;
          if(tags[i][0] === 93) nv = parseInt(tags[i][1], 10) || 0;
          i++;
        }
        const vs = [];
        for(let k=0;k<nv && i<N;k++){
          const v = { x:0, y:0, b:0 };
          if(tags[i][0] === 10){ v.x = num(tags[i][1]); i++; }
          if(i < N && tags[i][0] === 20){ v.y = num(tags[i][1]); i++; }
          if(hasBulge && i < N && tags[i][0] === 42){ v.b = num(tags[i][1]); i++; }
          vs.push(v);
        }
        if(vs.length){
          ring.push([vs[0].x, vs[0].y]);
          for(let k=0;k<vs.length;k++){ const a = vs[k], b = vs[(k+1)%vs.length]; bulgePts([a.x,a.y],[b.x,b.y],a.b).forEach(q=> ring.push(q)); }
        }
      } else {
        let ne = 0;
        while(i < N && tags[i][0] !== 93) i++;
        if(i < N){ ne = parseInt(tags[i][1], 10) || 0; i++; }
        for(let k=0;k<ne && i<N;k++){
          while(i < N && tags[i][0] !== 72) i++;
          if(i >= N) break;
          const et = parseInt(tags[i][1], 10) || 0; i++;
          const g = {};
          const want = et === 1 ? [10,20,11,21] : et === 2 ? [10,20,40,50,51,73] : et === 3 ? [10,20,11,21,40,50,51,73] : null;
          if(want){
            for(const c of want){ if(i < N && tags[i][0] === c){ g[c] = num(tags[i][1]); i++; } }
            if(et === 1){ if(!ring.length) ring.push([g[10], g[20]]); ring.push([g[11], g[21]]); }
            else if(et === 2){
              // 시계 방향(73=0)이면 각도가 뒤집혀 적혀 있다 : -시작 → -끝 을 시계 방향으로
              const pts = g[73] === 0 ? arcPts(g[10], g[20], g[40], -g[51], -g[50]).reverse() : arcPts(g[10], g[20], g[40], g[50], g[51]);
              joinEdge(ring, pts);
            } else if(et === 3){
              const M = [g[11], g[21]], r = g[40];
              const mn = [-M[1]*r, M[0]*r];
              const cw = g[73] === 0;
              let t0 = (cw ? -g[51] : g[50])*Math.PI/180, t1 = (cw ? -g[50] : g[51])*Math.PI/180;
              let sw = t1 - t0; while(sw <= 0) sw += Math.PI*2;
              const seg = [];
              for(let s=0;s<=24;s++){ const tt = t0 + sw*s/24; seg.push([g[10] + Math.cos(tt)*M[0] + Math.sin(tt)*mn[0], g[20] + Math.cos(tt)*M[1] + Math.sin(tt)*mn[1]]); }
              joinEdge(ring, cw ? seg.reverse() : seg);
            }
          } else if(et === 4){ // 스플라인 모서리 — 조절점만
            while(i < N && tags[i][0] !== 10 && tags[i][0] !== 72 && tags[i][0] !== 92 && tags[i][0] !== 97) i++;
            while(i < N && tags[i][0] === 10){ const x = num(tags[i][1]); i++; const y = (i < N && tags[i][0] === 20) ? num(tags[i][1]) : 0; i++; ring.push([x, y]); if(i < N && tags[i][0] === 42) i++; }
          }
        }
      }
      if(ring.length >= 3) rings.push(ring);
    }
    return rings;
  }

  // ---------- 범위 ----------
  function primPoints(p, cb){
    if(p.k === 'poly') p.pts.forEach(q=> cb(q[0], q[1]));
    else if(p.k === 'circle'){ cb(p.c[0]-p.r, p.c[1]-p.r); cb(p.c[0]+p.r, p.c[1]+p.r); }
    else if(p.k === 'text'){ cb(p.p[0], p.p[1]); }
    else if(p.k === 'fill') p.rings.forEach(r=> r.forEach(q=> cb(q[0], q[1])));
  }
  // 전체 범위와, 멀리 떨어진 몇 개를 뺀 범위(1%~99% 지점 기준으로 넓게) 둘 다 돌려준다.
  function primsBBox(prims, filter){
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const cx = [], cy = [];
    prims.forEach(p=>{
      if(filter && !filter(p)) return;
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      primPoints(p, (x, y)=>{ if(x<a)a=x; if(y<b)b=y; if(x>c)c=x; if(y>d)d=y; });
      if(!isFinite(a)) return;
      if(a<x0)x0=a; if(b<y0)y0=b; if(c>x1)x1=c; if(d>y1)y1=d;
      cx.push((a+c)/2); cy.push((b+d)/2);
    });
    if(!isFinite(x0)) return null;
    const full = { x0, y0, x1, y1 };
    if(cx.length < 50) return { full, trimmed: full, outliers: 0 };
    const sx = cx.slice().sort((a,b)=>a-b), sy = cy.slice().sort((a,b)=>a-b);
    const q = (arr, f)=> arr[Math.min(arr.length-1, Math.max(0, Math.round((arr.length-1)*f)))];
    const ax0 = q(sx, 0.005), ax1 = q(sx, 0.995), ay0 = q(sy, 0.005), ay1 = q(sy, 0.995);
    const w = Math.max(ax1-ax0, 1e-9), h = Math.max(ay1-ay0, 1e-9);
    const tx0 = ax0 - w*0.15, tx1 = ax1 + w*0.15, ty0 = ay0 - h*0.15, ty1 = ay1 + h*0.15;
    // 멀리 떨어진 것이 전체 범위를 3배 넘게 키울 때만 잘라 낸다
    if((x1-x0) > 3*(tx1-tx0) || (y1-y0) > 3*(ty1-ty0)){
      let out = 0;
      for(let i=0;i<cx.length;i++) if(cx[i]<tx0||cx[i]>tx1||cy[i]<ty0||cy[i]>ty1) out++;
      // 잘라 낸 범위 안에 든 것만으로 다시 정확한 범위를 잰다
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      prims.forEach(p=>{
        if(filter && !filter(p)) return;
        let pa = Infinity, pb = Infinity, pc = -Infinity, pd = -Infinity;
        primPoints(p, (x, y)=>{ if(x<pa)pa=x; if(y<pb)pb=y; if(x>pc)pc=x; if(y>pd)pd=y; });
        const mx = (pa+pc)/2, my = (pb+pd)/2;
        if(mx<tx0||mx>tx1||my<ty0||my>ty1) return;
        if(pa<a)a=pa; if(pb<b)b=pb; if(pc>c)c=pc; if(pd>d)d=pd;
      });
      if(isFinite(a)) return { full, trimmed: { x0:a, y0:b, x1:c, y1:d }, outliers: out };
    }
    return { full, trimmed: full, outliers: 0 };
  }

  // ---------- 그리기 ----------
  // 흰 바탕에서 안 보이는 밝은 색(노랑·하늘색 등)은 같은 색상으로 어둡게
  function readableOnWhite(hex){
    const [r,g,b] = hexRGB(hex);
    const lum = (0.299*r + 0.587*g + 0.114*b) / 255;
    if(lum <= 0.62) return hex;
    const f = 0.62 / lum;
    const h = v=> Math.round(v*f).toString(16).padStart(2,'0');
    return '#' + h(r) + h(g) + h(b);
  }
  const CAD_FONT = '"Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  // 캐드의 글자 높이(대문자 높이) ↔ 캔버스 글꼴 크기(em)
  const TEXT_EM_PER_H = 1 / 0.72;
  function renderPrims(ctx, prims, view, opts){
    opts = opts || {};
    const mono = opts.mono !== false;
    const visible = opts.visible || null;
    const lw = opts.lineWidth || 1;
    const X = x=> view.ox + (x - view.x0) * view.s;
    const Y = y=> view.oy + (view.y1 - y) * view.s;
    const colorOf = (p)=> mono ? '#000000' : readableOnWhite(p.color || '#000000');
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 채움 먼저(선 밑에 깔리게)
    prims.forEach(p=>{
      if(p.k !== 'fill' || (visible && !visible.has(p.layer))) return;
      ctx.beginPath();
      p.rings.forEach(r=>{ r.forEach((q, i)=>{ if(i) ctx.lineTo(X(q[0]), Y(q[1])); else ctx.moveTo(X(q[0]), Y(q[1])); }); ctx.closePath(); });
      ctx.globalAlpha = p.solid ? (mono ? 0.55 : 0.85) : 0.14;
      ctx.fillStyle = colorOf(p);
      ctx.fill('evenodd');
      ctx.globalAlpha = 1;
    });
    prims.forEach(p=>{
      if(p.k === 'fill' || (visible && !visible.has(p.layer))) return;
      const col = colorOf(p);
      if(p.k === 'poly'){
        ctx.beginPath();
        p.pts.forEach((q, i)=>{ if(i) ctx.lineTo(X(q[0]), Y(q[1])); else ctx.moveTo(X(q[0]), Y(q[1])); });
        if(p.closed) ctx.closePath();
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
      } else if(p.k === 'circle'){
        ctx.beginPath(); ctx.arc(X(p.c[0]), Y(p.c[1]), Math.max(0.3, p.r*view.s), 0, Math.PI*2);
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
      } else if(p.k === 'text'){
        const em = p.h * TEXT_EM_PER_H * view.s;
        if(em < 2.2) return;   // 너무 작은 글자는 점으로 뭉개질 뿐
        ctx.save();
        ctx.translate(X(p.p[0]), Y(p.p[1]));
        ctx.rotate(-(p.rot||0) * Math.PI/180);
        if(p.wf && p.wf !== 1) ctx.scale(p.wf, 1);
        ctx.font = '400 ' + em + 'px ' + CAD_FONT;
        ctx.fillStyle = col;
        ctx.textAlign = p.ha === 'center' ? 'center' : p.ha === 'right' ? 'right' : 'left';
        const lines = p.lines || [p.text];
        const lh = p.h * (5/3) * view.s;
        let y0;
        if(p.mtext){
          // MTEXT : 첫 줄 위쪽이 기준(top) / 가운데 / 마지막 줄 아래
          ctx.textBaseline = 'alphabetic';
          const capPx = p.h * view.s;
          const total = (lines.length-1) * lh;
          if(p.va === 'top') y0 = capPx;
          else if(p.va === 'middle') y0 = capPx/2 - total/2;
          else y0 = -total;
        } else {
          ctx.textBaseline = p.va === 'middle' ? 'middle' : p.va === 'top' ? 'top' : p.va === 'bottom' ? 'bottom' : 'alphabetic';
          y0 = 0;
        }
        lines.forEach((ln, i)=> ctx.fillText(ln, 0, y0 + i*lh));
        ctx.restore();
      }
    });
    ctx.restore();
  }

  // ---------- 닮음 변환 (그림 px ↔ 캐드) ----------
  // 그림 px 은 y 가 아래로, 캐드는 위로 커진다. 복소수 z = x − i·y 로 보면 Z = A·z + B 한 줄이다.
  function makeSim(p1, p2, P1, P2){
    const z1 = [p1[0], -p1[1]], z2 = [p2[0], -p2[1]];
    const dz = [z2[0]-z1[0], z2[1]-z1[1]], dZ = [P2[0]-P1[0], P2[1]-P1[1]];
    const den = dz[0]*dz[0] + dz[1]*dz[1];
    if(!(den > 1e-12) || !(Math.hypot(dZ[0], dZ[1]) > 1e-12)) return null;
    const A = [ (dZ[0]*dz[0] + dZ[1]*dz[1]) / den, (dZ[1]*dz[0] - dZ[0]*dz[1]) / den ];
    const B = [ P1[0] - (A[0]*z1[0] - A[1]*z1[1]), P1[1] - (A[0]*z1[1] + A[1]*z1[0]) ];
    return simFromAB(A, B);
  }
  function simFromAB(A, B){
    const k = Math.hypot(A[0], A[1]);
    return {
      A, B, k, rotDeg: Math.atan2(A[1], A[0]) * 180/Math.PI,
      fwd(x, y){ const zx = x, zy = -y; return [A[0]*zx - A[1]*zy + B[0], A[0]*zy + A[1]*zx + B[1]]; },
      inv(X, Y){ const dx = X - B[0], dy = Y - B[1]; const den = A[0]*A[0] + A[1]*A[1];
        const zx = (dx*A[0] + dy*A[1]) / den, zy = (dy*A[0] - dx*A[1]) / den; return [zx, -zy]; },
      // 그림에서 (cos φ, sin φ) 방향(φ 는 화면 기준 시계 방향 도)이 캐드에서 몇 도인지
      angle(phiDeg){ return this.rotDeg - phiDeg; },
    };
  }

  // ---------- DXF 쓰기 (R12) ----------
  // 글자 값 정리 — 줄바꿈·제어 문자만 걷어 낸다(한글은 그대로 두고, 파일로 만들 때 toBytes 가 CP949 로 바꾼다)
  function escText(s){
    s = String(s == null ? '' : s).replace(/[\r\n]+/g, ' ');
    let out = '';
    for(const ch of s){
      const c = ch.codePointAt(0);
      if(c < 32 || c === 127) continue;
      out += c > 0xffff ? '?' : ch;
    }
    return out;
  }
  // ---------- CP949(ANSI_949) 바꾸기 ----------
  // 한국어 캐드가 R12·R2000 DXF 를 쓸 때와 같은 방식 — 층 이름·글자의 한글을 CP949 두 바이트로 적고
  // 머리에 $DWGCODEPAGE = ANSI_949 를 적는다. (\U+XXXX 로 적으면 글자는 되지만 층 이름은 풀지 않는
  // 프로그램이 있다 — ezdxf 로 확인.) 브라우저에는 CP949 로 쓰는 도구가 없어, 읽는 도구(TextDecoder)로
  // 두 바이트 조합을 모두 풀어 거꾸로 된 표를 한 번 만든다(약 2만 4천 자, 수십 ms).
  let CP949 = null;
  function cp949Table(){
    if(CP949) return CP949;
    const m = new Map();
    const pairs = [];
    for(let a=0x81; a<=0xFE; a++) for(let b=0x41; b<=0xFE; b++){
      if((b > 0x5A && b < 0x61) || (b > 0x7A && b < 0x81)) continue;
      pairs.push(a, b, 0x0A);
    }
    let parts = [];
    try{ parts = new TextDecoder('euc-kr').decode(new Uint8Array(pairs)).split('\n'); }catch(e){ parts = []; }
    let i = 0;
    for(let a=0x81; a<=0xFE; a++) for(let b=0x41; b<=0xFE; b++){
      if((b > 0x5A && b < 0x61) || (b > 0x7A && b < 0x81)) continue;
      const ch = parts[i++];
      if(ch && ch.length === 1 && ch !== '\uFFFD' && !m.has(ch)) m.set(ch, (a << 8) | b);
    }
    CP949 = m;
    return m;
  }
  // 문자열 → CP949 바이트. CP949 에 없는 글자는 \U+XXXX(캐드가 글자로 풀어 준다)
  function encodeCp949(str){
    const T = cp949Table();
    const out = [];
    for(const ch of str){
      const c = ch.codePointAt(0);
      if(c < 128){ out.push(c); continue; }
      const v = T.get(ch);
      if(v !== undefined){ out.push(v >> 8, v & 255); continue; }
      const e = '\\U+' + (c > 0xffff ? 0x3f : c).toString(16).toUpperCase().padStart(4, '0');
      for(let k=0; k<e.length; k++) out.push(e.charCodeAt(k));
    }
    return new Uint8Array(out);
  }
  const BAD_NAME = /[<>\/\\":;?*|=`,]/g;
  function cleanName(s){ return String(s||'').replace(BAD_NAME, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || '0'; }
  function fmt(v){
    if(!isFinite(v)) v = 0;
    let s = (Math.abs(v) < 1e-10 ? 0 : v).toFixed(6);
    if(s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s === '-0' ? '0' : s;
  }
  class DxfWriter {
    constructor(){ this.layers = new Map(); this.out = []; this.bb = [Infinity, Infinity, -Infinity, -Infinity]; this.layer('0', 7); }
    layer(name, aci){
      const n = cleanName(name);
      if(!this.layers.has(n)) this.layers.set(n, { name: n, aci: aci || 7 });
      return n;
    }
    _t(code, v){ this.out.push(String(code).padStart(3, ' '), typeof v === 'number' ? fmt(v) : String(v)); }
    _pt(base, x, y){ this._t(base, x); this._t(base+10, y); this._t(base+20, 0); this._grow(x, y); }
    _grow(x, y){ const b = this.bb; if(x<b[0])b[0]=x; if(y<b[1])b[1]=y; if(x>b[2])b[2]=x; if(y>b[3])b[3]=y; }
    _head(type, layer, aci){ this._t(0, type); this._t(8, cleanName(layer)); if(aci) this._t(62, aci); }
    line(layer, a, b, aci){ this._head('LINE', layer, aci); this._pt(10, a[0], a[1]); this._pt(11, b[0], b[1]); }
    // pts : [[x,y]…] (bulges : 각 점에서 다음 점까지의 볼록 정도, 없으면 직선)
    poly(layer, pts, closed, aci, opts){
      if(!pts || pts.length < 2) return;
      if(pts.length === 2 && !closed && !(opts && (opts.width || opts.bulges))){ this.line(layer, pts[0], pts[1], aci); return; }
      this._head('POLYLINE', layer, aci);
      this._t(66, 1); this._t(10, 0); this._t(20, 0); this._t(30, 0);
      this._t(70, closed ? 1 : 0);
      if(opts && opts.width){ this._t(40, opts.width); this._t(41, opts.width); }
      pts.forEach((p, i)=>{
        this._t(0, 'VERTEX'); this._t(8, cleanName(layer));
        this._pt(10, p[0], p[1]);
        if(opts && opts.bulges && opts.bulges[i]) this._t(42, opts.bulges[i]);
      });
      this._t(0, 'SEQEND'); this._t(8, cleanName(layer));
    }
    circle(layer, c, r, aci){ this._head('CIRCLE', layer, aci); this._pt(10, c[0], c[1]); this._t(40, r); this._grow(c[0]-r, c[1]-r); this._grow(c[0]+r, c[1]+r); }
    // 속이 찬 원(도넛 안지름 0)
    disk(layer, c, r, aci){
      this.poly(layer, [[c[0]-r/2, c[1]], [c[0]+r/2, c[1]]], true, aci, { width: r, bulges: [1, 1] });
      this._grow(c[0]-r, c[1]-r); this._grow(c[0]+r, c[1]+r);
    }
    // 채운 삼각형·사각형 (점 순서 a,b,c,d 는 둘레 순서로 준다)
    solid(layer, pts, aci){
      const p = pts.length === 3 ? [pts[0], pts[1], pts[2], pts[2]] : pts;
      this._head('SOLID', layer, aci);
      this._pt(10, p[0][0], p[0][1]); this._pt(11, p[1][0], p[1][1]);
      this._pt(12, p[3][0], p[3][1]); this._pt(13, p[2][0], p[2][1]);   // SOLID 는 3·4 번째 점이 엇갈린다
    }
    // ha : 0 왼쪽 1 가운데 2 오른쪽 / va : 0 기준선 1 아래 2 가운데 3 위
    text(layer, p, h, str, rotDeg, aci, ha, va, style){
      const s = escText(str); if(!s.trim()) return;
      this._head('TEXT', layer, aci);
      this._pt(10, p[0], p[1]);
      this._t(40, h);
      this._t(1, s);
      // 0° 근처의 아주 작은 음수가 360 으로 적히지 않게
      let rd = ((Number(rotDeg) || 0) % 360 + 360) % 360;
      if(rd < 1e-6 || rd > 360 - 1e-6) rd = 0;
      if(rd) this._t(50, rd);
      this._t(7, style || 'KOREAN');
      if(ha || va){ this._t(72, ha || 0); this._pt(11, p[0], p[1]); this._t(73, va || 0); }
    }
    toString(){
      const H = [];
      const t = (c, v)=> H.push(String(c).padStart(3, ' '), typeof v === 'number' ? fmt(v) : String(v));
      const bb = isFinite(this.bb[0]) ? this.bb : [0, 0, 100, 100];
      t(0,'SECTION'); t(2,'HEADER');
      t(9,'$ACADVER'); t(1,'AC1009');
      t(9,'$DWGCODEPAGE'); t(3,'ANSI_949');
      t(9,'$INSBASE'); t(10,0); t(20,0); t(30,0);
      t(9,'$EXTMIN'); t(10,bb[0]); t(20,bb[1]); t(30,0);
      t(9,'$EXTMAX'); t(10,bb[2]); t(20,bb[3]); t(30,0);
      t(9,'$LIMMIN'); t(10,bb[0]); t(20,bb[1]);
      t(9,'$LIMMAX'); t(10,bb[2]); t(20,bb[3]);
      t(9,'$TEXTSTYLE'); t(7,'KOREAN');
      t(0,'ENDSEC');
      t(0,'SECTION'); t(2,'TABLES');
      t(0,'TABLE'); t(2,'LTYPE'); t(70,1);
      t(0,'LTYPE'); t(2,'CONTINUOUS'); t(70,0); t(3,'Solid line'); t(72,65); t(73,0); t(40,0);
      t(0,'ENDTAB');
      t(0,'TABLE'); t(2,'LAYER'); t(70,this.layers.size);
      this.layers.forEach(L=>{ t(0,'LAYER'); t(2, escText(L.name)); t(70,0); t(62, L.aci); t(6,'CONTINUOUS'); });
      t(0,'ENDTAB');
      t(0,'TABLE'); t(2,'STYLE'); t(70,2);
      t(0,'STYLE'); t(2,'STANDARD'); t(70,0); t(40,0); t(41,1); t(50,0); t(71,0); t(42,2.5); t(3,'txt'); t(4,'');
      t(0,'STYLE'); t(2,'KOREAN'); t(70,0); t(40,0); t(41,1); t(50,0); t(71,0); t(42,2.5); t(3,'malgun.ttf'); t(4,'');
      t(0,'ENDTAB');
      t(0,'ENDSEC');
      t(0,'SECTION'); t(2,'BLOCKS'); t(0,'ENDSEC');
      // 층 이름 안의 한글도 \U+ 로
      const body = this.out.map((v, i)=> (i % 2 === 1 && this.out[i-1] === '  8') ? escText(v) : v);
      return H.concat(['  0','SECTION','  2','ENTITIES'], body, ['  0','ENDSEC','  0','EOF']).join('\r\n') + '\r\n';
    }
    // 파일로 내려받을 바이트(CP949)
    toBytes(){ return encodeCp949(this.toString()); }
  }

  // ---------- 오토캐드 명령어 글 (2026-12-04) ----------
  // DxfWriter 와 같은 함수 이름(layer·line·poly·circle·disk·solid·text)을 받아, 오토캐드 명령줄에 붙여넣거나
  // SCRIPT(.scr) 로 돌리면 그대로 그려지는 명령어 줄들을 만든다. 한 줄 = Enter 한 번.
  //   · 점은 모두 "_non *X,Y" — 객체 스냅을 끄고(_non) 표준 좌표계 절대값(*)으로. 동적 입력·UCS 가 켜져 있어도 제자리.
  //   · PLINE 은 처음에 폭 0 을 적는다(앞서 쓴 폴리선 폭이 남아 있으면 굵게 그려지므로).
  //   · 층 이름의 빈칸은 명령줄에서 Enter 로 읽히므로 _ 로 바꾼다.
  //   · 전체를 UNDO 묶음으로 싸서, 캐드에서 U 한 번이면 통째로 되돌아간다.
  class ScriptWriter {
    constructor(){ this.lines = []; this.layers = new Map(); this.cur = null; this.col = null; this.n = 0; this.styled = false; }
    _l(...xs){ xs.forEach(x=> String(x).split('\n').forEach(t=> this.lines.push(t))); }
    _p(p){ return '_non\n*' + fmt(p[0]) + ',' + fmt(p[1]); }
    layer(name, aci){
      const n = cleanName(name).replace(/\s+/g, '_');
      if(!this.layers.has(n)) this.layers.set(n, aci || 7);
      return n;
    }
    _use(layer, aci){
      if(this.cur !== layer){
        const c = this.layers.get(layer) || 7;
        this._l('_.-LAYER', '_M', layer, '_C', c, '', '');
        this.cur = layer;
      }
      const want = aci ? String(aci) : 'BYLAYER';
      if(this.col !== want){ this._l('CECOLOR', want); this.col = want; }
      this.n++;
    }
    line(layer, a, b, aci){ this._use(layer, aci); this._l('_.LINE', this._p(a), this._p(b), ''); }
    poly(layer, pts, closed, aci, opts){
      if(!pts || pts.length < 2) return;
      if(pts.length === 2 && !closed){ this.line(layer, pts[0], pts[1], aci); return; }
      this._use(layer, aci);
      this._l('_.PLINE', this._p(pts[0]), '_W', 0, 0);
      for(let i=1; i<pts.length; i++) this._l(this._p(pts[i]));
      this._l(closed ? '_C' : '');
    }
    circle(layer, c, r, aci){ this._use(layer, aci); this._l('_.CIRCLE', this._p(c), fmt(r)); }
    disk(layer, c, r, aci){ this._use(layer, aci); this._l('_.DONUT', 0, fmt(r*2), this._p(c), ''); }
    solid(layer, pts, aci){
      this._use(layer, aci);
      const p = pts.length === 3 ? [pts[0], pts[1], pts[2]] : [pts[0], pts[1], pts[3], pts[2]];
      this._l('_.SOLID'); p.forEach(q=> this._l(this._p(q)));
      if(p.length === 3) this._l('');
      this._l('');
    }
    text(layer, p, h, str, rotDeg, aci, ha, va){
      const s = escText(str).trim(); if(!s) return;
      if(!this.styled){
        // 한글이 ??? 로 나오지 않게 맑은 고딕 글꼴의 글자 유형을 만들어 쓴다(높이 0 = 쓸 때마다 묻기)
        this._l('_.-STYLE', 'KOREAN', 'malgun.ttf', 0, 1, 0, '_N', '_N');
        this.styled = true;
      }
      this._use(layer, aci);
      const H = ['L', 'C', 'R'][ha || 0] || 'L', V = ['', 'B', 'M', 'T'][va || 0];
      let rd = ((Number(rotDeg) || 0) % 360 + 360) % 360;
      if(rd < 1e-6 || rd > 360 - 1e-6) rd = 0;
      this._l('_.TEXT');
      if(V || H !== 'L') this._l('_J', V ? '_' + V + H : '_' + H);
      this._l(this._p(p), fmt(h), fmt(rd), s, '');
    }
    get count(){ return this.n; }
    toString(){
      if(!this.lines.length) return '';
      const head = ['_.UNDO', '_BE'];
      const tail = ['CECOLOR', 'BYLAYER', '_.UNDO', '_E'];
      // 명령 이름 앞 "_." = 영문·한글판 어디서나 원래 명령(재정의된 명령 말고)
      return head.concat(this.lines, tail).join('\r\n') + '\r\n';
    }
    // .scr 파일로 받을 바이트 — 한국어 윈도우의 캐드는 스크립트를 ANSI(CP949) 로 읽는다
    toBytes(){ return encodeCp949(this.toString()); }
  }

  window.Cad = { encodeCp949, parseDxf, renderPrims, primsBBox, makeSim, simFromAB, DxfWriter, ScriptWriter, aciToHex, hexToAci, readableOnWhite,
    decodeEscapes, mtextPlain, escText, cleanName, TEXT_EM_PER_H, CAD_FONT, arcPts, bulgePts };
})();
