// PRUEBA DEL JUEGO EN UN MOVIL: abre el juego en un telefono simulado (tactil,
// apaisado), lo maneja SOLO CON DEDOS (varios a la vez, como una persona) y
// comprueba que cada pantalla se puede usar y CERRAR sin teclado. Deja una
// captura de cada una. Navegador limpio, nunca la partida de Pablo.
//
//   node herramientas/probar-movil.cjs <carpeta-de-capturas> [ancho alto]
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');
const RAIZ = path.join(__dirname, '..');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  ({ chromium } = require('C:/Users/pablo/pw-test/node_modules/playwright'));
}
const FOTOS = process.argv[2] || path.join(require('os').tmpdir(), 'santa-movil');
const ANCHO = +process.argv[3] || 844;
const ALTO = +process.argv[4] || 390;
fs.mkdirSync(FOTOS, { recursive: true });
const vivo = () => new Promise((ok) => http.get('http://localhost:5174/', (r) => { r.resume(); ok(true); }).on('error', () => ok(false)));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let servidor = null;
  if (!(await vivo())) {
    servidor = spawn(process.execPath, [path.join(RAIZ, 'serve.js')], { cwd: RAIZ, stdio: 'ignore' });
    await espera(1500);
  }
  const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({
    viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  });
  const p = await ctx.newPage();
  let bytes = 0;
  p.on('response', async (r) => { try { bytes += (await r.body()).length; } catch { /* vacia */ } });
  const cdp = await ctx.newCDPSession(p);
  const errores = [];
  p.on('pageerror', (e) => errores.push(String(e.stack || e).slice(0, 400)));
  p.on('console', (m) => { if (m.type() === 'error') errores.push('consola: ' + m.text().slice(0, 300)); });

  let malas = 0;
  let n = 0;
  const ok = (que, bien, extra = '') => { if (!bien) malas++; console.log(`${bien ? 'OK ' : 'MAL'} ${que} ${extra}`); };
  const foto = (nombre) => p.screenshot({ path: path.join(FOTOS, `${String(++n).padStart(2, '0')}-${nombre}.png`) });

  // ---- dedos ----
  const dedos = new Map();
  const mandar = (type) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: [...dedos].map(([id, q]) => ({ id, x: q.x, y: q.y })),
  });
  const baja = async (id, x, y) => { dedos.set(id, { x, y }); await mandar('touchStart'); };
  const mueve = async (id, x, y) => { dedos.set(id, { x, y }); await mandar('touchMove'); };
  // OJO: en touchEnd van los dedos que SE LEVANTAN, no los que se quedan
  const sube = async (id) => {
    const q = dedos.get(id); dedos.delete(id);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: q ? [{ id, x: q.x, y: q.y }] : [] });
  };
  const centroDe = (texto) => p.evaluate((t) => {
    const el = [...document.querySelectorAll('#tactil button')].find((q) => q.textContent === t && q.offsetParent !== null);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    return { x, y, w: r.width, h: r.height, alcanzable: el.contains(document.elementFromPoint(x, y)) };
  }, texto);
  const toca = async (x, y, ms = 60) => { await baja(1, x, y); await espera(ms); await sube(1); await espera(260); };
  const boton = async (texto, ms) => {
    const c = await centroDe(texto);
    if (!c) { ok(`boton ${texto}`, false, '(no esta)'); return false; }
    if (!c.alcanzable) ok(`boton ${texto}`, false, '(tapado por otra cosa)');
    await toca(c.x, c.y, ms);
    return true;
  };
  const botones = () => p.evaluate(() => [...document.querySelectorAll('#tactil button')].filter((q) => q.offsetParent !== null).map((q) => q.textContent));
  // de coordenadas del juego (1280x720) a la pantalla del telefono
  const enJuego = (x, y) => p.evaluate(([gx, gy]) => {
    const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: r.x + (gx / 1280) * r.width, y: r.y + (gy / 720) * r.height };
  }, [x, y]);
  // donde cae en la pantalla un objeto de una escena, con el zoom de su camara
  const objeto = (escena, expr) => p.evaluate(([k, e]) => {
    const s = window.SantaPerdida.game.scene.getScene(k);
    const o = new Function('s', `return ${e}`)(s);
    const cam = s.cameras.main;
    const m = cam.matrix.transformPoint(o.x - cam.scrollX, o.y - cam.scrollY);
    const r = document.querySelector('canvas').getBoundingClientRect();
    return { x: r.x + (m.x / 1280) * r.width, y: r.y + (m.y / 720) * r.height };
  }, [escena, expr]);
  const tocaObjeto = async (escena, expr) => { const q = await objeto(escena, expr); await toca(q.x, q.y); };
  const ver = (f, a) => p.evaluate(f, a);
  const activas = () => ver(() => window.SantaPerdida.game.scene.getScenes(true).map((s) => s.scene.key));
  const sigue = async (f, ms = 8000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { if (await ver(f)) return true; await espera(120); }
    return false;
  };

  await p.goto('http://localhost:5174/?movil=' + Date.now());
  ok('arranca el menu', await sigue(() => window.SantaPerdida && window.SantaPerdida.game.scene.isActive('MenuScene'), 25000));
  await espera(900);
  await foto('menu');

  // ---- menu, controles, cuenta, ranuras, prologo ----
  await tocaObjeto('MenuScene', "s.items[s.opciones.findIndex((o) => /CONTROLES/i.test(o.label))]");
  ok('menu: se abre CONTROLES al tocarlo', await ver(() => !!window.SantaPerdida.game.scene.getScene('MenuScene').panel));
  await foto('menu-controles');
  let q = await enJuego(640, 360);
  await toca(q.x, q.y);
  ok('menu: tocar el panel lo cierra', await ver(() => !window.SantaPerdida.game.scene.getScene('MenuScene').panel));

  await tocaObjeto('MenuScene', "s.items[s.opciones.findIndex((o) => o.id === 'cuenta')]");
  await espera(400);
  const cuenta = await ver(() => {
    const c = document.querySelector('#cuenta-caja');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { arriba: r.top, abajo: r.bottom, alto: window.innerHeight, desliza: c.scrollHeight > c.clientHeight + 1 };
  });
  ok('la cuenta cabe en la pantalla', !!cuenta && cuenta.arriba >= 0 && cuenta.abajo <= cuenta.alto, JSON.stringify(cuenta));
  await foto('cuenta');
  await ver(async () => { (await import('/src/core/AccountUI.js')).AccountUI.cerrar(); });
  await espera(250);

  await tocaObjeto('MenuScene', 's.items[0]');
  ok('menu: se entra en las ranuras', await sigue(() => window.SantaPerdida.game.scene.isActive('SlotsScene')));
  await espera(400);
  await tocaObjeto('SlotsScene', 's.filas[1].marco');
  ok('ranuras: tocar marca, no entra', await ver(() => { const s = window.SantaPerdida.game.scene.getScene('SlotsScene'); return s.scene.isActive() && s.indice === 1; }));
  await foto('ranuras');
  await boton('EMPEZAR AQUI');
  ok('empieza el prologo', await sigue(() => window.SantaPerdida.game.scene.isActive('CinematicaScene'), 20000));
  await espera(1500);
  await foto('prologo');
  const antes = await ver(() => window.SantaPerdida.game.scene.getScene('CinematicaScene').indice);
  q = await enJuego(640, 300);
  await toca(q.x, q.y); await toca(q.x, q.y);
  ok('tocar pasa el dialogo', (await ver(() => window.SantaPerdida.game.scene.getScene('CinematicaScene').indice)) > antes);
  await boton('SALTAR');
  ok('SALTAR acaba el prologo', await sigue(() => !window.SantaPerdida.game.scene.isActive('CinematicaScene') && window.SantaPerdida.game.scene.isActive('CityScene')));
  await espera(1500);
  await foto('calle');

  // ---- a pie ----
  const pos = () => ver(() => { const c = window.SantaPerdida.game.scene.getScene('CityScene'); return { x: c.player.x, y: c.player.y, corre: c.player.running, a: c.player.angle }; });
  // se busca hacia donde hay sitio libre
  const rumbo = await ver(() => {
    const c = window.SantaPerdida.game.scene.getScene('CityScene');
    let mejor = 0; let dist = 0;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2; let d = 0;
      while (d < 400 && !c.map.isSolidBox(c.player.x + Math.cos(a) * d, c.player.y + Math.sin(a) * d, 10, 10)) d += 8;
      if (d > dist) { dist = d; mejor = a; }
    }
    return mejor;
  });
  const u = Math.min(Math.min(ANCHO, ALTO) / 100, 5.2);   // igual que Tactil.colocar
  const pal = { x: 40 * u, y: ALTO - 30 * u };
  const p0 = await pos();
  await baja(1, pal.x, pal.y);
  await mueve(1, pal.x + Math.cos(rumbo) * 10 * u, pal.y + Math.sin(rumbo) * 10 * u);
  await espera(700);
  const p1 = await pos();
  ok('la palanca anda', Math.hypot(p1.x - p0.x, p1.y - p0.y) > 25 && !p1.corre, `${Math.round(Math.hypot(p1.x - p0.x, p1.y - p0.y))} px`);
  const desvio = Math.abs(Math.atan2(Math.sin(Math.atan2(p1.y - p0.y, p1.x - p0.x) - rumbo), Math.cos(Math.atan2(p1.y - p0.y, p1.x - p0.x) - rumbo)));
  ok('y en la direccion exacta del dedo', desvio < 0.2, `${desvio.toFixed(2)} rad`);
  await mueve(1, pal.x + Math.cos(rumbo) * 22 * u, pal.y + Math.sin(rumbo) * 22 * u);
  await espera(350);
  ok('empujando hasta el borde corre', (await pos()).corre);
  // con el otro dedo, pegar a la vez
  const pegar = await centroDe('PEGAR');
  ok('esta el boton PEGAR', !!pegar && pegar.alcanzable);
  await ver(() => {
    const c = window.SantaPerdida.game.scene.getScene('CityScene');
    window.__golpes = [];
    const antes = c.combat.golpear.bind(c.combat);
    c.combat.golpear = (...q) => { const paso = c.combat.serie % 3; const r = antes(...q); window.__golpes.push([paso + 1, Math.round(performance.now())]); return r; };
  });
  const pasos = [];
  for (let i = 0; i < 3; i++) {
    await baja(2, pegar.x, pegar.y); await espera(70); await sube(2); await espera(430);
  }
  await espera(300);
  pasos.push(...await ver(() => window.__golpes));
  ok('corre y pega a la vez, y la serie avanza 1, 2, remate', pasos.map((q) => q[0]).join('') === '123', JSON.stringify(pasos));
  await foto('corriendo');
  await sube(1);
  await espera(200);
  const quieto0 = await pos(); await espera(300); const quieto1 = await pos();
  ok('al soltar se para', Math.hypot(quieto1.x - quieto0.x, quieto1.y - quieto0.y) < 2);

  // ---- tres puntos, mapa, progreso, mercado, pausa ----
  await boton('...');
  await foto('tres-puntos');
  await boton('PROGRESO');
  ok('PROGRESO', await sigue(() => window.SantaPerdida.game.scene.isActive('ProgresoScene')));
  await espera(300); await foto('progreso'); await boton('CERRAR');
  ok('  se cierra', await sigue(() => window.SantaPerdida.game.scene.isActive('CityScene')));
  await espera(250);
  await boton('...'); await boton('MERCADO');
  ok('MERCADO', await sigue(() => window.SantaPerdida.game.scene.isActive('MercadoScene')));
  await espera(300); await foto('mercado'); await boton('CERRAR');
  ok('  se cierra', await sigue(() => window.SantaPerdida.game.scene.isActive('CityScene')));
  await espera(250);
  await tocaObjeto('UIScene', '({ x: s.mapX + 70, y: s.mapY + 70 })');
  ok('tocar el minimapa abre el mapa', await sigue(() => window.SantaPerdida.game.scene.isActive('MapaScene')));
  await espera(300); await foto('mapa'); await boton('CERRAR');
  ok('  se cierra', await sigue(() => window.SantaPerdida.game.scene.isActive('CityScene')));
  await espera(250);
  await boton('II');
  ok('PAUSA', await sigue(() => window.SantaPerdida.game.scene.isActive('PauseScene')));
  await espera(300); await foto('pausa');
  await tocaObjeto('PauseScene', 's.items[6]'); await espera(200); await foto('pausa-controles');
  await boton('CERRAR');
  await tocaObjeto('PauseScene', 's.items[4]'); await espera(200); await foto('pausa-estadisticas');
  await boton('CERRAR');
  await tocaObjeto('PauseScene', 's.items[5]');
  ok('PERSONAJES', await sigue(() => window.SantaPerdida.game.scene.isActive('PersonajesScene')));
  await espera(300); await foto('personajes'); await boton('VOLVER');
  await sigue(() => window.SantaPerdida.game.scene.isActive('PauseScene')); await espera(250);
  await boton('SEGUIR');
  ok('  se sigue jugando', await sigue(() => window.SantaPerdida.game.scene.isActive('CityScene')));

  // ---- al volante ----
  await ver(async () => {
    const c = window.SantaPerdida.game.scene.getScene('CityScene');
    const { GameState } = await import('/src/core/GameState.js');
    GameState.darArma('pistola', 60);
    GameState.armaActual = 'pistola';
    GameState.money = 20000;
    // uno con sitio por delante, que si no acelera contra una pared
    const libre = (q) => { for (let d = 30; d < 420; d += 12) if (c.map.isSolidPoint(q.x + Math.cos(q.angle) * d, q.y + Math.sin(q.angle) * d)) return false; return true; };
    const v = c.vehicles.filter((q) => !q.ai && !q.police && !q.occupied && libre(q))
      .sort((a, z) => Math.hypot(a.x - c.player.x, a.y - c.player.y) - Math.hypot(z.x - c.player.x, z.y - c.player.y))[0];
    window.__v = v;
    c.enterVehicle(v);
  });
  await espera(900);
  const delCoche = await botones();
  ok('en el coche salen sus botones', ['GAS', 'FRENO', 'F. MANO'].every((t) => delCoche.includes(t)), delCoche.join(' '));
  const gas = await centroDe('GAS');
  await baja(2, gas.x, gas.y); await espera(1100);
  const v1 = await ver(() => ({ v: window.__v.speed, a: window.__v.angle }));
  ok('GAS acelera', v1.v > 40, `${Math.round(v1.v)} ${await ver(() => { const c = window.SantaPerdida.game.scene.getScene('CityScene'); return JSON.stringify({ w: c.keys.up.isDown, gas: window.__v.gasolina, hp: window.__v.hp, k: window.__v.key, fps: Math.round(window.SantaPerdida.game.loop.actualFps) }); })}`);
  await baja(1, 45 * u, ALTO - 25 * u); await espera(500);
  await foto('coche');
  const v2 = await ver(() => ({ v: window.__v.speed, a: window.__v.angle, d: window.SantaPerdida.game.scene.getScene('CityScene').keys.right.isDown }));
  ok('girar a la vez que el gas', v2.d && Math.abs(v2.a - v1.a) > 0.03, `${v1.a.toFixed(2)} -> ${v2.a.toFixed(2)}`);
  await sube(1); await sube(2);
  const freno = await centroDe('FRENO');
  await baja(2, freno.x, freno.y); await espera(700); await sube(2);
  await ver(() => { window.__v.vx = 0; window.__v.vy = 0; });
  const disp = await centroDe('DISPARAR');
  if (disp) {
    const bal = () => ver(async () => (await import('/src/core/GameState.js')).GameState.municion?.pistola ?? null);
    const b0 = await bal();
    await baja(1, disp.x, disp.y); await espera(1300); await sube(1);
    const b1 = await bal();
    ok('disparar desde el coche, manteniendo', b0 === null || b1 < b0 - 1, `${b0} -> ${b1}`);
  } else ok('hay boton de DISPARAR en el coche', false);
  await ver(() => { window.__v.vx = 0; window.__v.vy = 0; });
  await boton('BAJAR');
  ok('BAJAR', await sigue(() => !window.SantaPerdida.game.scene.getScene('CityScene').drivingVehicle));

  // ---- interiores, uno a uno: se ven y se puede SALIR ----
  await ver(async () => {
    const { GameState } = await import('/src/core/GameState.js');
    GameState.wanted = 0; GameState.health = 100;
  });
  const abrir = async (clave, datos) => {
    await ver(([k, d]) => {
      const g = window.SantaPerdida.game; const c = g.scene.getScene('CityScene');
      c.scene.pause(); c.scene.pause('UIScene');
      let dd = d || {};
      if (d && d.local) dd = { local: c.locales.locales.find((l) => l.cfg.clave === d.local) };
      if (d && d.piso) dd = { sitio: c.pisos.pisos ? c.pisos.pisos[0] : undefined };
      c.scene.setVisible(false); c.scene.setVisible(false, 'UIScene');
      g.scene.start(k, dd);
    }, [clave, datos]);
    const r = await sigue(new Function(`return window.SantaPerdida.game.scene.isActive('${clave}')`));
    await espera(900);
    return r;
  };
  for (const [clave, datos, nombre] of [
    ['ClubScene', null, 'club'], ['LocalScene', { local: 'tienda24' }, 'tienda'], ['LocalScene', { local: 'hospital' }, 'hospital'],
    ['CasinoScene', null, 'casino'], ['HideoutScene', null, 'escondite'],
    ['GimnasioScene', null, 'gimnasio'], ['ConcesionarioScene', null, 'concesionario'],
  ]) {
    ok(`${nombre}: abre`, await abrir(clave, datos));
    const a = await ver((k) => { const s = window.SantaPerdida.game.scene.getScene(k); return { x: s.px, y: s.py }; }, clave);
    await baja(1, pal.x, pal.y); await mueve(1, pal.x, pal.y - 12 * u); await espera(420);
    const z = await ver((k) => { const s = window.SantaPerdida.game.scene.getScene(k); return { x: s.px, y: s.py }; }, clave);
    await sube(1);
    ok(`${nombre}: la palanca anda`, Math.hypot(z.x - a.x, z.y - a.y) > 8, `${Math.round(Math.hypot(z.x - a.x, z.y - a.y))} px`);
    await foto(nombre);

    if (clave === 'GimnasioScene') {
      for (const m of ['pesas', 'cinta', 'saco']) {
        await ver((k) => { const s = window.SantaPerdida.game.scene.getScene('GimnasioScene'); s.empezar({ clave: k, x: s.sala.x + 200, y: s.sala.y + 200 }); }, m);
        await espera(350);
        if (m === 'cinta') {
          const i = await centroDe('IZQ'); const d = await centroDe('DER');
          for (let k = 0; k < 8; k++) { const c = k % 2 ? d : i; await baja(1, c.x, c.y); await espera(45); await sube(1); await espera(45); }
          ok('gimnasio: la cinta sube de ritmo con los dos botones', await ver(() => window.SantaPerdida.game.scene.getScene('GimnasioScene').juego.ritmo > 0.3));
        } else await boton('GOLPE');
        await foto(`gimnasio-${m}`);
        await boton('DEJARLO');
      }
    }
    if (clave === 'HideoutScene') {
      await ver(() => { window.SantaPerdida.game.scene.getScene('HideoutScene').abrirArmario(); });
      await espera(300); await foto('armario'); await boton('CERRAR');
      ok('armario: se cierra', await ver(() => !window.SantaPerdida.game.scene.getScene('HideoutScene').armarioAbierto));
    }
    if (clave === 'CasinoScene') {
      const juegos = await ver(() => [...new Set(window.SantaPerdida.game.scene.getScene('CasinoScene').puntos.map((q2) => q2.juego))]);
      for (const j of juegos) {
        await ver((k) => { const s = window.SantaPerdida.game.scene.getScene('CasinoScene'); s.abrirMesa(s.puntos.find((q2) => q2.juego === k)); }, j);
        await espera(350); await foto(`casino-${j}`);
        ok(`casino ${j}: LEVANTARSE`, (await boton('LEVANTARSE')) && await ver(() => !window.SantaPerdida.game.scene.getScene('CasinoScene').mesa));
        await espera(200);
      }
    }
    if ((await botones()).includes('SALIR')) await boton('SALIR');
    else {
      // se sale por la puerta, con ACCION
      await ver((k) => { const s = window.SantaPerdida.game.scene.getScene(k); s.px = s.puerta.x; s.py = s.puerta.y - 14; }, clave);
      await espera(300); await boton('ACCION');
    }
    ok(`${nombre}: se sale a la calle`, await sigue(() => window.SantaPerdida.game.scene.isActive('CityScene')));
    await espera(500);
  }

  // ---- armeria y campo de tiro ----
  await ver(() => {
    const c = window.SantaPerdida.game.scene.getScene('CityScene');
    c.scene.pause(); c.scene.pause('UIScene'); c.scene.launch('ShopScene');
  });
  await espera(700); await foto('armeria');
  const i0 = await ver(() => window.SantaPerdida.game.scene.getScene('ShopScene').indice);
  await tocaObjeto('ShopScene', 's.items[2].texto');
  ok('armeria: tocar marca', (await ver(() => window.SantaPerdida.game.scene.getScene('ShopScene').indice)) === 2 && i0 !== 2);
  const d0 = await ver(async () => (await import('/src/core/GameState.js')).GameState.money);
  await boton('COMPRAR');
  ok('armeria: COMPRAR cobra', (await ver(async () => (await import('/src/core/GameState.js')).GameState.money)) < d0);
  await ver(() => { const s = window.SantaPerdida.game.scene.getScene('ShopScene'); s.scene.sleep(); s.scene.launch('TiroScene'); });
  await espera(700); await foto('tiro'); await boton('EMPEZAR'); await espera(1800);
  const di = await ver(() => { const s = window.SantaPerdida.game.scene.getScene('TiroScene'); const d = s.dianas[0]; return d ? { x: d.x ?? d.cont?.x, y: d.y ?? d.cont?.y } : null; });
  if (di && di.x) { q = await enJuego(di.x, di.y); await toca(q.x, q.y, 120); }
  await foto('tiro-jugando');
  ok('campo de tiro: tocar dispara', await ver(() => { const s = window.SantaPerdida.game.scene.getScene('TiroScene'); return s.puntos > 0 || s.agujeros.length > 0; }));
  await boton('SALIR'); await espera(300); await boton('SALIR');
  ok('armeria: se sale', await sigue(() => window.SantaPerdida.game.scene.isActive('CityScene')));

  // ---- una decision de la historia ----
  await ver(async () => {
    const { CINEMATICAS } = await import('/src/config/cinematicas.js');
    const c = window.SantaPerdida.game.scene.getScene('CityScene');
    const plano = Object.values(CINEMATICAS).flat().find((z) => z.opciones && !z.solo);
    c.verCinematica([plano]);
  });
  await espera(900);
  q = await enJuego(640, 600); await toca(q.x, q.y); await espera(300);
  await foto('decision');
  q = await enJuego(1000, 80); await toca(q.x, q.y); await toca(q.x, q.y);
  ok('decision: tocar fuera no decide', await ver(() => !!window.SantaPerdida.game.scene.getScene('CinematicaScene').eleccion));
  await tocaObjeto('CinematicaScene', '({ x: s.eleccion.filas[1].x + 60, y: s.eleccion.filas[1].y + 12 })');
  ok('decision: tocar una la marca', await ver(() => window.SantaPerdida.game.scene.getScene('CinematicaScene').eleccion.sel === 1));
  await boton('HACERLO');
  ok('decision: HACERLO la confirma', await sigue(() => !window.SantaPerdida.game.scene.isActive('CinematicaScene')));
  await espera(500);

  // ---- girar el telefono, y que te llamen ----
  await ver(() => document.fullscreenElement && document.exitFullscreen());
  await espera(400);
  await p.setViewportSize({ width: ALTO, height: ANCHO });
  await espera(500); await foto('de-pie');
  ok('de pie: pide girar y el juego espera', await ver(() => document.getElementById('girar').classList.contains('si') && !window.SantaPerdida.game.loop.running));
  await p.setViewportSize({ width: ANCHO, height: ALTO });
  await espera(600);
  ok('apaisado: sigue', await ver(() => window.SantaPerdida.game.loop.running && !document.getElementById('girar').classList.contains('si')));
  await ver(async () => { (await import('/src/core/Tactil.js')).Tactil.alEsconderse(); });
  ok('si te llaman, se queda en pausa', await sigue(() => window.SantaPerdida.game.scene.isActive('PauseScene')));

  const tex = await ver(() => {
    const t = window.SantaPerdida.game.textures.list;
    return Object.values(t).map((x) => { const s = x.source && x.source[0]; return s ? [x.key, s.width, s.height] : null; })
      .filter((x) => x && Math.max(x[1], x[2]) > 2048).map((x) => x.join(' ')).join(' | ');
  });
  console.log(`Descargado: ${(bytes / 1e6).toFixed(1)} MB. Texturas de mas de 2048 px:`, tex || 'ninguna');
  console.log('\nErrores de la pagina:', errores.length ? [...new Set(errores)].join('\n') : 'ninguno');
  console.log(malas ? `\n${malas} COMPROBACIONES MAL` : '\nTODO BIEN');
  await b.close();
  if (servidor) servidor.kill();
  process.exit(malas || errores.length ? 1 : 0);
})();
