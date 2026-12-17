// El sonido se sintetiza en el navegador, pero si hay ficheros en /audio se
// usan ESOS en su lugar: un motor grabado de verdad no hay sintetizador que
// lo iguale. Ver SONIDOS-QUE-BAJAR.txt para la lista y los nombres exactos.
// Si el fichero no esta, el juego suena igual que antes y no falla nada.
// El navegador no deja arrancar el sonido sin que el jugador toque algo,
// asi que start() se llama con la primera tecla o el primer clic.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

class GameAudio {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.volume = 0.13;
    this.muestras = {};
  }

  start() {
    if (this.started) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;

    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);

    this.noise = this._makeNoise();
    this.muestras = {};
    this.tramosMotor = {};
    this.cargarMuestras();
    this._buildEngine();
    this._buildSkid();
    this._buildSiren();
    this.started = true;
  }

  // al esconder el juego (te llaman, cambias de pestaña) se calla todo
  dormir() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.started) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  _makeNoise() {
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // EL MOTOR. Antes era un zumbido de dos osciladores que subia de tono en
  // linea recta con la velocidad: sonaba a mosca, no a coche. Un motor de
  // verdad tiene VARIOS armonicos de la frecuencia de encendido, aire
  // (ruido filtrado) y, sobre todo, MARCHAS: las vueltas suben, cambia y
  // caen de golpe. Eso es lo que se oye como "de menos a mas".
  // Carga lo que haya en /audio. La lista viene de audio/lista.json para no
  // pedir ficheros que no existen y llenar la consola de errores: esa lista
  // la rehace `node herramientas/actualizar-audio.js` al meter sonidos.
  async cargarMuestras() {
    let nombres = [];
    try {
      const res = await fetch('audio/lista.json');
      if (!res.ok) return;
      nombres = await res.json();
    } catch (e) {
      return;
    }

    const CLAVES = {
      'motor-1.mp3': 'motor-1',
      'motor-2.mp3': 'motor-2',
      'motor-3.mp3': 'motor-3',
      'motor-4.mp3': 'motor-4',
      'motor-5.mp3': 'motor-5',
      'motor-6.mp3': 'motor-6',
      'motor-moto.mp3': 'motor-moto',
      'frenada.mp3': 'frenada',
      'choque.mp3': 'choque',
      'disparo-pistola.mp3': 'pistola',
      'disparo-escopeta.mp3': 'escopeta',
      'disparo-rifle.mp3': 'rifle',
      'disparo-sniper.mp3': 'sniper',
      'punetazo.mp3': 'golpe',
      'menu-mover.mp3': 'menu-mover',
      'menu-entrar.mp3': 'menu-entrar',
      'menu-atras.mp3': 'menu-atras',
      'menu-abrir.mp3': 'menu-abrir',
      'menu-cerrar.mp3': 'menu-cerrar',
    };
    for (const nombre of nombres) {
      const clave = CLAVES[nombre];
      if (!clave) continue;
      try {
        const res = await fetch(`audio/${nombre}`);
        if (!res.ok) continue;
        this.muestras[clave] = await this.ctx.decodeAudioData(await res.arrayBuffer());
        if (clave.startsWith('motor-')) {
          const tramo = this._tramoEstable(this.muestras[clave]);
          this.tramosMotor[clave] = tramo;
          // el bucle se hace SIN COSTURA: se funde el final con el principio,
          // asi no hay un "reinicio" audible en cada vuelta, que es lo que se
          // oia sobre todo al ir a tope (el bucle da mas vueltas por segundo)
          this.muestras[clave] = this._bucleSinCostura(this.muestras[clave], tramo);
          this.tramosMotor[clave] = { ini: 0, fin: this.muestras[clave].duration, gan: tramo.gan };
        }
      } catch (e) { /* si falla uno, el resto sigue */ }
    }
  }
  // C4: LAS GRABACIONES NO SON ESTABLES. Medido (RMS y cruces por cero cada
  // 0,25 s): motor-1 pasa de 298 a 1602 cruces dentro de la misma muestra,
  // motor-2 de 0,32 a 0,14 de volumen, motor-4 a la mitad. Reproducidas
  // enteras en bucle, el tono y el volumen "respiraban" por su cuenta aunque
  // la velocidad fuera constante, y eso se oia como un motor irregular. Aqui
  // se busca el tramo de 0,6 s MAS PLANO de cada muestra (poca variacion de
  // volumen y de tono) y solo ese se pone en bucle, cortado en cruces por
  // cero para que el empalme no haga clic.
  _tramoEstable(buf) {
    const d = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const largo = Math.floor(sr * clamp(buf.duration * 0.4, 0.6, 2.0));
    if (d.length < largo * 1.2) return { ini: 0, fin: buf.duration, gan: 1 };
    const sub = Math.floor(sr * 0.1);
    let mejor = { puntos: Infinity, a: 0 };
    for (let a = 0; a + largo <= d.length; a += Math.floor(sr * 0.05)) {
      const rms = [];
      const zcr = [];
      for (let b = a; b + sub <= a + largo; b += sub) {
        let e = 0;
        let z = 0;
        for (let i = b; i < b + sub; i++) {
          e += d[i] * d[i];
          if (i > b && (d[i] >= 0) !== (d[i - 1] >= 0)) z++;
        }
        rms.push(Math.sqrt(e / sub));
        zcr.push(z);
      }
      const media = (v) => v.reduce((x, y) => x + y, 0) / v.length;
      const desv = (v) => Math.sqrt(media(v.map((x) => (x - media(v)) ** 2)));
      const puntos = desv(rms) / (media(rms) || 1) + desv(zcr) / (media(zcr) || 1);
      if (puntos < mejor.puntos) mejor = { puntos, a };
    }
    // ajustar a cruces por cero ascendentes
    const alCruce = (i) => {
      for (let k = i; k < Math.min(d.length - 1, i + 800); k++) {
        if (d[k] < 0 && d[k + 1] >= 0) return k + 1;
      }
      return i;
    };
    const ini = alCruce(mejor.a);
    const fin = alCruce(mejor.a + largo);
    // el tramo plano puede ser de lo mas flojo de la grabacion: se compensa
    // para que cada motor suene tan fuerte como sonaba entero (y asi los
    // ajustes de volumen por vehiculo, ENGINES.vol, siguen valiendo)
    const rmsDe = (a, b) => {
      let e = 0;
      for (let i = a; i < b; i++) e += d[i] * d[i];
      return Math.sqrt(e / Math.max(1, b - a));
    };
    const gan = clamp(rmsDe(0, d.length) / (rmsDe(ini, fin) || 1), 0.6, 2.5);
    return { ini: ini / sr, fin: fin / sr, gan };
  }

  // Recorta [ini, fin) de la muestra y funde el final con el principio con
  // una curva de potencia constante, de modo que el ultimo instante enlaza con
  // el primero sin salto. Devuelve un buffer nuevo, ya listo para `loop`.
  _bucleSinCostura(buf, tramo) {
    const sr = buf.sampleRate;
    const d = buf.getChannelData(0);
    const a = Math.floor(tramo.ini * sr);
    const b = Math.floor(tramo.fin * sr);
    const n = b - a;
    if (n < sr * 0.3) return buf;
    const xf = Math.min(Math.floor(sr * 0.15), Math.floor(n / 3));
    const largo = n - xf;
    const out = this.ctx.createBuffer(1, largo, sr);
    const o = out.getChannelData(0);
    for (let i = 0; i < largo; i++) o[i] = d[a + i];
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      const entra = Math.sin(t * Math.PI / 2);
      const sale = Math.cos(t * Math.PI / 2);
      o[i] = d[a + i] * entra + d[a + largo + i] * sale;
    }
    return out;
  }

  // El motor grabado se reproduce EN BUCLE y se le cambia la velocidad de
  // reproduccion segun las vueltas: asi suenan los motores en los juegos de
  // coches desde siempre, y con la caja de cambios de aqui da el subir y
  // bajar de verdad. Cada vehiculo tiene su grabacion y su tono, asi que una
  // furgoneta y un deportivo no se parecen en nada.
  _ponerMotor(clave) {
    if (this.motorClave === clave) return;
    if (this.motorFuente) {
      try { this.motorFuente.stop(); } catch (e) { /* ya parado */ }
      this.motorFuente.disconnect();
      this.motorFuente = null;
    }
    this.motorClave = clave;
    const buf = this.muestras[clave];
    if (!buf) return;

    if (!this.motorGain) {
      this.motorGain = this.ctx.createGain();
      this.motorGain.gain.value = 0;
      this.motorGain.connect(this.master);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.motorGain);
    src.start();
    this.motorFuente = src;
  }
  // Suena una muestra suelta, con un poco de variacion de tono.
  //
  // OJO con las dos comprobaciones: el navegador no deja arrancar el sonido
  // hasta que tocas algo, y si el primer toque ES un disparo (el boton del
  // raton dispara), aqui todavia no hay ni contexto ni muestras. Sin esto,
  // pegar el primer tiro reventaba con un error en consola.
  soltar(clave, volumen = 1, tono = 1) {
    if (!this.started || !this.muestras) return false;
    const buf = this.muestras[clave];
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = tono * (0.94 + Math.random() * 0.12);
    const g = this.ctx.createGain();
    g.gain.value = volumen;
    src.connect(g);
    g.connect(this.master);
    src.start();
    return true;
  }

  _buildEngine() {
    const ctx = this.ctx;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;

    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 420;
    this.engFilter.Q.value = 1.4;

    // tres armonicos: el cuerpo, el timbre y el zumbido de arriba
    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 50;

    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    this.osc2.frequency.value = 25;

    this.osc3 = ctx.createOscillator();
    this.osc3.type = 'sawtooth';
    this.osc3.frequency.value = 150;

    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0.5;
    this.osc2.connect(this.subGain);

    this.armGain = ctx.createGain();
    this.armGain.gain.value = 0.12;
    this.osc3.connect(this.armGain);
    this.engWave = 'sawtooth';

    // el aire del escape: ruido pasado por un paso banda que se abre con las
    // vueltas. Es lo que quita la sensacion de sintetizador barato.
    const aire = ctx.createBufferSource();
    aire.buffer = this.noise;
    aire.loop = true;
    this.aireFiltro = ctx.createBiquadFilter();
    this.aireFiltro.type = 'bandpass';
    this.aireFiltro.frequency.value = 500;
    this.aireFiltro.Q.value = 0.9;
    this.aireGain = ctx.createGain();
    this.aireGain.gain.value = 0;
    aire.connect(this.aireFiltro);
    this.aireFiltro.connect(this.aireGain);
    this.aireGain.connect(this.engGain);
    aire.start();

    this.osc1.connect(this.engFilter);
    this.subGain.connect(this.engFilter);
    this.armGain.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.master);

    this.osc1.start();
    this.osc2.start();
    this.osc3.start();

    this.marcha = 0;
    this.vueltas = 0;
  }
  _buildSkid() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;

    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1900;
    this.skidFilter.Q.value = 1.4;

    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;

    src.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.master);
    src.start();
  }

  // Sirena: dos tonos que se alternan, como una de verdad. Suena mas fuerte
  // cuanto mas cerca tienes a la patrulla, asi que te avisa de por donde
  // vienen aunque no los veas en pantalla.
  _buildSiren() {
    const ctx = this.ctx;
    this.sirGain = ctx.createGain();
    this.sirGain.gain.value = 0;

    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = 2100;

    this.sirOsc = ctx.createOscillator();
    this.sirOsc.type = 'square';
    this.sirOsc.frequency.value = 620;

    this.sirOsc.connect(filtro);
    filtro.connect(this.sirGain);
    this.sirGain.connect(this.master);
    this.sirOsc.start();
  }

  siren(level) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const l = clamp(level, 0, 1);
    this.sirGain.gain.setTargetAtTime(l * 0.055, t, 0.12);
    if (l <= 0) return;
    const alto = Math.floor(t * 2.4) % 2 === 0;
    this.sirOsc.frequency.setTargetAtTime(alto ? 760 : 570, t, 0.015);
  }

  // perfil = uno de ENGINES. Al ralenti suena muy bajito y va creciendo con
  // la velocidad, en volumen y en tono a la vez.
  // Cinco marchas. Dentro de cada una las vueltas van de 0,25 a 1 y al saltar
  // a la siguiente caen de golpe: ese diente de sierra es el sonido de un
  // coche acelerando, y sin el todo suena igual a 20 que a 120.
  _vueltasDe(r) {
    const MARCHAS = 5;
    const tramo = 1 / MARCHAS;
    const marcha = Math.min(MARCHAS - 1, Math.floor(r / tramo));
    const dentro = (r - marcha * tramo) / tramo;
    // las marchas largas de arriba estiran menos que las cortas de abajo
    const alto = 0.34 + 0.66 * Math.pow(dentro, 0.8);
    return { marcha, vueltas: marcha === 0 ? 0.2 + dentro * 0.8 : alto };
  }

  // Vueltas del motor en 0..1 segun la velocidad (0 parado, 1 a tope). Una
  // sola curva suave, sin saltos: es lo que hace que suene "de menos a mas".
  //
  // REDLINE: a partir del 95 % de la velocidad el tono se queda CLAVADO en
  // su maximo en vez de seguir subiendo (o temblar con cada pequeño cambio
  // de velocidad). Era justo lo que sonaba mal "al llegar al maximo".
  _vueltasContinuas(r) {
    const REDLINE = 0.95;
    return Math.pow(clamp(r, 0, REDLINE) / REDLINE, 0.85);
  }

  engine(on, ratio, throttle, perfil = null) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const r = clamp(ratio, 0, 1);
    const p = perfil || { base: 46, range: 155, wave: 'sawtooth', body: 0.5, bright: 2300, vol: 1 };

    // con el motor grabado, el sintetizado se calla y manda la muestra
    const perfilMuestra = perfil && perfil.muestra;
    if (perfilMuestra && this.muestras[perfilMuestra]) {
      this._ponerMotor(perfilMuestra);
      const t2 = this.ctx.currentTime;
      const r2 = clamp(ratio, 0, 1);
      // C4: EL MOTOR SUBE DE FORMA CONTINUA CON LA VELOCIDAD. Antes habia
      // cinco marchas: las vueltas subian y caian de golpe al cambiar (y el
      // volante se cortaba), asi que acelerar sonaba a trompicones, sobre
      // todo en la ambulancia, la patrulla y las furgonetas, que llegan a
      // la marcha de arriba en nada. Ahora tono y volumen son una curva
      // suave de la velocidad real, sin escalones.
      const vueltas = this._vueltasContinuas(r2);
      // al pisar el acelerador sube un pelin (se nota que empujas), con un
      // tiempo de subida lento para que no sea un salto
      // a tope (redline) el pedal ya no cambia nada: el sonido se queda FIJO
      const libre = 1 - Math.pow(vueltas, 6);
      const empuje = throttle ? 1 : 0;
      this.empujeSuave = (this.empujeSuave || 0) + (empuje - (this.empujeSuave || 0)) * 0.08;
      const push = this.empujeSuave * libre;
      const tono = (perfil.tono || 1) * (0.85 + vueltas * 0.65 + push * 0.03);
      this.motorFuente.playbackRate.setTargetAtTime(tono, t2, 0.12);
      // VOLUMEN: antes 0,10 a 0,46 ("ensordecedor", Pablo): ahora menos de la
      // mitad. El ralenti se oye como el de un coche normal parado y sube
      // suave hasta un tope bajo.
      const NIVEL_RALENTI = 0.07;
      const NIVEL_TOPE = 0.19;
      const nivel = NIVEL_RALENTI + (NIVEL_TOPE - NIVEL_RALENTI) * vueltas + push * 0.01;
      const tr = this.tramosMotor && this.tramosMotor[perfilMuestra];
      const gan = tr && tr.gan ? tr.gan : 1;
      this.motorGain.gain.setTargetAtTime(on ? nivel * (perfil.vol || 1) * gan : 0, t2, 0.12);
      if (this.engGain) this.engGain.gain.setTargetAtTime(0, t2, 0.1);
      const caja2 = { vueltas };

      // LA ASPEREZA, encima de la grabacion. Normalmente con muestra se
      // calla todo lo sintetizado, pero la grabacion de la moto no tiene
      // NADA por encima de 400 Hz (medido: 0%) y una moto raspa. Sin esto es
      // un zumbido grave y ya. El `aire` es ruido filtrado que se abre con
      // las vueltas, asi que rasca mas cuanto mas acelera.
      if (this.aireGain) {
        const rasp = on ? (perfil.aire || 0) * (0.25 + caja2.vueltas * 0.75) : 0;
        this.aireGain.gain.setTargetAtTime(rasp, t2, 0.1);
        this.aireFiltro.frequency.setTargetAtTime(
          (perfil.aireHz || 900) + caja2.vueltas * 1600, t2, 0.1
        );
      }
      return;
    }
    if (this.motorGain) this.motorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    if (this.engWave !== p.wave) {
      this.engWave = p.wave;
      this.osc1.type = p.wave;
    }

    // sin marchas: las vueltas son una curva continua de la velocidad
    const rpm = this._vueltasContinuas(r);
    const corte = 1;
    const cambio = false;
    // parado y sin acelerar, el sintetizado tambien baja (ver el motor grabado)
    const quieto = !throttle && r < 0.03;
    const level = on
      ? (quieto ? 0.006 : 0.011 + rpm * 0.031 + (throttle ? 0.008 : 0)) * p.vol * corte
      : 0;
    this.engGain.gain.setTargetAtTime(level, t, 0.09);
    this.subGain.gain.setTargetAtTime(p.body, t, 0.12);
    this.armGain.gain.setTargetAtTime(0.05 + rpm * 0.16, t, 0.09);

    const freq = p.base + rpm * p.range;
    const suavizado = 0.07;
    this.osc1.frequency.setTargetAtTime(freq, t, suavizado);
    this.osc2.frequency.setTargetAtTime(freq * 0.5, t, suavizado);
    this.osc3.frequency.setTargetAtTime(freq * 3, t, suavizado);

    this.engFilter.frequency.setTargetAtTime(
      300 + rpm * p.bright + (throttle ? 340 : 0), t, 0.08
    );
    // el aire solo se oye de verdad cuando el coche va lanzado
    this.aireGain.gain.setTargetAtTime(on ? 0.05 + r * 0.5 : 0, t, 0.12);
    this.aireFiltro.frequency.setTargetAtTime(340 + r * 1900, t, 0.1);
  }
  skid(amount) {
    if (!this.started) return;
    const a = clamp(amount, 0, 1);

    // con grabacion, la frenada se dispara al empezar a derrapar y no se
    // repite hasta que el coche deja de hacerlo: en bucle sonaba a sierra
    if (this.muestras.frenada) {
      if (a > 0.45 && !this.derrapando) {
        this.derrapando = true;
        this.soltar('frenada', 0.5);
      } else if (a < 0.2) {
        this.derrapando = false;
      }
      this.skidGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      return;
    }
    this.skidGain.gain.setTargetAtTime(a * 0.07, this.ctx.currentTime, 0.05);
    this.skidFilter.frequency.setTargetAtTime(1500 + a * 900, this.ctx.currentTime, 0.08);
  }

  crash(intensity) {
    if (!this.started) return;
    if (this.soltar('choque', clamp(intensity, 0.15, 1) * 0.9)) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const a = clamp(intensity, 0.15, 1);

    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(60 + 120 * a, t);
    thump.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.45 * a, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    thump.connect(tg);
    tg.connect(this.master);
    thump.start(t);
    thump.stop(t + 0.32);

    const metal = ctx.createBufferSource();
    metal.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100 + 900 * a;
    bp.Q.value = 0.9;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(0.3 * a, t);
    mg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    metal.connect(bp);
    bp.connect(mg);
    mg.connect(this.master);
    metal.start(t);
    metal.stop(t + 0.26);
  }

  notes(freqs, step = 0.09, type = 'triangle', gain = 0.16) {
    if (!this.started) return;
    const ctx = this.ctx;
    freqs.forEach((f, i) => {
      const t = ctx.currentTime + i * step;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + step + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + step + 0.2);
    });
  }

  // EL SONIDO DE LOS MENUS.
  //
  // Esto se ha hecho DOS veces. La primera fue de oido, suponiendo que los
  // menus de aquellos juegos hacian un golpe seco de nudillo. Despues se
  // pudo MEDIR un sonido de referencia y resulto que no: son PITIDOS CORTOS
  // con armonico, que duran unos 300 ms. Los numeros de la referencia:
  //
  //   navegar  300 ms · centro espectral 1.649 Hz · tono en 560 Hz con
  //            armonico en 1.109 (el doble justo)
  //            energia: 23% por debajo de 200 Hz, 59% entre 200 y 800,
  //                     11% de 800 a 2k, 7% de 2k a 6k
  //   el otro  300 ms · centro 1.144 Hz · tono en 355 Hz
  //            energia: 85% entre 200 y 800
  //
  // De ahi salen las tres piezas que lleva cada pitido, y ninguna sobra:
  //   · el TONO, que es el 60-85% de la energia y lo que reconoces;
  //   · el ARMONICO al doble de frecuencia, que es lo que hace que suene a
  //     aparato y no a flauta;
  //   · un SUELO GRAVE flojito (ese 23% de abajo) que le da cuerpo, y una
  //     pizca de ruido de 8 ms arriba, que es el borde del pitido.
  //
  // El tono cae un 12% mientras suena. Clavado en una nota suena a piano.
  //
  // `retraso` se programa con el reloj del audio, no con setTimeout: un
  // setTimeout llega cuando el navegador puede, y esa holgura se oye.
  _pitidoMenu({ base, dur, gain, armonico = 0.38, grave = 0.22, ruido = 0.06, retraso = 0 }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + retraso;
    const fin = t + dur;

    const salida = ctx.createGain();
    salida.gain.value = 1;
    salida.connect(this.master);

    const voz = (freq, amp, tipo) => {
      if (amp <= 0) return;
      const o = ctx.createOscillator();
      o.type = tipo;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.88, fin);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, fin);
      o.connect(g);
      g.connect(salida);
      o.start(t);
      o.stop(fin + 0.05);
    };

    voz(base, 1, 'triangle');
    voz(base * 1.98, armonico, 'square');   // 560 -> 1.109: el doble justo
    voz(base / 6, grave, 'sine');           // el suelo de debajo de 200 Hz

    // el borde: 8 ms de ruido arriba. Arranca en un punto al azar del buffer
    // para que dos pulsaciones seguidas no salgan calcadas.
    if (ruido > 0) {
      const filo = ctx.createBufferSource();
      filo.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 0.8;
      const fg = ctx.createGain();
      fg.gain.setValueAtTime(gain * ruido, t);
      fg.gain.exponentialRampToValueAtTime(0.0001, t + 0.008);
      filo.connect(bp);
      bp.connect(fg);
      fg.connect(salida);
      filo.start(t, Math.random());
      filo.stop(t + 0.03);
    }
  }

  // Moverse por las opciones: este es el que se compara con la referencia,
  // asi que sus numeros salen de medir, no de gusto. `grave` esta alto y
  // `armonico` bajo a proposito: la primera version tenia un 7% de energia
  // por debajo de 200 Hz cuando la referencia tiene un 23%, y un 22% entre
  // 800 y 2k cuando la referencia tiene un 11%. Sonaba fino y sin cuerpo.
  menuMove() {
    if (!this.started) return;
    if (this.soltar('menu-mover', 0.8)) return;
    this._pitidoMenu({ base: 560, dur: 0.45, gain: 0.2, armonico: 0.27, grave: 0.5, ruido: 0.12 });
  }

  // entrar: el mismo aparato pero mas grave, que es como se distingue un
  // "has elegido" de un "te has movido" sin cambiar de familia de sonido
  menuSelect() {
    if (!this.started) return;
    if (this.soltar('menu-entrar', 0.9)) return;
    this._pitidoMenu({ base: 355, dur: 0.5, gain: 0.26, armonico: 0.3, grave: 0.28 });
  }

  // volver o cancelar: mas grave aun y mas corto, el gesto contrario
  menuBack() {
    if (!this.started) return;
    if (this.soltar('menu-atras', 0.8)) return;
    this._pitidoMenu({ base: 270, dur: 0.4, gain: 0.22, armonico: 0.26, grave: 0.22 });
  }

  // ABRIR Y CERRAR UNA PANTALLA (el mapa, la pausa, el mostrador). Son dos
  // pitidos encadenados: al abrir sube y al cerrar baja. Asi la pantalla
  // "entra" y "sale", que es la mitad de la sensacion.
  menuOpen() {
    if (!this.started) return;
    if (this.soltar('menu-abrir', 0.85)) return;
    this._pitidoMenu({ base: 340, dur: 0.16, gain: 0.2, armonico: 0.3, ruido: 0.05 });
    this._pitidoMenu({ base: 560, dur: 0.26, gain: 0.22, armonico: 0.34, retraso: 0.075 });
  }

  menuClose() {
    if (!this.started) return;
    if (this.soltar('menu-cerrar', 0.85)) return;
    this._pitidoMenu({ base: 560, dur: 0.14, gain: 0.18, armonico: 0.3, ruido: 0.05 });
    this._pitidoMenu({ base: 300, dur: 0.24, gain: 0.2, armonico: 0.26, grave: 0.1, retraso: 0.07 });
  }

  pickup() { this.notes([523.25, 659.25], 0.07); }
  delivered() { this.notes([523.25, 659.25, 783.99], 0.085); }
  newJob() { this.notes([392, 523.25], 0.1); }
}

export const Audio = new GameAudio();
