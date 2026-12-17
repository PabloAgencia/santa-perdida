// LA GENTE Y LOS COCHES EN 3D, hechos de piezas sencillas (sin modelos
// descargados): asi no dependen de nadie y el estilo es uno solo.
import * as THREE from 'three';

const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...extra });
const caja = (an, al, fo, m) => {
  const me = new THREE.Mesh(new THREE.BoxGeometry(an, al, fo), m);
  me.castShadow = true;
  return me;
};

// ---------- personas ----------
// Una persona de 1,8 m con brazos y piernas que se balancean al andar.
export class Persona {
  constructor({ ropa, pantalon, piel, gorra = false, pelo = true }) {
    this.grupo = new THREE.Group();
    const cuerpo = new THREE.Group();
    this.cuerpo = cuerpo;
    this.grupo.add(cuerpo);
    const mRopa = mat(ropa); const mPant = mat(pantalon); const mPiel = mat(piel);

    const torso = caja(0.48, 0.62, 0.26, mRopa); torso.position.y = 1.22;
    const cadera = caja(0.44, 0.18, 0.24, mPant); cadera.position.y = 0.86;
    const cabeza = caja(0.24, 0.27, 0.25, mPiel); cabeza.position.y = 1.7;
    cuerpo.add(torso, cadera, cabeza);
    if (gorra) {
      const g = caja(0.27, 0.08, 0.28, mat(0x1b1e24)); g.position.set(0, 1.85, 0);
      const v = caja(0.22, 0.03, 0.14, mat(0x1b1e24)); v.position.set(0, 1.82, 0.18);
      cuerpo.add(g, v);
    } else if (pelo) {
      const p = caja(0.26, 0.09, 0.27, mat([0x1a1410, 0x5a3a20, 0xc9a050, 0x2a2a2a][Math.floor(Math.random() * 4)]));
      p.position.y = 1.86;
      cuerpo.add(p);
    }

    // extremidades colgadas del hombro y la cadera, para poder girarlas
    const miembro = (x, y, largo, ancho, m, mano) => {
      const piv = new THREE.Group(); piv.position.set(x, y, 0);
      const p = caja(ancho, largo, ancho, m); p.position.y = -largo / 2;
      piv.add(p);
      if (mano) { const mn = caja(ancho * 0.9, 0.1, ancho * 0.9, mPiel); mn.position.y = -largo - 0.04; piv.add(mn); }
      cuerpo.add(piv);
      return piv;
    };
    this.brazoI = miembro(-0.32, 1.5, 0.58, 0.14, mRopa, true);
    this.brazoD = miembro(0.32, 1.5, 0.58, 0.14, mRopa, true);
    this.piernaI = miembro(-0.12, 0.8, 0.8, 0.17, mPant);
    this.piernaD = miembro(0.12, 0.8, 0.8, 0.17, mPant);

    this.fase = 0;
    this.vy = 0;
    this.enSuelo = true;
    this.caido = false;
    this.giro = 0;
  }

  // entrada: x (derecha), z (adelante) relativos a la camara (yaw)
  andar(dt, ent, yaw, ciudad, esPeaton = false) {
    const g = this.grupo.position;
    if (this.caido) return;
    let mx = ent.x; let mz = ent.z;
    const largo = Math.hypot(mx, mz);
    let vel = 0;
    if (largo > 0) {
      mx /= largo; mz /= largo;
      // adelante = mirando desde la camara hacia el jugador
      const fx = -Math.sin(yaw); const fz = -Math.cos(yaw);
      const rx = -fz; const rz = fx;
      const dx = fx * mz + rx * mx;
      const dz = fz * mz + rz * mx;
      vel = esPeaton ? (ent.corre ? 4.2 : 1.4) : (ent.corre ? 6.8 : 3.2);
      const nx = g.x + dx * vel * dt; const nz = g.z + dz * vel * dt;
      // un eje y luego el otro: asi se resbala por las paredes
      if (!ciudad.macizo(nx, g.z, 0.32)) g.x = nx;
      if (!ciudad.macizo(g.x, nz, 0.32)) g.z = nz;
      const quiere = Math.atan2(dx, dz);
      let d = Math.atan2(Math.sin(quiere - this.giro), Math.cos(quiere - this.giro));
      this.giro += d * Math.min(1, dt * 12);
    }
    this.grupo.rotation.y = this.giro;

    // gravedad y salto
    const suelo = Math.max(ciudad.alturaEn(g.x, g.z), -0.45);
    if (ent.salta && this.enSuelo) { this.vy = 5.2; this.enSuelo = false; }
    this.vy -= 15 * dt;
    g.y += this.vy * dt;
    if (g.y <= suelo) { g.y = suelo; this.vy = 0; this.enSuelo = true; }

    // el balanceo: mas amplio y rapido corriendo
    if (vel > 0 && this.enSuelo) this.fase += dt * vel * 2.6;
    else this.fase *= Math.pow(0.001, dt);
    const amp = vel > 5 ? 0.9 : vel > 0 ? 0.55 : 0;
    const s = Math.sin(this.fase) * amp;
    this.brazoI.rotation.x = s; this.brazoD.rotation.x = -s;
    this.piernaI.rotation.x = -s; this.piernaD.rotation.x = s;
    this.cuerpo.position.y = vel > 0 ? Math.abs(Math.cos(this.fase)) * 0.05 : 0;
    this.cuerpo.rotation.x = vel > 5 ? 0.15 : 0;
    if (!this.enSuelo) { this.piernaI.rotation.x = -0.5; this.piernaD.rotation.x = 0.3; }
  }

  caer() {
    this.caido = true;
    this.cuerpo.rotation.x = -Math.PI / 2;
    this.cuerpo.position.y = 0.15;
  }
}

