// SANTA PERDIDA 3D — PRUEBA DE CONCEPTO (17-dic-2026)
// La misma ciudad del juego (CityMap) levantada en 3D con Three.js: andar con
// la camara a la espalda, correr, saltar y conducir coches. Sin historia ni
// policia todavia: es para ver como queda y como se siente.
import * as THREE from 'three';
import { CityMap } from '../src/world/CityMap.js';
import { CIUDAD_GRANDE } from '../src/config/ciudadGrande.js';
import { Ciudad3D, S, CASILLA } from './ciudad3d.js';
import { Persona, Coche } from './gente3d.js';

const $ = (id) => document.getElementById(id);

// los tejados que hay (los mismos nombres que en sprites/listos)
window.TECHOS = await fetch('../sprites/listos/lista.json').then((r) => r.json())
  .then((l) => (Array.isArray(l) ? l : Object.keys(l)).map((n) => String(n).replace(/\.png$/, '')).filter((n) => n.startsWith('techo-')))
  .catch(() => []);

// ---------- motor ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const CIELO = new THREE.Color(0xf0b07a);
scene.background = cieloDegradado();
scene.fog = new THREE.Fog(0xd9a77f, 120, 620);

const camara = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 2500);

// atardecer: luz calida y baja, como la portada del juego
const sol = new THREE.DirectionalLight(0xffd6a8, 2.3);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
const SC = 90;
Object.assign(sol.shadow.camera, { left: -SC, right: SC, top: SC, bottom: -SC, near: 1, far: 600 });
sol.shadow.bias = -0.0004;
scene.add(sol, sol.target);
scene.add(new THREE.HemisphereLight(0xffe6cc, 0x6a6a58, 1.9));

