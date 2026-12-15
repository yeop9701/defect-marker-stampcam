/* 2026-12-15 2차 — 「+ 계열 추가」가 안 되던 것 · 층 구역 Shift+V
     ① 계열 추가 : 입력창 없이 바로 추가(내부 키 자동), 이름 「새 계열 N」, 그 계열이 지금 유형, 카드 이름 칸에 포커스
     ② 추가한 계열로 마킹 찍기 · 프로젝트 저장/열기에 남음
     ③ Shift+V 로 층 구역 켜고 끄기, 입력칸에서는 안 먹음
     node ../stamp-camera/tests/serve.mjs 8125 C:/Users/user/Desktop/CL
     chrome --headless=new --remote-debugging-port=9223 --user-data-dir=<빈 폴더> about:blank
     node tests/test-1215b.mjs                                                      */
import { connect } from './cdp.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE = process.env.BASE_URL || 'http://localhost:8125';
const APP = process.env.APP_URL || (BASE + '/defect-marker-stampcam/index.html');
const cdp = await connect(Number(process.env.CDP_PORT || 9223));
const ev = (s) => cdp.evaluate(s);
let fails = 0, passes = 0;
const ok = (c, m, x) => { if (c) passes++; else fails++; console.log((c ? '  OK   ' : '  FAIL ') + m + (!c && x !== undefined ? '  → ' + JSON.stringify(x) : '')); };
const D = '__markerDbg.getActiveDrawing()';
await cdp.send('Runtime.enable');
async function boot() {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP }); await sleep(800);
  await ev(`localStorage.clear(); localStorage.setItem('defectMarkerTabletMode_v1','off'); true`);
  await cdp.send('Page.navigate', { url: APP }); await sleep(1500);
  await ev(`Ink.saveSettings({on:false}); document.querySelectorAll('.app-toast,.recovery-banner').forEach(e=>e.remove()); true`);
}
async function key(k, code, mods = 0, vk) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mods, windowsVirtualKeyCode: vk });
  await sleep(150);
}
async function realClick(sel) {
  const c = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]})()`);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c[0], y: c[1] });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c[0], y: c[1], button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c[0], y: c[1], button: 'left', clickCount: 1 });
  await sleep(250);
}

console.log('\n[① 계열 추가]');
await boot();
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(600);
await ev(`window.__promptCalls=0; const _p=window.prompt; window.prompt=(...a)=>{window.__promptCalls++; return null}; true`);
await realClick('#seriesEditorToggle');
const n0 = await ev(`document.querySelectorAll('.series-edit-card').length`);
await realClick('.series-add');
const n1 = await ev(`document.querySelectorAll('.series-edit-card').length`);
ok(n1 === n0 + 1, '누르면 카드 하나 늘어남(입력창이 취소돼도)', [n0, n1]);
ok(await ev(`window.__promptCalls`) === 0, '내부 키를 묻는 입력창이 뜨지 않음');
const last = await ev(`(()=>{const c=[...document.querySelectorAll('.series-edit-card')].at(-1); const i=c.querySelector('[data-f="label"]'); return {label:i.value, focused: document.activeElement===i}})()`);
ok(last.label === '새 계열 1', '이름 「새 계열 1」', last);
ok(last.focused, '이름 칸에 바로 포커스', last);
const t = await ev(`(()=>{const ts=__markerDbg.t1215b.types(); const x=ts.at(-1); return {key:x.key, active:__markerDbg.t1215b.activeKey()===x.key, n:ts.length}})()`);
ok(/^u[0-9a-z]+$/.test(t.key), '내부 키 자동(영문 소문자·숫자)', t);
ok(t.active, '추가한 계열이 지금 유형', t);
ok(await ev(`[...document.querySelectorAll('.app-toast')].some(e=>/새 계열 1/.test(e.textContent))`), '추가했다는 알림');
await realClick('.series-add');
ok(await ev(`[...document.querySelectorAll('.series-edit-card')].at(-1).querySelector('[data-f="label"]').value`) === '새 계열 2', '두 번째는 「새 계열 2」');
// 이름 고치기 → 유형 목록에 반영
await ev(`(()=>{const i=[...document.querySelectorAll('.series-edit-card')].at(-1).querySelector('[data-f="label"]'); i.value='누수흔적'; i.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
ok(await ev(`document.body.innerText.includes('누수흔적')`), '이름 고치면 유형 목록에 보임');

console.log('\n[② 추가한 계열로 마킹 · 저장 왕복]');
const key2 = await ev(`__markerDbg.t1215b.activeKey()`);
await ev(`(()=>{const d=${D}; d.markers.push({id:'n1',uid:'n10000000',typeKey:'${key2}',xPct:40,yPct:40,angle:0,lenMult:1}); __markerDbg.renderCanvas(); __markerDbg.renderTable(); return true})()`);
const proj = await ev(`JSON.stringify(__markerDbg.t1215.buildProjectSnapshot())`);
ok(JSON.parse(proj).seriesSnapshot.some(s => s.key === key2 && s.label === '누수흔적'), '프로젝트 파일에 새 계열');
await ev(`(()=>{window.confirm=()=>true; __markerDbg.applyProjectData(JSON.parse(${JSON.stringify(proj)}),{silent:true}); return true})()`);
await sleep(1500);
ok(await ev(`__markerDbg.t1215b.types().some(x=>x.key==='${key2}' && x.label==='누수흔적')`), '다시 열어도 새 계열 있음');

console.log('\n[③ Shift+V]');
await boot();
await ev(`__markerDbg.addBlankDrawing(); true`); await sleep(600);
await key('Escape', 'Escape', 0, 27);
await key('V', 'KeyV', 8, 86);
ok(await ev(`!!__markerDbg.t1215.zoneEdit`), 'Shift+V 로 층 구역 켜짐');
await key('V', 'KeyV', 8, 86);
ok(!(await ev(`!!__markerDbg.t1215.zoneEdit`)), '다시 Shift+V 로 꺼짐');
await key('v', 'KeyV', 0, 86);
ok(!(await ev(`!!__markerDbg.t1215.zoneEdit`)), '맨 v 는 아무 일 없음');
await ev(`(()=>{const i=document.createElement('input'); i.id='__tmpIn'; document.body.appendChild(i); i.focus(); return true})()`);
await key('V', 'KeyV', 8, 86);
ok(!(await ev(`!!__markerDbg.t1215.zoneEdit`)), '입력칸에서는 Shift+V 가 글자(층 구역 안 켜짐)');
ok(await ev(`document.getElementById('btnZoneMenu').textContent.includes('Shift+V')`), '메뉴에 단축키 표시');

console.log(`\n결과 : ${passes} 통과, ${fails} 실패`);
process.exit(fails ? 1 : 0);