// ---------- coches ----------
export class Coche {
  constructor(color, tipo = 'turismo') {
    this.grupo = new THREE.Group();
    this.tipo = tipo;
    const furgo = tipo === 'furgo';
    const L = furgo ? 5.0 : 4.4; const A = 1.9;
    this.largo = L; this.ancho = A;
    const pintura = mat(color, { roughness: 0.35, metalness: 0.4 });
    const cristal = mat(0x1d2730, { roughness: 0.1, metalness: 0.6 });
    const negro = mat(0x151515);

    const chasis = caja(A, 0.62, L, pintura); chasis.position.y = 0.62;
    this.grupo.add(chasis);
    if (furgo) {
      const caja2 = caja(A * 0.98, 1.25, L * 0.72, pintura); caja2.position.set(0, 1.55, -L * 0.12);
      const cab = caja(A * 0.96, 0.95, L * 0.24, cristal); cab.position.set(0, 1.4, L * 0.33);
      this.grupo.add(caja2, cab);
    } else {
      const cab = caja(A * 0.86, 0.55, L * 0.5, cristal); cab.position.set(0, 1.18, -L * 0.04);
      const techo = caja(A * 0.84, 0.06, L * 0.42, pintura); techo.position.set(0, 1.47, -L * 0.04);
      this.grupo.add(cab, techo);
    }
    // faros y pilotos
    const faro = mat(0xfff2c0, { emissive: 0x88775a });
    const piloto = mat(0xc0201a, { emissive: 0x400000 });
    for (const s of [-1, 1]) {
      const f = caja(0.38, 0.16, 0.05, faro); f.position.set(s * A * 0.33, 0.72, L / 2);
      const p = caja(0.38, 0.14, 0.05, piloto); p.position.set(s * A * 0.33, 0.74, -L / 2);
      this.grupo.add(f, p);
    }
    // ruedas
    this.ruedas = [];
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const piv = new THREE.Group();
      piv.position.set(sx * (A / 2 - 0.05), 0.36, sz * L * 0.32);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14), negro);
      r.rotation.z = Math.PI / 2;
      r.castShadow = true;
      piv.add(r);
      this.grupo.add(piv);
      this.ruedas.push({ piv, r, delante: sz > 0 });
    }
    this.angulo = 0;
    this.velocidad = 0;
    this.giroVol = 0;
    this.derrape = 0;
  }

  colocar(x, z, ang) {
    this.grupo.position.set(x, 0, z);
    this.angulo = ang;
    this.grupo.rotation.y = ang;
  }

  // arcade, como el juego cenital: acelera, frena, gira segun la velocidad
  conducir(dt, e, ciudad) {
    const MAX = this.tipo === 'furgo' ? 30 : 42;      // m/s (108 / 150 km/h)
    if (e.gas) this.velocidad += (this.velocidad < 0 ? 22 : 11) * dt;
    else if (e.freno) this.velocidad -= (this.velocidad > 0 ? 24 : 7) * dt;
    else this.velocidad *= Math.pow(0.55, dt);
    if (e.mano) this.velocidad *= Math.pow(0.25, dt);
    this.velocidad = Math.max(-10, Math.min(MAX, this.velocidad));

    const quiere = (e.izq ? 1 : 0) - (e.der ? 1 : 0);
    this.giroVol += (quiere * 0.6 - this.giroVol) * Math.min(1, dt * 7);
    const v = this.velocidad;
    // girar sin moverse no se puede, y a tope se gira menos
    const factor = Math.min(1, Math.abs(v) / 6) * (1 - Math.min(0.55, Math.abs(v) / MAX * 0.55));
    this.angulo += this.giroVol * factor * Math.sign(v) * dt * (e.mano ? 2.6 : 1.7);
    this.derrape += ((e.mano && Math.abs(v) > 12 ? this.giroVol * 0.5 : 0) - this.derrape) * Math.min(1, dt * 3);
  }

  actualizar(dt, ciudad) {
    const g = this.grupo.position;
    const v = this.velocidad;
    if (Math.abs(v) > 0.01) {
      const ang = this.angulo + this.derrape;
      const nx = g.x + Math.sin(ang) * v * dt;
      const nz = g.z + Math.cos(ang) * v * dt;
      // las cuatro esquinas del coche contra lo macizo de la ciudad
      const choca = (x, z) => {
        const s = Math.sin(this.angulo); const c = Math.cos(this.angulo);
        for (const [a, b] of [[0.8, 2], [-0.8, 2], [0.8, -2], [-0.8, -2], [0, 2.2]]) {
          const px = x + c * a + s * b * (this.largo / 4.4); const pz = z - s * a + c * b * (this.largo / 4.4);
          if (ciudad.macizo(px, pz, 0.1)) return true;
        }
        return false;
      };
      if (!choca(nx, nz)) { g.x = nx; g.z = nz; }
      else if (!choca(nx, g.z)) { g.x = nx; this.velocidad *= 0.9; }
      else if (!choca(g.x, nz)) { g.z = nz; this.velocidad *= 0.9; }
      else this.velocidad = -v * 0.25;
      if (!this.conducido) this.velocidad *= Math.pow(0.3, dt);
    }
    const suelo = Math.max(ciudad.alturaEn(g.x, g.z), -0.45);
    g.y += (suelo - g.y) * Math.min(1, dt * 10);
    this.grupo.rotation.y = this.angulo;
    // las ruedas giran y las de delante tuercen
    for (const r of this.ruedas) {
      r.r.rotation.x += v * dt / 0.36;
      if (r.delante) r.piv.rotation.y = this.giroVol * 0.6;
    }
    // se inclina un poco en las curvas
    this.grupo.rotation.z = -this.giroVol * Math.min(1, Math.abs(v) / 25) * 0.08;
  }
}
