// LA CIUDAD EN 3D, sacada del MISMO plano que el juego en cenital (CityMap).
// Escala: 1 pixel del juego = 0,075 m (un coche de 58 px mide 4,3 m), asi
// que una casilla de 32 px son 2,4 m y la ciudad mide unos 1,5 x 1,2 km.
//
// Suelo: una sola malla con un dibujo de la rejilla (calles, aceras, cesped,
// agua) y relieve en el monte. Edificios: cajas con fachada de ventanas y el
// MISMO tejado dibujado que se ve en el juego cenital.
import * as THREE from 'three';
import { T } from '../src/config/city.js';
import { TILE } from '../src/config/balance.js';

export const S = 0.075;            // metros por pixel del juego
export const CASILLA = TILE * S;   // 2,4 m

const PX = 6;                      // pixeles de textura por casilla
const COLORES = {
  [T.ROAD]: '#33363b', [T.LINE_H]: '#33363b', [T.LINE_V]: '#33363b',
  [T.SIDEWALK]: '#aaa59b', [T.GRASS]: '#5f803f', [T.SAND]: '#cdb98a',
  [T.WATER]: '#1d4a63', [T.DOCK]: '#6b5236', [T.ALLEY]: '#55534f', [T.ROCK]: '#6f6352',
};

// alturas por barrio, en plantas de 3 m
const PLANTAS = {
  centro: [6, 16], comercial: [3, 6], residencial: [2, 3], conflictivo: [2, 4],
  industrial: [2, 3], puerto: [1, 3], casco: [2, 4], afueras: [1, 2],
};

// fachadas de ciudad mediterranea: cal, ocres, salmon, terracota...
const FACHADAS = {
  residencial: [0xf4f1ea, 0xe8c36a, 0xe59a74, 0xc96f4c, 0x9cc3cf, 0xb9d3a8, 0xf0d9a0],
  casco: [0xe2a94a, 0xd07a4a, 0xe9d2a2, 0xb85a3c, 0xf4efe4, 0x7fa8b0],
  centro: [0xb7c2cc, 0x9fb0bf, 0xd8d6d0, 0x8f9aa6, 0xc8c2b4],
  comercial: [0xe8e0cf, 0xd96f4f, 0x6f9fb8, 0xe5c25c, 0xcfd8dc],
  conflictivo: [0xb8a993, 0xa59c8c, 0xc4b49a, 0x9b8f80, 0xb59f86],
  industrial: [0x9a9590, 0x8c6f5c, 0xa8a49c, 0x7f8a8f],
  puerto: [0x9c5b44, 0x6f8f8a, 0xb5a58a, 0x8a7766],
  afueras: [0xf6f3ec, 0xe8c36a, 0xd98b62],
};
const OFICINAS = new Set(['centro', 'comercial']);

