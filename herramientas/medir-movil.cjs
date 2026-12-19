// MIDE LA FLUIDEZ EN UN "MOVIL": pantalla de telefono y procesador frenado.   node herramientas/medir-movil.cjs [freno=6] [url]
// Dice ms por cuadro de codigo, dibujadas por cuadro y que funciones gastan mas.
const http = require('http'); const path = require('path'); const { spawn } = require('child_process');
const { chromium } = require('C:/Users/pablo/pw-test/node_modules/playwright');
const FRENO = +process.argv[2] || 6; const RAIZ = path.join(__dirname, '..');
const vivo = () => new Promise((ok) => http.get('http://localhost:5174/', (r) => { r.resume(); ok(true); }).on('error', () => ok(false)));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let s = null;
  if (!(await vivo())) { s = spawn(process.execPath, [path.join(RAIZ, 'serve.js')], { cwd: RAIZ, stdio: 'ignore' }); await espera(1500); }
  const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36' });
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  p.on('pageerror', (e) => console.log('ERROR', String(e.stack).slice(0, 300)));
  await p.goto('http://localhost:5174/');
  await p.waitForFunction(() => window.SantaPerdida && window.SantaPerdida.game.scene.isActive('MenuScene'), null, { timeout: 60000 });
  await p.evaluate(() => { const g = window.SantaPerdida.game; g.scene.getScene('MenuScene').scene.start('CityScene'); });
  await p.waitForFunction(() => { const c = window.SantaPerdida.game.scene.getScene('CityScene'); return c && c.player && c.npcs; }, null, { timeout: 60000 });
  await espera(2500);
  for (let k = 0; k < 4; k++) { // fuera el prologo
    const hay = await p.evaluate(() => { const e = [...document.querySelectorAll('#tactil button')].find((q) => q.textContent === 'SALTAR' && q.offsetParent !== null); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    if (!hay) break; await p.touchscreen.tap(...hay); await espera(1500);
  }
  await espera(3000);
  console.log('escenas', await p.evaluate(() => window.SantaPerdida.game.scene.getScenes(true).map((s) => s.scene.key).join()));
  await p.evaluate(() => {
    const g = window.SantaPerdida.game; const gl = g.renderer.gl; window.__d = 0; window.__t = [];
    for (const n of ['drawArrays', 'drawElements']) { const o = gl[n].bind(gl); gl[n] = (...a) => { window.__d++; return o(...a); }; }
    const paso = g.step.bind(g); g.step = (...a) => { const t = performance.now(); paso(...a); window.__t.push(performance.now() - t); };
    g.loop.callback = g.step;
  });
  const resumen = async (pr) => {
      const dt = pr.timeDeltas; const propio = {}; const total = {}; const por = new Map(pr.nodes.map((n) => [n.id, n])); const padre = {};
      for (const n of pr.nodes) for (const h of n.children || []) padre[h] = n.id;
      const nom = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`;
      pr.samples.forEach((id, i) => { const ms = dt[i] / 1000; propio[nom(por.get(id))] = (propio[nom(por.get(id))] || 0) + ms; const ya = new Set(); for (let q = id; q; q = padre[q]) { const k = nom(por.get(q)); if (!ya.has(k)) { ya.add(k); total[k] = (total[k] || 0) + ms; } } });
      const cuadros = await p.evaluate(() => window.__t.length);
      for (const [q, o, m] of [['PROPIO', propio, 22], ['TOTAL', total, 60]]) console.log(q, Object.entries(o).sort((a, c) => c[1] - a[1]).slice(0, m).filter((e) => o === propio || !/phaser.min/.test(e[0])).map(([k, v]) => `${(v / cuadros).toFixed(2)} ${k}`).join(' | '));
  };
  const mide = async (nombre, perfil) => {
    await p.evaluate(() => { window.__d = 0; window.__t = []; window.__f0 = performance.now(); });
    if (perfil) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    await espera(3000);
    let pr = null; if (perfil) pr = (await cdp.send('Profiler.stop')).profile;
    console.log(nombre, await p.evaluate(() => { const t = window.__t.slice().sort((a, b) => a - b); const c = window.SantaPerdida.game.scene.getScene('CityScene');
      const tipos = {}; for (const o of c.children.list) { const v = o.visible ? 'ver' : 'oculto'; (tipos[o.type] ??= { ver: 0, oculto: 0 })[v]++; }
      return JSON.stringify({ fps: +(t.length / (performance.now() - window.__f0) * 1000).toFixed(1), ms: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1), p95: +t[Math.floor(t.length * 0.95)]?.toFixed(1), dibujadas: Math.round(window.__d / t.length), objetos: c.children.list.length, tipos }); }));
    if (pr) await resumen(pr);
  };
  await mide('sin freno', false);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
  await mide('freno x' + FRENO, false);
  // cruzar la ciudad a 130 km/h de los del juego: aqui salen los tirones de cargar zonas
  if (process.argv[3]) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  console.log('cruzando', JSON.stringify(await p.evaluate(async () => {
    const c = window.SantaPerdida.game.scene.getScene('CityScene'); const t = []; const malos = []; const x0 = c.player.x; const y0 = c.player.y; c.player.hp = 1e6; window.__t = [];
    let a = performance.now(); const ini = a; let vistas = 0;
    await new Promise((ok) => { const f = (q) => { const d = q - a; a = q; t.push(d); const s = (q - ini) / 1000; const v = c.children.list.filter((o) => o.type === 'RenderTexture').length;
      if (d > 40) malos.push(`${Math.round(d)}ms@${s.toFixed(1)}${v !== vistas ? ' zona nueva' : ''}`); vistas = v;
      c.player.setPosition(x0 + s * 620, y0 + Math.sin(s / 2) * 500); if (s < 10) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
    t.sort((m, n) => m - n); const w = window.__t.slice().sort((m, n) => m - n); return { fps: +(t.length / 10).toFixed(1), ms: +(w.reduce((m, n) => m + n, 0) / w.length).toFixed(1), p95: Math.round(w[Math.floor(w.length * .95)]), max: Math.round(w[w.length - 1]), malos };
  })));
  if (process.argv[3]) { await resumen((await cdp.send('Profiler.stop')).profile); await b.close(); if (s) s.kill(); return; }
  // cuanto baja el cuadro al apagar cada parte
  const quita = async (n, f) => { await p.evaluate(f); await p.evaluate(() => { window.__d = 0; window.__t = []; }); await espera(1200); console.log('sin', n, await p.evaluate(() => `${(window.__t.reduce((a, b) => a + b, 0) / window.__t.length).toFixed(1)} ms, ${Math.round(window.__d / window.__t.length)} dibujadas`)); };
  console.log('graficos', await p.evaluate(() => { const r = []; for (const k of ['CityScene', 'UIScene']) { const c = window.SantaPerdida.game.scene.getScene(k); const v = (l) => { for (const o of l) { if (o.list) v(o.list); if (o.type === 'Graphics' && o.visible) r.push([k, o.depth, o.zonaX, o.zonaY, o.commandBuffer.length]); } }; v(c.children.list); } return r.sort((a, b) => b[4] - a[4]).slice(0, 16).map((q) => q.join(':')).join(' '); }));
  await quita('nada', () => {});
  await quita('HUD', () => window.SantaPerdida.game.scene.getScene('UIScene').scene.setVisible(false) && 0);
  for (const k of ['Text', 'Graphics', 'Container', 'Layer', 'RenderTexture', 'TilemapLayer', 'Image']) await quita(k, new Function(`const c = window.SantaPerdida.game.scene.getScene('CityScene'); for (const o of c.children.list) if (o.type === '${k}') o.renderFlags = 0;`));
  await p.screenshot({ path: path.join(require('os').tmpdir(), 'medir-movil.png') });
  await b.close(); if (s) s.kill();
})();