function cieloDegradado() {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#2f3e63'); gr.addColorStop(0.45, '#c9836a'); gr.addColorStop(0.62, '#f2b27c'); gr.addColorStop(1, '#f6c58f');
  g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- la ciudad ----------
const t0 = performance.now();
const map = new CityMap(CIUDAD_GRANDE).generate();
const ciudad = new Ciudad3D(map, scene, renderer).construir();
console.log(`ciudad 3D en ${Math.round(performance.now() - t0)} ms, ${map.buildings.length} edificios, ${ciudad.nArboles} arboles`);

// ---------- el jugador ----------
const h = map.hideout;
let inicio = { x: (h.tx + h.w / 2) * CASILLA, z: (h.ty + h.h + 1.5) * CASILLA };
// la acera mas cercana a la puerta del escondite
let mejor = Infinity;
for (const s of map.sidewalkSpots || []) {
  const d = Math.hypot(s.x * S - inicio.x, s.y * S - inicio.z);
  if (d < mejor) { mejor = d; inicio = { x: s.x * S, z: s.y * S }; }
}
const jugador = new Persona({ ropa: 0x2f3a4f, pantalon: 0x22252b, piel: 0x9c6b4a, gorra: true });
jugador.grupo.position.set(inicio.x, 0, inicio.z);
scene.add(jugador.grupo);

// ---------- coches aparcados alrededor ----------
const COLORES_COCHE = [0xb33a2e, 0x2e5f9e, 0xe0c341, 0x2a2b2e, 0xdedede, 0x3f7f4e, 0x7a3e8a, 0xc87533, 0x8a8f96];
const coches = [];
const huecos = (map.roadSpots || []).slice().sort((a, b) =>
  Math.hypot(a.x * S - inicio.x, a.y * S - inicio.z) - Math.hypot(b.x * S - inicio.x, b.y * S - inicio.z));
for (const s of huecos) {
  if (coches.length >= 70) break;
  const x = s.x * S; const z = s.y * S;
  if (coches.some((c) => c.grupo.position.distanceTo(new THREE.Vector3(x, 0, z)) < 14)) continue;
  if (map.isSolidBox(s.x, s.y, 40, 40)) continue;
  const coche = new Coche(COLORES_COCHE[coches.length % COLORES_COCHE.length], coches.length % 5 === 0 ? 'furgo' : 'turismo');
  // orientado a lo largo de la calle: mira hacia donde hay mas asfalto
  const largo = (ang) => { let n = 0; for (let d = 1; d < 8; d++) if (map.isRoadPoint(s.x + Math.cos(ang) * d * 32, s.y + Math.sin(ang) * d * 32)) n++; return n; };
  const ang = largo(0) + largo(Math.PI) >= largo(Math.PI / 2) + largo(-Math.PI / 2) ? 0 : Math.PI / 2;
  coche.colocar(x, z, ang + (Math.random() < 0.5 ? 0 : Math.PI));
  scene.add(coche.grupo);
  coches.push(coche);
}

// ---------- peatones ----------
const peatones = [];
const ROPAS = [0x8e3b3b, 0x3b6a8e, 0xd0b060, 0x4c4c4c, 0x6f8e3b, 0xa05a8a, 0xe8e2d0, 0x2d2d50];
function sacarPeaton() {
  const lista = map.sidewalkSpots;
  for (let k = 0; k < 12; k++) {
    const s = lista[Math.floor(Math.random() * lista.length)];
    const x = s.x * S; const z = s.y * S;
    const d = Math.hypot(x - jugador.grupo.position.x, z - jugador.grupo.position.z);
    if (d < 40 || d > 150) continue;
    const p = new Persona({
      ropa: ROPAS[Math.floor(Math.random() * ROPAS.length)], pantalon: [0x22252b, 0x3a4a6a, 0x5a4a3a][Math.floor(Math.random() * 3)],
      piel: [0x9c6b4a, 0xe0b090, 0x6b4630, 0xc89878][Math.floor(Math.random() * 4)], pelo: Math.random() < 0.5,
    });
    p.grupo.position.set(x, ciudad.alturaEn(x, z), z);
    p.rumbo = Math.random() * Math.PI * 2;
    p.cambio = 2 + Math.random() * 4;
    scene.add(p.grupo);
    peatones.push(p);
    return;
  }
}

// ---------- controles ----------
const teclas = new Set();
addEventListener('keydown', (e) => {
  teclas.add(e.code);
  if (e.code === 'KeyE' && !e.repeat) subirBajar();
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => teclas.delete(e.code));
let yaw = Math.PI; let pitch = 0.28;
const lienzo = renderer.domElement;
$('entrar').addEventListener('click', () => lienzo.requestPointerLock());
document.addEventListener('pointerlockchange', () => {
  $('entrar').style.display = document.pointerLockElement ? 'none' : 'grid';
});
addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement) return;
  yaw -= e.movementX * 0.0025;
  pitch = Math.max(-0.35, Math.min(1.1, pitch + e.movementY * 0.0022));
});
addEventListener('resize', () => {
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let conduciendo = null;
function subirBajar() {
  const p = jugador.grupo.position;
  if (conduciendo) {
    const c = conduciendo;
    // se baja por la puerta del conductor (a la izquierda)
    const lado = new THREE.Vector3(Math.sin(c.angulo - Math.PI / 2), 0, Math.cos(c.angulo - Math.PI / 2)).multiplyScalar(2.2);
    let sale = c.grupo.position.clone().add(lado);
    if (ciudad.macizo(sale.x, sale.z, 0.4)) sale = c.grupo.position.clone().sub(lado);
    p.copy(sale);
    jugador.grupo.visible = true;
    c.velocidad *= 0.3;
    conduciendo = null;
    aviso('');
    return;
  }
  let cerca = null; let dm = 4.2;
  for (const c of coches) {
    const d = c.grupo.position.distanceTo(p);
    if (d < dm) { dm = d; cerca = c; }
  }
  if (cerca) {
    conduciendo = cerca;
    jugador.grupo.visible = false;
    yaw = cerca.angulo + Math.PI;
    aviso('');
  }
}

let avisoT = 0;
function aviso(t, seg = 2.5) { $('aviso').textContent = t; avisoT = seg; }
aviso('Haz clic y anda. La E sube al coche mas cercano', 6);

// ---------- el bucle ----------
const reloj = new THREE.Timer();
let barrioAntes = '';
let fps = 0; let cuadros = 0; let fpsT = 0;
const objetivoCam = new THREE.Vector3();
const posCam = new THREE.Vector3();

function bucle() {
  reloj.update();
  const dt = Math.min(reloj.getDelta(), 0.05);
  cuadros++; fpsT += dt;
  if (fpsT > 1) { fps = cuadros / fpsT; cuadros = 0; fpsT = 0; }

  if (conduciendo) {
    conduciendo.conducir(dt, {
      gas: teclas.has('KeyW') || teclas.has('ArrowUp'),
      freno: teclas.has('KeyS') || teclas.has('ArrowDown'),
      izq: teclas.has('KeyA') || teclas.has('ArrowLeft'),
      der: teclas.has('KeyD') || teclas.has('ArrowRight'),
      mano: teclas.has('Space'),
    }, ciudad);
    jugador.grupo.position.copy(conduciendo.grupo.position);
    // la camara vuelve sola detras del coche si no tocas el raton
    const detras = conduciendo.angulo + Math.PI;
    let dif = Math.atan2(Math.sin(detras - yaw), Math.cos(detras - yaw));
    if (Math.abs(conduciendo.velocidad) > 3) yaw += dif * Math.min(1, dt * 2.2);
    $('velo').textContent = `${Math.round(Math.abs(conduciendo.velocidad) * 3.6)} km/h`;
  } else {
    jugador.andar(dt, {
      x: (teclas.has('KeyD') ? 1 : 0) - (teclas.has('KeyA') ? 1 : 0),
      z: (teclas.has('KeyW') ? 1 : 0) - (teclas.has('KeyS') ? 1 : 0),
      corre: teclas.has('ShiftLeft') || teclas.has('ShiftRight'),
      salta: teclas.has('Space'),
    }, yaw, ciudad);
    $('velo').textContent = '';
  }
  for (const c of coches) { c.conducido = c === conduciendo; c.actualizar(dt, ciudad); }

  // peatones: siempre unos 45 alrededor; andan por la acera y giran si no
  while (peatones.length < 45) sacarPeaton();
  const pj = jugador.grupo.position;
  for (let i = peatones.length - 1; i >= 0; i--) {
    const p = peatones[i];
    const pp = p.grupo.position;
    if (pp.distanceTo(pj) > 190) { scene.remove(p.grupo); peatones.splice(i, 1); continue; }
    p.cambio -= dt;
    // si un coche se le echa encima, sale corriendo
    let huye = false;
    if (conduciendo && conduciendo.grupo.position.distanceTo(pp) < 9 && Math.abs(conduciendo.velocidad) > 4) {
      p.rumbo = Math.atan2(pp.x - conduciendo.grupo.position.x, pp.z - conduciendo.grupo.position.z);
      huye = true;
    }
    const dx = Math.sin(p.rumbo) * 1.6; const dz = Math.cos(p.rumbo) * 1.6;
    const sig = { x: pp.x + dx, z: pp.z + dz };
    const tile = map.getTile(Math.floor(sig.x / CASILLA), Math.floor(sig.z / CASILLA));
    if (!huye && (p.cambio < 0 || ciudad.macizo(sig.x, sig.z, 0.35) || (tile !== 3 && tile !== 4 && tile !== 5))) {
      p.rumbo += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 * (Math.random() < 0.3 ? 2 : 1);
      p.cambio = 2 + Math.random() * 5;
    }
    p.andar(dt, { x: 0, z: 1, corre: huye }, p.rumbo + Math.PI, ciudad, true);
    // atropellos: al suelo y se queda (prueba)
    if (conduciendo && !p.caido && conduciendo.grupo.position.distanceTo(pp) < 2.2 && Math.abs(conduciendo.velocidad) > 5) p.caer();
  }

  // ---- camara al hombro ----
  const foco = conduciendo ? conduciendo.grupo.position : jugador.grupo.position;
  objetivoCam.set(foco.x, foco.y + (conduciendo ? 1.8 : 1.6), foco.z);
  const dist = conduciendo ? 9.5 : 5.2;
  const deseo = new THREE.Vector3(
    objetivoCam.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    objetivoCam.y + Math.sin(pitch) * dist,
    objetivoCam.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
  // que no se meta dentro de un edificio: se acerca hasta lo primero que tape
  const paso = new THREE.Vector3().subVectors(deseo, objetivoCam);
  let k = 1;
  for (let t = 0.1; t <= 1; t += 0.05) {
    const q = objetivoCam.clone().addScaledVector(paso, t);
    if (ciudad.techoEn(q.x, q.z) > q.y - 0.3) { k = Math.max(0.12, t - 0.08); break; }
  }
  const final = objetivoCam.clone().addScaledVector(paso, k);
  posCam.lerp(final, posCam.lengthSq() ? Math.min(1, dt * 14) : 1);
  camara.position.copy(posCam);
  camara.lookAt(objetivoCam);

  // la sombra sigue al jugador
  sol.position.set(foco.x - 160, 190, foco.z - 110);
  sol.target.position.set(foco.x, 0, foco.z);

  // ---- HUD ----
  const barrio = map.distritoAt(foco.x / S, foco.z / S) || '';
  if (barrio !== barrioAntes) { $('barrio').textContent = barrio; barrioAntes = barrio; }
  if (avisoT > 0) { avisoT -= dt; if (avisoT <= 0) $('aviso').textContent = ''; }
  $('ayuda').textContent = `PRUEBA 3D · ${Math.round(fps)} fps`;
  minimapa(foco);

  renderer.render(scene, camara);
  requestAnimationFrame(bucle);
}

// el radar: el mismo dibujo del suelo, girado con la camara
const mini = $('mini').getContext('2d');
function minimapa(foco) {
  const R = 95; const zoom = 2.2;
  mini.save();
  mini.clearRect(0, 0, 190, 190);
  mini.beginPath(); mini.arc(R, R, R, 0, Math.PI * 2); mini.clip();
  mini.fillStyle = '#1d4a63'; mini.fillRect(0, 0, 190, 190);
  mini.translate(R, R);
  mini.rotate(yaw - Math.PI);
  const px = (foco.x / CASILLA) * 6; const pz = (foco.z / CASILLA) * 6;
  mini.drawImage(ciudad.lienzoMapa, px - R * zoom, pz - R * zoom, R * 2 * zoom, R * 2 * zoom, -R, -R, R * 2, R * 2);
  mini.fillStyle = '#e8b54a';
  for (const c of coches) {
    const dx = ((c.grupo.position.x - foco.x) / CASILLA) * 6 / zoom;
    const dz = ((c.grupo.position.z - foco.z) / CASILLA) * 6 / zoom;
    if (dx * dx + dz * dz < R * R) mini.fillRect(dx - 2, dz - 2, 4, 4);
  }
  mini.restore();
  // la flecha del jugador siempre arriba
  mini.fillStyle = '#ffffff';
  mini.beginPath(); mini.moveTo(R, R - 8); mini.lineTo(R + 6, R + 6); mini.lineTo(R, R + 2); mini.lineTo(R - 6, R + 6); mini.closePath(); mini.fill();
}

$('carga').remove();
$('entrar').style.display = 'grid';
window.SP3D = { scene, camara, jugador, coches, ciudad, map, get conduciendo() { return conduciendo; }, subirBajar, teclas, setYaw: (v) => { yaw = v; }, setPitch: (v) => { pitch = v; } };
bucle();
