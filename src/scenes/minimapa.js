// EL MINIMAPA, REDONDO COMO EN LOS GTA. Tu siempre en el centro; alrededor,
// los sitios que conoces con su icono. Lo que importa (adonde vas, quien da
// trabajo, tu casa, la policia) se queda pegado al borde cuando cae fuera,
// para saber hacia donde tirar.
import { GameState } from '../core/GameState.js';
import { TACTIL, Tactil } from '../core/Tactil.js';
import { COLORS } from '../config/balance.js';

const FONT = 'Bungee, Anton, Impact, sans-serif';

const ZOOM = 6.6;          // pixeles de minimapa por casilla (antes 4.4)
const ZOOM_TACTIL = 6;
const CASILLA = 32;

// iconos hechos por codigo (circulo de color y una letra) para lo que no
// tiene dibujo propio. Las mismas claves que usa el mapa grande.
function iconoLetra(scene, clave, color, letra) {
  if (scene.textures.exists(clave)) return clave;
  const T = 32;
  const tex = scene.textures.createCanvas(clave, T, T);
  const c = tex.getContext();
  c.fillStyle = '#05060a';
  c.beginPath(); c.arc(16, 16, 16, 0, Math.PI * 2); c.fill();
  c.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  c.beginPath(); c.arc(16, 16, 13, 0, Math.PI * 2); c.fill();
  c.font = `${letra.length > 1 ? 13 : 17}px "Arial Black", Arial, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 3;
  c.strokeStyle = '#05060a';
  c.strokeText(letra, 16, 17);
  c.fillStyle = '#f2efe6';
  c.fillText(letra, 16, 17);
  tex.refresh();
  return clave;
}

// todos los sitios fijos de la ciudad que ya conoces
function sitios(ui, city) {
  const L = [];
  const pon = (x, y, icono, color, borde = false, tam = 14) => L.push({ x, y, icono, color, borde, tam });
  const letra = (clave, color, l) => iconoLetra(ui, clave, color, l);
  if (city.hideoutDoor) pon(city.hideoutDoor.x, city.hideoutDoor.y, 'marca-casa', 0xe8b54a, true, 16);
  for (const t of city.shops ? city.shops.tiendas : []) {
    if (GameState.conoce(t.clave)) pon(t.x, t.y, 'marca-armeria', 0x7fd08a);
  }
  for (const p of city.pisos ? city.pisos.pisos : []) {
    if (!GameState.conoce(p.clave)) continue;
    pon(p.x, p.y, GameState.esDueno(p.clave) ? 'marca-casa' : 'marca-piso-venta', 0x7fa8d0);
  }
  const local = {
    hospital: ['marca-hospital'], comisaria: ['marca-comisaria'], taller: ['marca-taller'],
    comida: ['marca-comida'], gimnasio: ['marca-gimnasio'], club: ['marca-club'],
    tienda24: [letra('marca-tienda24', 0x7fd0e8, '24')], mecanico: [letra('marca-mecanico', 0xe0a050, 'M')],
    bar: [letra('marca-bar', 0xd08a5a, 'B')], gasolinera: [letra('marca-gasolinera', 0xe05a3a, 'G')],
  };
  for (const l of city.locales ? city.locales.locales : []) {
    if (GameState.conoce(l.clave)) pon(l.x, l.y, (local[l.cfg.clave] || [])[0], l.cfg.color);
  }
  for (const n of city.negocios ? city.negocios.negocios : []) {
    if (!GameState.conoce(n.clave)) continue;
    pon(n.x, n.y, n.clave === 'negocio-casino' ? 'marca-casino' : 'marca-negocio', 0x8fd694);
  }
  const con = city.concesionario && city.concesionario.puerta;
  if (con && GameState.conoce('concesionario')) pon(con.x, con.y, 'marca-concesionario', 0x7fa8d0);
  for (const d of city.mercado ? city.mercado.puntos : []) pon(d.x, d.y, 'marca-desguace', 0xc87f4a);
  for (const c of city.carreras ? city.carreras.carreras : []) pon(c.x, c.y, 'marca-carrera', 0xe8b54a);
  for (const m of city.map.cfg.landmarks || []) {
    pon((m.x + m.w / 2) * CASILLA, (m.y + m.h / 2) * CASILLA, null, 0xc8a465, false, 6);
  }
  return L;
}

export function montarMinimapa(ui) {
  const city = ui.scene.get('CityScene');
  const tam = TACTIL ? 150 : 180;
  ui.mapaTam = tam;
  ui.mapaZoom = TACTIL ? ZOOM_TACTIL : ZOOM;
  ui.mapaAncho = city.map.w * ui.mapaZoom;
  ui.mapaAlto = city.map.h * ui.mapaZoom;
  ui.mapX = TACTIL ? 14 : 16;
  // en el movil arriba a la izquierda, que abajo va la palanca
  ui.mapY = TACTIL ? 14 : ui.H - 16 - tam;
  const cx = ui.mapX + tam / 2;
  const cy = ui.mapY + tam / 2;
  const r = tam / 2;

  const fondo = ui.add.circle(cx, cy, r, 0x1a3a4e, 0.95);
  if (TACTIL) fondo.setInteractive().on('pointerdown', () => Tactil.toque('M'));

  const mundo = ui.add.container(ui.mapX, ui.mapY);
  const imagen = ui.add.image(0, 0, 'minimap').setOrigin(0, 0).setDisplaySize(ui.mapaAncho, ui.mapaAlto);
  const zona = ui.add.graphics();
  mundo.add([imagen, zona]);
  const recorte = ui.make.graphics({ add: false });
  recorte.fillStyle(0xffffff).fillCircle(cx, cy, r);
  mundo.setMask(recorte.createGeometryMask());

  // el aro y la N, por encima
  const aro = ui.add.graphics();
  aro.lineStyle(6, 0x05060a, 0.95).strokeCircle(cx, cy, r + 2);
  aro.lineStyle(2, 0xd8d3c4, 0.8).strokeCircle(cx, cy, r);
  ui.add.circle(cx, ui.mapY + 1, 9, 0x05060a, 0.95);
  ui.add.text(cx, ui.mapY + 1, 'N', { fontFamily: FONT, fontSize: '11px', color: COLORS.ink }).setOrigin(0.5);

  const flecha = ui.add.image(cx, cy, 'arrow').setDisplaySize(16, 16).setTint(0xf2efe6);
  const aviso = ui.add.text(cx, ui.mapY + tam - 30, '', {
    fontFamily: FONT, stroke: '#05060a', strokeThickness: 4, fontSize: '11px', color: '#8fc4ff',
  }).setOrigin(0.5);
  ui.add.text(ui.mapX + tam, ui.mapY - 4, TACTIL ? '' : 'M mapa', {
    fontFamily: FONT, stroke: '#05060a', strokeThickness: 3, fontSize: '12px', color: COLORS.dim,
  }).setOrigin(1, 0);

  ui.mini = { city, mundo, zona, flecha, aviso, fijos: [], vivos: [], lista: [], cuenta: 0 };
}

// saca (o reutiliza) una imagen del montón y la coloca
function poner(ui, monton, i, textura, color, tam, x, y) {
  let img = monton[i];
  if (!img) {
    img = monton[i] = ui.add.image(0, 0, 'px');
    ui.mini.mundo.add(img);
  }
  const con = !!textura && ui.textures.exists(textura);
  img.setTexture(con ? textura : 'px').setDisplaySize(con ? tam : Math.min(tam, 9), con ? tam : Math.min(tam, 9));
  if (con) img.clearTint(); else img.setTint(color);
  return img.setPosition(x, y).setVisible(true);
}

export function moverMinimapa(ui, d) {
  const M = ui.mini;
  const k = ui.mapaZoom / CASILLA;
  const r = ui.mapaTam / 2;
  const px = d.player.x * k;
  const py = d.player.y * k;
  M.mundo.setPosition(ui.mapX + r - px, ui.mapY + r - py);
  M.flecha.setRotation((d.player.angle || 0) + Math.PI / 2);

  // donde pintar algo: donde esta, o pegado al borde si hace falta verlo
  const sitio = (x, y, borde) => {
    const dx = x * k - px;
    const dy = y * k - py;
    const lejos = Math.hypot(dx, dy);
    if (lejos <= r - 8) return [x * k, y * k];
    if (!borde) return null;
    return [px + (dx / lejos) * (r - 8), py + (dy / lejos) * (r - 8)];
  };

  // la zona donde te esta buscando la policia
  M.zona.clear();
  const z = d.zonaBusca;
  if (z) {
    const azul = d.teVen ? 0xd9584a : 0x4a8fe8;
    M.zona.fillStyle(azul, 0.22).fillCircle(z.x * k, z.y * k, z.r * k);
    M.zona.lineStyle(2, azul, 0.9).strokeCircle(z.x * k, z.y * k, z.r * k);
  }
  M.aviso.setText(!z || d.teVen ? '' : d.evadiendo > 0 ? `EVADIENDO ${Math.ceil(d.evadiendo)} s` : 'SAL DEL CÍRCULO AZUL');

  // los sitios fijos se repasan dos veces por segundo (se van descubriendo)
  if (M.cuenta-- <= 0) { M.cuenta = 30; M.lista = sitios(ui, M.city); }
  let n = 0;
  for (const s of M.lista) {
    const q = sitio(s.x, s.y, s.borde);
    if (q) poner(ui, M.fijos, n++, s.icono, s.color, s.tam, q[0], q[1]).setRotation(0).setAlpha(1);
  }
  for (let i = n; i < M.fijos.length; i++) M.fijos[i].setVisible(false);

  // lo que se mueve: trabajos, adonde vas, enemigos y policia
  let v = 0;
  const vivo = (p, textura, color, tam, borde, giro = 0, alfa = 1) => {
    const q = sitio(p.x, p.y, borde);
    if (!q) return;
    const img = poner(ui, M.vivos, v++, textura, color, tam, q[0], q[1]).setRotation(giro).setAlpha(alfa);
    M.mundo.bringToTop(img);
  };
  for (const c of d.contactos || []) vivo(c, c.icono || 'marca-trabajo', c.color || 0xffffff, 15, true);
  if (d.siguiente) vivo(d.siguiente, null, 0xe8b54a, 6, true, Math.PI / 4, 0.5);
  if (d.target) vivo(d.target, null, 0xf2d06b, 9, true, Math.PI / 4);
  for (const e of d.enemigos || []) vivo(e, null, 0xe8463a, e.coche ? 8 : 6, false);
  // las patrullas parpadean en rojo y azul cuando te buscan
  const tinte = !d.wanted ? 0x5aa8e8 : Math.floor(ui.time.now / 250) % 2 ? 0xe8524a : 0x4a8fe8;
  for (const p of d.police || []) vivo(p, null, tinte, 8, !!d.wanted);
  for (let i = v; i < M.vivos.length; i++) M.vivos[i].setVisible(false);
}
