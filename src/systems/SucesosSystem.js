import { GameState } from '../core/GameState.js';
import { EventBus, EVT } from '../core/EventBus.js';

// SUCESOS DE LA CALLE. Cosas que pasan solas mientras paseas o conduces, como
// en los GTA: un maletin tirado, billetes volando, un ladron que huye, un
// paquete urgente o dos matones que vienen a por ti. Solo aparecen cuando no
// tienes otra cosa entre manos, duran poco y salen marcados en el minimapa.

const ENTRE = [30, 55];      // segundos entre uno y otro
const PRIMERO = 40;          // el primero, ya cogido el sitio

const azar = (a, b) => a + Math.random() * (b - a);
const entero = (a, b) => Math.round(azar(a, b) / 10) * 10;
const dist = (a, b) => Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);

// los dibujos, hechos por codigo una vez
function dibujo(scene, clave, w, h, pintar) {
  if (scene.textures.exists(clave)) return clave;
  const t = scene.textures.createCanvas(clave, w, h);
  pintar(t.getContext());
  t.refresh();
  return clave;
}
const caja = (c, color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

export class SucesosSystem {
  constructor(scene, map) {
    this.scene = scene;
    this.map = map;
    this.actual = null;
    this.cooldown = PRIMERO;
    this.ultimo = null;
    dibujo(scene, 'suceso-maletin', 24, 18, (c) => {
      caja(c, '#05060a', 7, 0, 10, 6); caja(c, '#6b4a2e', 9, 2, 6, 4);
      caja(c, '#05060a', 0, 4, 24, 14); caja(c, '#8a5f3a', 2, 6, 20, 10); caja(c, '#e8b54a', 10, 8, 4, 4);
    });
    dibujo(scene, 'suceso-billete', 16, 10, (c) => {
      caja(c, '#05060a', 0, 0, 16, 10); caja(c, '#8fd694', 1, 1, 14, 8); caja(c, '#3f7a4a', 6, 3, 4, 4);
    });
    dibujo(scene, 'suceso-paquete', 18, 18, (c) => {
      caja(c, '#05060a', 0, 0, 18, 18); caja(c, '#c9a06a', 2, 2, 14, 14); caja(c, '#d9584a', 8, 2, 3, 14); caja(c, '#d9584a', 2, 8, 14, 3);
    });
    dibujo(scene, 'marca-suceso', 32, 32, (c) => {
      c.fillStyle = '#05060a'; c.beginPath(); c.arc(16, 16, 16, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#5fd47a'; c.beginPath(); c.arc(16, 16, 13, 0, Math.PI * 2); c.fill();
      caja(c, '#05060a', 13, 7, 6, 12); caja(c, '#05060a', 13, 21, 6, 5);
    });
  }

  // ---------- para el HUD y el minimapa ----------

  puntos() {
    const a = this.actual;
    if (!a) return [];
    return a.objetos.filter((o) => o.enMapa).slice(0, 3).map((o) => ({ x: o.x, y: o.y, icono: 'marca-suceso', color: 0x5fd47a }));
  }

  get activo() { return !!(this.actual && this.actual.objetivo); }
  objectiveText() { return this.activo ? this.actual.texto : ''; }
  remainingTime() { return this.activo ? Math.max(0, this.actual.tiempo) : null; }
  get target() {
    if (!this.activo) return null;
    const o = this.actual.objetivo();
    return o ? { x: o.x, y: o.y } : null;
  }

  // ---------- el dia a dia ----------

  ocupado() {
    const s = this.scene;
    return !!((s.missions && s.missions.activa) || s.jobs.active || s.taxista.carrera
      || s.ambulanciaJob.carrera || s.justiciero.fugitivo || (s.carreras && s.carreras.activa)
      || s.encuentros.activo || (s.guerra && s.guerra.activo) || (s.robos && s.robos.activo)
      || GameState.wanted > 0);
  }

  update(dt, player, enCoche) {
    const a = this.actual;
    if (a) {
      // si te metes en otra cosa, lo que no hayas empezado desaparece
      if (this.scene.missions && this.scene.missions.activa) { this.cerrar(); return; }
      a.tiempo -= dt;
      a.paso(dt, player, enCoche);
      if (this.actual === a && a.tiempo <= 0) this.cerrar(a.tarde || null);
      return;
    }
    if (this.ocupado()) return;
    this.cooldown -= dt;
    if (this.cooldown <= 0) this.lanzar(player);
  }

  lanzar(player, cual = null) {
    const tipos = ['maletin', 'billetes', 'ladron', 'paquete', 'matones'].filter((t) => t !== this.ultimo);
    const tipo = cual || tipos[Math.floor(Math.random() * tipos.length)];
    const sitio = this.scene.encuentros.pickSpotEnRango(player, 260, 520);
    if (!sitio) { this.cooldown = 10; return; }
    this.ultimo = tipo;
    this.actual = { tipo, objetos: [], tiempo: 45, paso: () => {}, objetivo: null };
    this[tipo](sitio, player);
  }

  // cierra el suceso en marcha, con aviso si lo hay
  cerrar(aviso = null, tono = 'dim') {
    const a = this.actual;
    if (!a) return;
    for (const o of a.objetos) if (o.img) { this.scene.tweens.killTweensOf(o.img); o.img.destroy(); }
    this.actual = null;
    this.cooldown = azar(ENTRE[0], ENTRE[1]);
    if (aviso) EventBus.emit(EVT.NOTIFY, { text: aviso, tone: tono });
  }

  premio(pago, texto) {
    GameState.addMoney(pago, 'suceso');
    GameState.addReputation(1);
    this.cerrar(`${texto} +${pago} €`, 'money');
  }

  avisar(text) { EventBus.emit(EVT.NOTIFY, { text, tone: 'objective' }); }

  cosa(textura, x, y, enMapa = true) {
    const img = this.scene.add.image(x, y, textura).setDepth(y + 2);
    this.scene.tweens.add({ targets: img, scale: { from: 0.9, to: 1.3 }, duration: 520, yoyo: true, repeat: -1 });
    const o = { img, x, y, enMapa };
    this.actual.objetos.push(o);
    return o;
  }

  toca(o, player, enCoche) {
    return dist(o, player) < (enCoche ? 56 : 28);
  }

  // ---------- los cinco sucesos ----------

  maletin(sitio) {
    const m = this.cosa('suceso-maletin', sitio.x, sitio.y);
    const pago = entero(150, 400);
    this.actual.paso = (dt, player, enCoche) => {
      if (this.toca(m, player, enCoche)) this.premio(pago, 'Maletín recogido.');
    };
    this.actual.tarde = 'Alguien se ha llevado el maletín';
    this.avisar('Hay un maletín tirado cerca. Mira el minimapa');
  }

  billetes(sitio) {
    const a = this.actual;
    for (let i = 0; i < 10; i++) {
      const x = sitio.x + azar(-90, 90);
      const y = sitio.y + azar(-90, 90);
      if (this.map.isSolidPoint(x, y)) continue;
      this.cosa('suceso-billete', x, y).img.setAngle(azar(-60, 60));
    }
    const total = a.objetos.length;
    let cogidos = 0;
    a.tiempo = 30;
    a.paso = (dt, player, enCoche) => {
      for (let i = a.objetos.length - 1; i >= 0; i--) {
        const o = a.objetos[i];
        if (!this.toca(o, player, enCoche)) continue;
        this.scene.tweens.killTweensOf(o.img);
        o.img.destroy();
        a.objetos.splice(i, 1);
        cogidos++;
        GameState.addMoney(20, 'suceso');
      }
      if (cogidos && !a.objetos.length) this.premio(100, `¡Todos los billetes! ${cogidos * 20} € y de propina`);
    };
    a.tarde = 'El viento se ha llevado los billetes';
    if (!total) { this.cerrar(); return; }
    this.avisar('¡Billetes volando! Recógelos antes de que se los lleve el viento');
  }

  ladron(sitio, player) {
    const a = this.actual;
    const npcs = this.scene.npcs;
    const q = npcs.crearPandillero(sitio.x, sitio.y, null);
    q.armado = false;
    q.ladron = true;       // ni los testigos ni la policia se meten si le paras
    q.baseSpeed = 62;
    const marca = this.cosa('suceso-paquete', sitio.x, sitio.y - 24);
    marca.img.setDepth(6000);
    let huye = 0;
    a.tiempo = 40;
    a.paso = (dt, p) => {
      if (q.down) { this.premio(entero(200, 350), 'Ladrón cazado.'); return; }
      if (!npcs.people.includes(q) || dist(q, p) > 1100) { this.cerrar('El ladrón se te ha escapado'); return; }
      huye -= dt;
      if (huye <= 0 && !q.hostile) { huye = 0.8; q.flee(p.x, p.y, 1.5); }
      marca.x = q.x; marca.y = q.y;
      marca.img.setPosition(q.x, q.y - 26);
    };
    a.tarde = 'El ladrón se te ha escapado';
    this.avisar('¡Al ladrón! Alcánzale y túmbale');
  }

  paquete(sitio) {
    const a = this.actual;
    const caja1 = this.cosa('suceso-paquete', sitio.x, sitio.y);
    let destino = null;
    a.paso = (dt, player, enCoche) => {
      if (!destino) {
        if (!this.toca(caja1, player, enCoche)) return;
        const d = this.scene.encuentros.pickSpotEnRango(player, 900, 1500);
        if (!d) { this.cerrar(); return; }
        this.scene.tweens.killTweensOf(caja1.img);
        caja1.img.destroy();
        a.objetos.length = 0;
        destino = this.cosa('ring', d.x, d.y, false);
        const metros = dist(player, d);
        a.pago = entero(120 + metros / 5, 160 + metros / 4);
        a.tiempo = Math.round(14 + metros / 90);
        a.texto = 'Entrega el paquete urgente';
        a.objetivo = () => destino;
        a.tarde = 'Has llegado tarde con el paquete';
        this.avisar('Es urgente: llévalo al aro antes de que se acabe el tiempo');
        return;
      }
      if (this.toca(destino, player, enCoche)) this.premio(a.pago, 'Paquete entregado.');
    };
    this.avisar('Un paquete urgente sin repartidor. Recógelo');
  }

  matones(sitio) {
    const a = this.actual;
    const npcs = this.scene.npcs;
    // cerca: desde lejos pierden el interes
    sitio = this.scene.encuentros.pickSpotEnRango(this.scene.player, 170, 320) || sitio;
    const banda = [0, 1].map((i) => {
      const q = npcs.crearPandillero(sitio.x + i * 22, sitio.y, null);
      q.armado = false;
      q.ladron = true;     // es en defensa propia: no cuenta como delito
      q.rencor = true;
      q.hostile = true;
      return q;
    });
    a.tiempo = 40;
    a.paso = (dt, p) => {
      if (banda.every((q) => q.down)) { this.premio(entero(150, 300), 'Los matones, al suelo.'); return; }
      if (banda.every((q) => q.down || !npcs.people.includes(q) || dist(q, p) > 800)) this.cerrar('Has dado esquinazo a los matones');
    };
    this.avisar('¡Dos matones vienen a por ti!');
  }
}