function rngDe(a, b) {
  let s = (a * 73856093) ^ (b * 19349663);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Ciudad3D {
  constructor(map, scene, renderer) {
    this.map = map;
    this.scene = scene;
    this.renderer = renderer;
    this.w = map.w;
    this.h = map.h;
    this.alturas = null;     // altura de cada vertice de la rejilla (w+1 x h+1)
    this.altoEdificio = new Float32Array(map.w * map.h); // por casilla, para la camara
  }

  construir() {
    this.relieve();
    this.suelo();
    this.agua();
    this.edificios();
    this.landmarks();
    this.arbolado();
    return this;
  }

  // ---------- el relieve ----------
  // El monte (ROCK) sube con la distancia al borde; el agua baja un poco.
  relieve() {
    const { w, h, map } = this;
    const dist = new Float32Array(w * h).fill(1e9);
    const cola = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (map.grid[i] !== T.ROCK) { dist[i] = 0; cola.push(i); }
    }
    for (let q = 0; q < cola.length; q++) {
      const i = cola[q];
      const x = i % w;
      const y = (i / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; cola.push(j); }
      }
    }
    const alto = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return -1.5;
      const i = y * w + x;
      const t = map.grid[i];
      if (t === T.WATER && !(map.puenteMask && map.puenteMask[i])) return -1.6;
      if (t === T.ROCK) {
        const d = dist[i];
        const ruido = Math.sin(x * 0.21) * Math.cos(y * 0.17) * 3 + Math.sin(x * 0.07 + y * 0.05) * 5;
        return Math.min(4 + d * 2.2, 60) + ruido * Math.min(1, d / 4);
      }
      return 0;
    };
    const A = new Float32Array((w + 1) * (h + 1));
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
      // un vertice toca cuatro casillas: si alguna es llana, el vertice tambien
      const vs = [alto(x - 1, y - 1), alto(x, y - 1), alto(x - 1, y), alto(x, y)];
      const llano = vs.some((v) => v === 0);
      A[y * (w + 1) + x] = llano ? 0 : vs.reduce((s, v) => s + v, 0) / 4;
    }
    this.alturas = A;
  }

  // altura del suelo en metros (x, z en metros)
  alturaEn(x, z) {
    const { w, h } = this;
    const fx = Math.max(0, Math.min(w - 0.001, x / CASILLA));
    const fz = Math.max(0, Math.min(h - 0.001, z / CASILLA));
    const ix = Math.floor(fx); const iz = Math.floor(fz);
    const tx = fx - ix; const tz = fz - iz;
    const A = this.alturas; const W = w + 1;
    const a = A[iz * W + ix]; const b = A[iz * W + ix + 1];
    const c = A[(iz + 1) * W + ix]; const d = A[(iz + 1) * W + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  // ---------- el suelo ----------
  suelo() {
    const { w, h, map } = this;
    const lienzo = document.createElement('canvas');
    lienzo.width = w * PX;
    lienzo.height = h * PX;
    const g = lienzo.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      g.fillStyle = COLORES[map.grid[y * w + x]] || '#4f6e3a';
      g.fillRect(x * PX, y * PX, PX, PX);
    }
    // bordillo: una raya oscura donde la acera toca el asfalto
    g.fillStyle = '#6d6a64';
    const esCalle = (t) => t === T.ROAD || t === T.LINE_H || t === T.LINE_V;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (map.grid[y * w + x] !== T.SIDEWALK) continue;
      if (esCalle(map.grid[y * w + x - 1])) g.fillRect(x * PX, y * PX, 1, PX);
      if (esCalle(map.grid[y * w + x + 1])) g.fillRect(x * PX + PX - 1, y * PX, 1, PX);
      if (esCalle(map.grid[(y - 1) * w + x])) g.fillRect(x * PX, y * PX, PX, 1);
      if (esCalle(map.grid[(y + 1) * w + x])) g.fillRect(x * PX, y * PX + PX - 1, PX, 1);
    }
    // grano: que el suelo no parezca plastico
    const img = g.getImageData(0, 0, lienzo.width, lienzo.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    // las lineas de la calle, desde el grafo de calles del generador
    if (map.graph) {
      const n = map.graph.nodos;
      g.strokeStyle = '#d9b84a';
      g.lineWidth = 1.2;
      g.setLineDash([PX * 1.2, PX * 1.4]);
      for (const t of map.graph.tramos) {
        const a = n[t.a] || n[t.desde] || t.puntos?.[0];
        const b = n[t.b] || n[t.hasta] || t.puntos?.[t.puntos.length - 1];
        const pts = t.puntos || (a && b ? [a, b] : null);
        if (!pts) continue;
        g.beginPath();
        pts.forEach((p, k) => {
          const px = (p.x ?? p.tx) * PX; const py = (p.y ?? p.ty) * PX;
          if (k) g.lineTo(px, py); else g.moveTo(px, py);
        });
        g.stroke();
      }
      g.setLineDash([]);
    }
    // pasos de cebra
    g.fillStyle = '#d8d6d0';
    for (let i = 0; i < map.crossMask.length; i++) {
      const c = map.crossMask[i];
      if (!c) continue;
      const x = (i % w) * PX; const y = ((i / w) | 0) * PX;
      if (c === 1) for (let k = 0; k < PX; k += 2) g.fillRect(x + k, y, 1, PX);
      else for (let k = 0; k < PX; k += 2) g.fillRect(x, y + k, PX, 1);
    }
    this.lienzoMapa = lienzo;

    const tex = new THREE.CanvasTexture(lienzo);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;

    const geo = new THREE.PlaneGeometry(w * CASILLA, h * CASILLA, w, h);
    geo.rotateX(-Math.PI / 2);
    geo.translate((w * CASILLA) / 2, 0, (h * CASILLA) / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.alturas[i]);
    geo.computeVertexNormals();
    const suelo = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    suelo.receiveShadow = true;
    this.scene.add(suelo);
  }

  agua() {
    const geo = new THREE.PlaneGeometry(this.w * CASILLA + 4000, this.h * CASILLA + 4000);
    geo.rotateX(-Math.PI / 2);
    const agua = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x1f5d7c, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.88,
    }));
    agua.position.set((this.w * CASILLA) / 2, -0.45, (this.h * CASILLA) / 2);
    this.scene.add(agua);
  }

  // ---------- los edificios ----------
  fachada(tipo) {
    if (tipo === 'oficina') return this.fachadaOficina();
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
    // dos plantas por repeticion, dos ventanas por planta
    for (let p = 0; p < 2; p++) for (let v = 0; v < 2; v++) {
      const x = 14 + v * 64; const y = 12 + p * 64;
      g.fillStyle = '#c9c4ba'; g.fillRect(x - 3, y - 3, 42, 44);
      g.fillStyle = '#2c3640'; g.fillRect(x, y, 36, 38);
      g.fillStyle = '#4a5a66'; g.fillRect(x, y, 36, 12);
      g.fillStyle = '#c9c4ba'; g.fillRect(x + 17, y, 2, 38);
    }
    g.fillStyle = '#b6b0a5'; g.fillRect(0, 62, 128, 4); g.fillRect(0, 126, 128, 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  fachadaOficina() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
    for (let p = 0; p < 2; p++) for (let v = 0; v < 4; v++) {
      const x = 3 + v * 32; const y = 6 + p * 64;
      const gr = g.createLinearGradient(x, y, x + 26, y + 52);
      gr.addColorStop(0, '#3f5566'); gr.addColorStop(1, '#22303a');
      g.fillStyle = gr; g.fillRect(x, y, 26, 52);
      // alguna ventana con luz
      if ((v + p * 3) % 5 === 0) { g.fillStyle = '#e6c98a'; g.fillRect(x + 2, y + 28, 22, 22); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }

  tejadosDisponibles() {
    // la misma lista de tejados por barrio que usa el juego (sprites/listos)
    const porBarrio = {};
    for (const k of window.TECHOS || []) {
      const m = /^techo-([a-z]+)-([ca])(\d+)$/.exec(k);
      if (!m) continue;
      const t = (porBarrio[m[1]] = porBarrio[m[1]] || { c: [], a: [] });
      t[m[2]].push(k);
    }
    return porBarrio;
  }

  edificios() {
    const map = this.map;
    const techos = this.tejadosDisponibles();
    const casas = { pos: [], nor: [], uv: [], col: [] };
    const oficinas = { pos: [], nor: [], uv: [], col: [] };
    const grupos = {};   // tejado -> quads
    const color = new THREE.Color();
    const carga = new THREE.TextureLoader();

    const quad = (dst, a, b, c, d, n, uvs, col) => {
      for (const [p, u] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) {
        dst.pos.push(p[0], p[1], p[2]);
        dst.nor.push(n[0], n[1], n[2]);
        dst.uv.push(u[0], u[1]);
        if (dst.col) dst.col.push(col.r, col.g, col.b);
      }
    };

    for (const b of map.buildings) {
      const rnd = rngDe(b.tx, b.ty);
      const [p0, p1] = PLANTAS[b.zone] || [2, 3];
      const plantas = p0 + Math.floor(rnd() * (p1 - p0 + 1));
      const alto = plantas * 3 + 0.6;
      const x0 = b.tx * CASILLA; const z0 = b.ty * CASILLA;
      const x1 = (b.tx + b.w) * CASILLA; const z1 = (b.ty + b.h) * CASILLA;
      // un poco metido para que quede acera alrededor
      const m = 0.15;
      const X0 = x0 + m; const X1 = x1 - m; const Z0 = z0 + m; const Z1 = z1 - m;
      const base = Math.min(this.alturaEn(X0, Z0), this.alturaEn(X1, Z1)) - 0.2;
      const top = base + alto + 0.2;
      for (let y = b.ty; y < b.ty + b.h; y++) for (let x = b.tx; x < b.tx + b.w; x++) {
        if (map.inBounds(x, y)) this.altoEdificio[y * this.w + x] = top;
      }

      const pal = FACHADAS[b.zone] || FACHADAS.residencial;
      color.setHex(pal[Math.floor(rnd() * pal.length)]);
      const paredes = OFICINAS.has(b.zone) && plantas >= 4 ? oficinas : casas;
      const vR = alto / 6;
      const lx = (X1 - X0) / 6; const lz = (Z1 - Z0) / 6;
      quad(paredes, [X0, base, Z1], [X1, base, Z1], [X1, top, Z1], [X0, top, Z1], [0, 0, 1], [[0, 0], [lx, 0], [lx, vR], [0, vR]], color);
      quad(paredes, [X1, base, Z0], [X0, base, Z0], [X0, top, Z0], [X1, top, Z0], [0, 0, -1], [[0, 0], [lx, 0], [lx, vR], [0, vR]], color);
      quad(paredes, [X1, base, Z1], [X1, base, Z0], [X1, top, Z0], [X1, top, Z1], [1, 0, 0], [[0, 0], [lz, 0], [lz, vR], [0, vR]], color);
      quad(paredes, [X0, base, Z0], [X0, base, Z1], [X0, top, Z1], [X0, top, Z0], [-1, 0, 0], [[0, 0], [lz, 0], [lz, vR], [0, vR]], color);

      // el tejado: la misma imagen que en el juego cenital, con su giro
      const t = techos[b.zone] || techos.residencial || null;
      let clave = 'liso';
      let giro = 0;
      if (t) {
        const largo = Math.max(b.w, b.h) / Math.min(b.w, b.h);
        const forma = largo >= 1.3 && t.a.length ? 'a' : 'c';
        const lista = t[forma].length ? t[forma] : t.c.length ? t.c : t.a;
        clave = lista[Math.floor(rnd() * lista.length)];
        const apaisado = b.w > b.h;
        giro = forma === 'c' ? Math.floor(rnd() * 4) : (apaisado ? 1 : 0) + (rnd() < 0.5 ? 0 : 2);
      }
      const g = (grupos[clave] = grupos[clave] || { pos: [], nor: [], uv: [] });
      const esquinas = [[0, 1], [1, 1], [1, 0], [0, 0]];
      const uvs = [0, 1, 2, 3].map((k) => esquinas[(k + giro) % 4]);
      quad(g, [X0, top, Z1], [X1, top, Z1], [X1, top, Z0], [X0, top, Z0], [0, 1, 0], uvs, null);
    }

    const malla = (d, mat) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      if (d.col) geo.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3));
      const me = new THREE.Mesh(geo, mat);
      me.castShadow = true;
      me.receiveShadow = true;
      this.scene.add(me);
      return me;
    };
    malla(casas, new THREE.MeshStandardMaterial({ map: this.fachada('casa'), vertexColors: true, roughness: 0.85 }));
    if (oficinas.pos.length) malla(oficinas, new THREE.MeshStandardMaterial({ map: this.fachada('oficina'), vertexColors: true, roughness: 0.4, metalness: 0.2 }));
    for (const [clave, d] of Object.entries(grupos)) {
      const mat = new THREE.MeshStandardMaterial({ color: clave === 'liso' ? 0x6a5a4a : 0xffffff, roughness: 0.9 });
      if (clave !== 'liso') {
        carga.load(`../sprites/listos/${clave}.png`, (tx) => {
          tx.colorSpace = THREE.SRGBColorSpace;
          tx.anisotropy = 8;
          mat.map = tx;
          mat.needsUpdate = true;
        });
      }
      malla(d, mat);
    }
  }

  // ---------- los sitios con nombre ----------
  // Sus dibujos cenitales (arte/landmark-*.jpg) van pegados al suelo, y los
  // que son altos de verdad (la torre, el faro) llevan su volumen.
  landmarks() {
    const carga = new THREE.TextureLoader();
    for (const L of this.map.landmarks || []) {
      const x = L.x * CASILLA; const z = L.y * CASILLA;
      const an = L.w * CASILLA; const fo = L.h * CASILLA;
      const y = Math.max(this.alturaEn(x + an / 2, z + fo / 2), 0) + 0.04;
      const geo = new THREE.PlaneGeometry(an, fo);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0 });
      const me = new THREE.Mesh(geo, mat);
      me.position.set(x + an / 2, y, z + fo / 2);
      me.receiveShadow = true;
      this.scene.add(me);
      const probar = (nombres) => {
        if (!nombres.length) { me.visible = false; return; }
        carga.load(`../arte/landmark-${nombres[0]}.jpg`, (tx) => {
          tx.colorSpace = THREE.SRGBColorSpace;
          mat.map = tx; mat.opacity = 1; mat.transparent = false; mat.needsUpdate = true;
        }, undefined, () => probar(nombres.slice(1)));
      };
      probar([L.type, `${L.type}-a`]);

      if (L.type === 'torre') {
        const t = new THREE.Mesh(new THREE.BoxGeometry(an * 0.8, 95, fo * 0.8),
          new THREE.MeshStandardMaterial({ color: 0x8fa3b3, roughness: 0.3, metalness: 0.5 }));
        t.position.set(x + an / 2, 47.5, z + fo / 2);
        t.castShadow = true;
        this.scene.add(t);
        this.marcarAlto(L, 95);
      } else if (L.type === 'faro') {
        const f = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 26, 16),
          new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.6 }));
        f.position.set(x + an / 2, 13, z + fo / 2);
        f.castShadow = true;
        this.scene.add(f);
        const luz = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 3, 12),
          new THREE.MeshStandardMaterial({ color: 0xc0392b, emissive: 0x551100 }));
        luz.position.set(x + an / 2, 27.5, z + fo / 2);
        this.scene.add(luz);
        this.marcarAlto(L, 29);
      }
    }
  }

  // ARBOLES Y FAROLAS. En el juego cenital los pone PintarCiudad (Phaser);
  // aqui se reparten igual de fijos: por la casilla, sin azar.
  arbolado() {
    const { w, h, map } = this;
    const arboles = []; const farolas = [];
    const esCalle = (t) => t === T.ROAD || t === T.LINE_H || t === T.LINE_V;
    const libre = (x, y) => map.inBounds(x, y) && !map.solid[y * w + x];
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      const t = map.grid[i];
      const hsh = (x * 7349 + y * 1931) % 97;
      if (t === T.SIDEWALK && !map.solid[i] && !map.crossMask[i]) {
        const junto = esCalle(map.grid[i - 1]) || esCalle(map.grid[i + 1]) || esCalle(map.grid[i - w]) || esCalle(map.grid[i + w]);
        if (junto && hsh < 6) arboles.push([x, y, 0.8]);
        else if (junto && hsh > 90) farolas.push([x, y]);
      } else if (t === T.GRASS && libre(x, y) && libre(x + 1, y) && libre(x, y + 1) && hsh < 9) {
        arboles.push([x, y, 1 + (hsh % 4) * 0.25]);
      }
    }
    const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a4030 }), arboles.length);
    const copa = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ color: 0x3f6b2e, roughness: 0.9, flatShading: true }), arboles.length);
    const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Vector3();
    const col = new THREE.Color();
    arboles.forEach(([x, y, k], n) => {
      const px = (x + 0.5) * CASILLA; const pz = (y + 0.5) * CASILLA;
      const base = this.alturaEn(px, pz);
      m.compose(new THREE.Vector3(px, base + 1.2 * k, pz), q, e.set(k, k, k));
      tronco.setMatrixAt(n, m);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x * 13 + y) % 6);
      m.compose(new THREE.Vector3(px, base + 3.1 * k, pz), q, e.set(k * 1.1, k * 1.25, k * 1.1));
      copa.setMatrixAt(n, m);
      col.setHSL(0.22 + ((x + y) % 7) * 0.012, 0.45, 0.3 + ((x * y) % 5) * 0.025);
      copa.setColorAt(n, col);
      q.identity();
      map.agregarProp((x + 0.5) * 32, (y + 0.5) * 32, 6);
    });
    for (const im of [tronco, copa]) { im.castShadow = true; im.receiveShadow = true; this.scene.add(im); }

    const poste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 6, 6), new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.5 }), farolas.length);
    const luz = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.18, 0.9), new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffd27a, emissiveIntensity: 0.6 }), farolas.length);
    farolas.forEach(([x, y], n) => {
      const px = (x + 0.5) * CASILLA; const pz = (y + 0.5) * CASILLA;
      m.makeTranslation(px, 3, pz); poste.setMatrixAt(n, m);
      m.makeTranslation(px, 6, pz); luz.setMatrixAt(n, m);
      map.agregarProp((x + 0.5) * 32, (y + 0.5) * 32, 3);
    });
    poste.castShadow = true;
    this.scene.add(poste, luz);
    this.nArboles = arboles.length;
  }

  marcarAlto(L, alto) {
    for (let y = L.y; y < L.y + L.h; y++) for (let x = L.x; x < L.x + L.w; x++) {
      if (this.map.inBounds(x, y)) this.altoEdificio[y * this.w + x] = alto;
    }
  }

  // macizo en metros: lo mismo que el juego, a traves de su CityMap
  macizo(x, z, radio) {
    return this.map.isSolidBox(x / S, z / S, radio / S, radio / S);
  }

  // lo que tapa a la camara en un punto: edificio o monte
  techoEn(x, z) {
    const tx = Math.floor(x / CASILLA); const tz = Math.floor(z / CASILLA);
    if (tx < 0 || tz < 0 || tx >= this.w || tz >= this.h) return 0;
    return Math.max(this.altoEdificio[tz * this.w + tx], this.alturaEn(x, z));
  }
}
