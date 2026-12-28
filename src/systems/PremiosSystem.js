import { GameState } from '../core/GameState.js';
import { EventBus, EVT } from '../core/EventBus.js';
import { Audio } from '../core/Audio.js';
import { TACTIL } from '../core/Tactil.js';
import { LOGROS } from '../config/logros.js';

// PREMIOS POR JUGAR BONITO: derrapar, pasar rozando y saltar van sumando a un
// bote que se multiplica mientras encadenas. Si te estampas, se pierde. Aqui
// tambien viven los logros, el premio diario y la vibracion del movil.

const VENTANA = 4;      // segundos para encadenar el siguiente
const TOPE = 300;       // lo maximo que paga un bote (que el dinero siga costando)

export const vibrar = (patron) => { if (TACTIL && navigator.vibrate) navigator.vibrate(patron); };

const hoy = (resta = 0) => {
  const d = new Date(Date.now() - resta * 86400000);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// TRES RETOS DISTINTOS CADA DIA, sacados de esta bolsa segun la fecha
const RETOS = [
  { id: 'derrape', texto: 'Derrapa 5 veces', meta: 5, premio: 200 },
  { id: 'pelos', texto: 'Pasa rozando 5 coches', meta: 5, premio: 250 },
  { id: 'reparto', texto: 'Haz 3 repartos', meta: 3, premio: 300 },
  { id: 'mision', texto: 'Cumple 2 misiones', meta: 2, premio: 400 },
  { id: 'fuga', texto: 'Escapa de la policia', meta: 1, premio: 300 },
  { id: 'combo', texto: 'Encadena un x3', meta: 1, premio: 200 },
];
const DE_QUE = { DERRAPE: 'derrape', 'POR LOS PELOS': 'pelos' };

export class PremiosSystem {
  constructor(scene) {
    this.scene = scene;
    this.bote = 0;
    this.golpes = 0;
    this.resto = 0;
    this.derrape = 0;
    this.coche = null;
    this.revision = 3;
    this.fuga = 0;
    this.estrellas = 0;
    this.tiempoFuga = 0;

    const oyentes = [
      [EVT.VEHICLE_CRASHED, ({ vehicle, otro, impact }) => {
        const mio = this.scene.drivingVehicle;
        if (!mio || (vehicle !== mio && otro !== mio) || impact < 90) return;
        vibrar(Math.min(90, Math.round(impact / 5)));
        this.perder();
      }],
      [EVT.PED_HIT, ({ culpaDelJugador }) => { if (culpaDelJugador) { vibrar(40); this.perder(); } }],
      [EVT.PLAYER_HURT, () => vibrar(30)],
      [EVT.PLAYER_DEAD, () => { this.perder(); this.fugaAnulada = true; }],
      [EVT.PLAYER_BUSTED, () => { this.perder(); this.fugaAnulada = true; }],
      [EVT.JOB_DONE, () => this.avanzar('reparto')],
      [EVT.MISSION_END, ({ ok }) => {
        if (!ok) return;
        this.avanzar('mision');
        vibrar([40, 60, 40, 60, 120]);
        this.scene.lentoHasta = this.scene.time.now + 1100;   // camara lenta un instante
      }],
    ];
    oyentes.forEach(([e, f]) => EventBus.on(e, f));
    scene.events.once('shutdown', () => oyentes.forEach(([e, f]) => EventBus.off(e, f)));

    this.racha();
  }

  // entrar cada dia tiene premio, y crece hasta el septimo
  racha() {
    const r = GameState.flags.racha;
    if (r && r.fecha === hoy()) return;
    const dias = r && r.fecha === hoy(1) ? r.dias + 1 : 1;
    GameState.flags.racha = { fecha: hoy(), dias };
    if (!r) return;
    const premio = 50 * Math.min(dias, 7);
    this.scene.time.delayedCall(3500, () => {
      GameState.addMoney(premio, 'racha');
      EventBus.emit(EVT.BIG_MESSAGE, {
        title: dias > 1 ? `${dias} DIAS SEGUIDOS` : 'PREMIO DEL DIA',
        subtitle: `+${premio} €  ·  vuelve mañana y sera mayor`, color: '#e8b54a',
      });
    });
  }

  sumar(nombre, puntos) {
    this.bote += puntos;
    this.golpes++;
    this.resto = VENTANA;
    this.ultimo = `${nombre} +${puntos}`;
    if (DE_QUE[nombre]) this.avanzar(DE_QUE[nombre]);
    if (this.mult >= 3) this.avanzar('combo');
    Audio.notes([440 + 80 * Math.min(8, this.golpes), 660 + 90 * Math.min(8, this.golpes)], 0.05, 'square', 0.05);
    if (this.mult >= 5) GameState.flags.comboMaximo = true;
    this.avisar();
  }

  get mult() { return Math.min(5, 1 + Math.floor(this.golpes / 2)); }

  avisar(extra) {
    EventBus.emit('combo:hud', extra || (this.bote ? {
      texto: `${this.ultimo}   x${this.mult}`, total: Math.min(TOPE, this.bote * this.mult), resto: this.resto / VENTANA,
    } : null));
  }

  cobrar() {
    if (!this.bote) return;
    const total = Math.min(TOPE, this.bote * this.mult);
    this.bote = this.golpes = 0;
    GameState.addMoney(total, 'estilo');
    this.avisar({ cobrado: total });
  }

  perder() {
    this.derrape = 0;
    for (const v of this.scene.vehicles) v.rozando = 0;
    if (!this.bote) return;
    this.bote = this.golpes = 0;
    this.avisar({ perdido: true });
  }

  // los de hoy, con lo que llevas de cada uno
  retos() {
    let r = GameState.flags.retos;
    if (!r || r.fecha !== hoy()) r = GameState.flags.retos = { fecha: hoy(), llevas: {} };
    const dia = Math.floor(Date.now() / 86400000);
    return [0, 1, 2].map((i) => {
      const reto = RETOS[(dia + i * 2) % RETOS.length];
      return { ...reto, llevas: Math.min(reto.meta, r.llevas[reto.id] || 0) };
    });
  }

  avanzar(id) {
    const reto = this.retos().find((x) => x.id === id);
    if (!reto || reto.llevas >= reto.meta) return;
    GameState.flags.retos.llevas[id] = reto.llevas + 1;
    if (reto.llevas + 1 < reto.meta) return;
    GameState.addMoney(reto.premio, 'reto');
    const hechos = this.retos().filter((x) => x.llevas >= x.meta).length;
    EventBus.emit('logro', { titulo: 'RETO HECHO', nombre: reto.texto, premio: reto.premio, llevas: hechos, de: 3 });
  }

  // LA FUGA: mientras te buscan sube un bote, y solo lo cobras si te escapas
  perseguido(dt) {
    const n = GameState.wanted;
    if (n > 0) {
      if (this.fugaAnulada) return;
      this.estrellas = Math.max(this.estrellas, n);
      this.tiempoFuga += dt;
      this.fuga = Math.min(600, this.fuga + dt * n * n);
      if (this.estrellas >= 2) EventBus.emit('fuga:hud', Math.round(this.fuga));
      return;
    }
    if (this.estrellas) {
      const premio = Math.round(this.fuga);
      if (!this.fugaAnulada && this.estrellas >= 2 && this.tiempoFuga > 15) {
        GameState.addMoney(premio, 'fuga');
        this.avanzar('fuga');
        EventBus.emit(EVT.BIG_MESSAGE, { title: 'TE HAS ESCAPADO', subtitle: `+${premio} €`, color: '#8fd694' });
      }
      EventBus.emit('fuga:hud', 0);
    }
    this.fuga = this.estrellas = this.tiempoFuga = 0;
    this.fugaAnulada = false;
  }

  update(dt) {
    this.perseguido(dt);
    this.revision -= dt;
    if (this.revision <= 0) { this.revision = 2.5; this.mirarLogros(); }

    const v = this.scene.drivingVehicle;
    if (!v) {
      if (this.coche) this.cobrar();   // te bajas: se cobra
      this.coche = null;
      this.derrape = 0;
      return;
    }
    this.coche = v;

    if (!v.enElAire && v.lateral > 70 && v.speed > 130) {
      this.derrape += dt;
      if (this.bote) this.resto = VENTANA;
    } else if (this.derrape > 0) {
      if (this.derrape > 0.7) this.sumar('DERRAPE', Math.round(this.derrape * 3));
      this.derrape = 0;
    }

    // pasar rozando: cerca y deprisa, y salir sin tocarlo
    const ahora = this.scene.time.now;
    for (const o of this.scene.vehicles) {
      if (o === v || !o.ai) continue;
      const d = Phaser.Math.Distance.Between(o.x, o.y, v.x, v.y);
      if (d < 60 && Math.hypot(v.vx - o.vx, v.vy - o.vy) > 170) {
        if (!o.rozando && ahora > (o.premiadoHasta || 0)) o.rozando = ahora;
      } else if (o.rozando && d > 80) {
        if (ahora - o.rozando < 1500) { o.premiadoHasta = ahora + 8000; this.sumar('POR LOS PELOS', 6); }
        o.rozando = 0;
      }
    }

    if (this.bote) {
      this.resto -= dt;
      if (this.resto <= 0) this.cobrar(); else this.avisar();
    }
  }

  mirarLogros() {
    const hechos = GameState.flags.logros || {};
    const l = LOGROS.find((x) => !hechos[x.id] && x.cumple(GameState));
    if (!l) return;
    GameState.flags.logros = { ...hechos, [l.id]: true };
    GameState.addMoney(l.premio, 'logro');
    EventBus.emit('logro', { ...l, llevas: Object.keys(GameState.flags.logros).length, de: LOGROS.length });
  }
}
