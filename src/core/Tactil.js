import { Audio } from './Audio.js';
import { SaveSystem } from './SaveSystem.js';
import { traducirTextos } from './textosTactil.js';
import { CSS_TACTIL } from './tactilEstilo.js';
import { PANTALLAS, MENU_CIUDAD } from './tactilPantallas.js';

// LOS CONTROLES DEL MOVIL, para TODO el juego.
//
// No hay una version movil de cada pantalla. Los botones PULSAN LAS MISMAS
// TECLAS que el teclado (mandan al navegador un evento de teclado igual al de
// verdad), asi que las veinte pantallas funcionan sin saber que existe esto.
// Lo unico que hay que decidir es QUE BOTONES salen en cada momento: eso es
// tactilPantallas.js. Los textos que nombran teclas, en textosTactil.js.
//
// Los botones son HTML por encima del juego y no dibujos de Phaser, porque
// los moviles son mas alargados que el juego (16:9) y a los lados sobran dos
// bandas negras: ahi, o medio dentro, caen los pulgares sin tapar la ciudad.
//
// Para verlo en el ordenador:  http://localhost:5174/?tactil=1

function detectar() {
  const forzado = /[?&]tactil=([01])/.exec(window.location.search);
  if (forzado) return forzado[1] === '1';
  return navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;
}

// Se decide una vez al arrancar. Un portatil con pantalla tactil y raton
// cuenta como ordenador: su puntero principal es el raton.
export const TACTIL = detectar();

// En el movil, acercar la camara de una pantalla (menus, listas) a lo que
// importa de ella: el trozo de `alto` px de alto que hay alrededor de (x, y).
export function acercar(escena, alto, x = 640, y = 360) {
  if (!TACTIL) return;
  escena.cameras.main.setZoom(720 / alto).centerOn(x, y);
}

const TECLAS = {
  W: 87, A: 65, S: 83, D: 68, E: 69, F: 70, Q: 81, C: 67, J: 74, K: 75, L: 76,
  M: 77, N: 78, P: 80, R: 82, B: 66, T: 84,
  TAB: 9, ENTER: 13, SHIFT: 16, ESC: 27, SPACE: 32, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40,
};
const NOMBRES = {
  TAB: 'Tab', ENTER: 'Enter', SHIFT: 'Shift', ESC: 'Escape', SPACE: ' ',
  UP: 'ArrowUp', DOWN: 'ArrowDown', LEFT: 'ArrowLeft', RIGHT: 'ArrowRight',
};

const FLECHA = {
  arriba: 'M10 4 18 16H2z', abajo: 'M10 16 2 4h16z', izq: 'M4 10 16 2v16z', der: 'M16 10 4 18V2z',
};
const svg = (f) => `<svg viewBox="0 0 20 20"><path d="${FLECHA[f]}"/></svg>`;

const FOTOGRAMAS_MINIMOS = 2;   // lo que dura abajo una tecla, por corto que sea el toque
const RITMO_DISPARO = 90;       // ms entre pulsaciones manteniendo DISPARAR
const SENO_DIAGONAL = 0.38;     // a partir de aqui una direccion cuenta tambien de lado

class ControlesTactiles {
  constructor() {
    this.game = null;
    // hacia donde empuja el pulgar: lo lee CityScene para andar en cualquier
    // direccion y no solo en ocho
    this.eje = null;
    this.fotograma = 0;
    this.bajadas = new Map();      // tecla -> fotograma en que se pulso
    this.porSoltar = new Set();
    this.botones = new Map();
    this.iconos = {};
    this.dedo = null;              // el que lleva la palanca o el volante
    this.rumbo = new Set();        // teclas de direccion pulsadas ahora
    this.firma = '';
    this.modo = '';
  }

  montar(game) {
    if (!TACTIL) return;
    this.game = game;
    traducirTextos();

    const estilo = document.createElement('style');
    estilo.textContent = CSS_TACTIL;
    document.head.appendChild(estilo);

    this.capa = document.createElement('div');
    this.capa.id = 'tactil';
    this.capa.innerHTML = '<div class="zona"></div><div class="base"><div class="pomo"></div></div>'
      + `<div class="volante"><i>${svg('izq')}</i><i>${svg('der')}</i></div>`
      + '<div class="fila"></div><div class="arriba"></div><div class="lado"></div><div class="menu"></div>';
    document.body.appendChild(this.capa);
    const q = (s) => this.capa.querySelector(s);
    this.zona = q('.zona');
    this.base = q('.base');
    this.pomo = q('.pomo');
    this.volante = q('.volante');
    this.fila = q('.fila');
    this.arriba = q('.arriba');
    this.lado = q('.lado');
    this.menu = q('.menu');

    for (const [tecla, texto] of MENU_CIUDAD) {
      const b = document.createElement('button');
      b.innerHTML = `<span>${texto}</span>`;
      b.addEventListener('click', () => { this.abrirMenu(false); this.toque(tecla); });
      this.menu.appendChild(b);
    }
    this.menu.addEventListener('click', (e) => { if (e.target === this.menu) this.abrirMenu(false); });

    this.girar = document.createElement('div');
    this.girar.id = 'girar';
    this.girar.innerHTML = '<i></i><div>GIRA EL MOVIL PARA JUGAR</div>';
    document.body.appendChild(this.girar);

    // Phaser escucha los toques en TODA la ventana, no solo en el lienzo: sin
    // esto, pulsar un boton seria tambien tocar la ciudad que hay debajo
    for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'mousemove']) {
      this.capa.addEventListener(t, (e) => {
        e.stopPropagation();
        // dentro del menu hace falta el click de verdad
        if (e.cancelable && !this.menu.contains(e.target)) e.preventDefault();
      }, { passive: false });
    }
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    this.escucharPalanca();
    this.mirar();
    this.colocar();
    window.addEventListener('resize', () => this.colocar());
    window.addEventListener('blur', () => this.soltarTodo());
    document.addEventListener('pointerup', () => this.primerToque());
    game.events.on('poststep', () => this.cadaFotograma());
  }

  // ---------- teclas ----------

  mandar(tipo, tecla) {
    const codigo = TECLAS[tecla];
    const ev = new KeyboardEvent(tipo, {
      key: NOMBRES[tecla] || tecla.toLowerCase(), keyCode: codigo, which: codigo, bubbles: true, cancelable: true,
    });
    if (ev.keyCode !== codigo) Object.defineProperty(ev, 'keyCode', { value: codigo });
    window.dispatchEvent(ev);
  }

  bajar(tecla) {
    this.porSoltar.delete(tecla);
    if (this.bajadas.has(tecla)) return;
    this.bajadas.set(tecla, this.fotograma);
    this.mandar('keydown', tecla);
  }

  // Un toque rapido puede empezar y acabar en el mismo fotograma, y Phaser no
  // llegaria a verlo: la tecla se queda abajo dos fotogramas como poco.
  subir(tecla) {
    if (!this.bajadas.has(tecla)) return;
    if (this.fotograma - this.bajadas.get(tecla) < FOTOGRAMAS_MINIMOS) {
      this.porSoltar.add(tecla);
      return;
    }
    this.porSoltar.delete(tecla);
    this.bajadas.delete(tecla);
    this.mandar('keyup', tecla);
  }

  toque(tecla) {
    this.bajar(tecla);
    this.porSoltar.add(tecla);
  }

  soltarTodo() {
    this.soltarDedo();
    for (const b of this.botones.values()) this.soltarBoton(b, true);
    for (const t of [...this.bajadas.keys()]) {
      this.bajadas.delete(t);
      this.mandar('keyup', t);
    }
    this.porSoltar.clear();
  }

  // ---------- la palanca y el volante ----------

  escucharPalanca() {
    const z = this.zona;
    z.addEventListener('pointerdown', (e) => {
      if (this.dedo !== null) return;
      this.dedo = e.pointerId;
      try { z.setPointerCapture(e.pointerId); } catch { /* el dedo ya se fue */ }
      // la palanca nace donde pones el pulgar; el volante se queda en su sitio
      this.centro = this.modo === 'volante' ? this.reposo : { x: e.clientX, y: e.clientY };
      this.mover(e);
    });
    z.addEventListener('pointermove', (e) => { if (e.pointerId === this.dedo) this.mover(e); });
    const fin = (e) => { if (e.pointerId === this.dedo) this.soltarDedo(); };
    z.addEventListener('pointerup', fin);
    z.addEventListener('pointercancel', fin);
  }

  mover(e) {
    const quiere = new Set();
    const dx = e.clientX - this.centro.x;
    const dy = e.clientY - this.centro.y;

    if (this.modo === 'volante') {
      if (Math.abs(dx) > 6) quiere.add(dx < 0 ? 'A' : 'D');
    } else {
      const R = this.radio;
      const d = Math.hypot(dx, dy);
      const k = Math.min(1, d / R);
      const ang = Math.atan2(dy, dx);
      this.pintarPalanca(Math.cos(ang) * k * R * 0.62, Math.sin(ang) * k * R * 0.62);
      if (k > 0.22) {
        this.eje = { x: Math.cos(ang), y: Math.sin(ang) };
        if (this.eje.x < -SENO_DIAGONAL) quiere.add('A');
        if (this.eje.x > SENO_DIAGONAL) quiere.add('D');
        if (this.eje.y < -SENO_DIAGONAL) quiere.add('W');
        if (this.eje.y > SENO_DIAGONAL) quiere.add('S');
        if (this.correr && d > R * 0.92) quiere.add('SHIFT');
      } else {
        this.eje = null;
      }
      this.base.classList.toggle('corre', quiere.has('SHIFT'));
    }
    this.ponerRumbo(quiere);
  }

  ponerRumbo(quiere) {
    for (const t of this.rumbo) if (!quiere.has(t)) this.subir(t);
    for (const t of quiere) if (!this.rumbo.has(t)) this.bajar(t);
    this.rumbo = quiere;
    const [i, d] = this.volante.children;
    i.classList.toggle('on', this.modo === 'volante' && quiere.has('A'));
    d.classList.toggle('on', this.modo === 'volante' && quiere.has('D'));
  }

  soltarDedo() {
    this.dedo = null;
    this.eje = null;
    this.ponerRumbo(new Set());
    this.base.classList.remove('corre');
    this.centro = this.reposo;
    this.pintarPalanca(0, 0);
  }

  pintarPalanca(x, y) {
    if (!this.centro) return;
    this.base.style.left = `${this.centro.x}px`;
    this.base.style.top = `${this.centro.y}px`;
    this.pomo.style.transform = `translate(${x}px, ${y}px)`;
  }

  // ---------- los botones ----------

  crearBoton(d) {
    const el = document.createElement('button');
    const b = { el, d, dedos: new Set(), puesto: false };
    el.addEventListener('pointerdown', (e) => {
      try { el.setPointerCapture(e.pointerId); } catch { /* ya solto */ }
      if (b.d.menu) return;
      if (b.d.fija) {
        b.puesto = !b.puesto;
        if (b.puesto) this.bajar(b.d.tecla); else this.subir(b.d.tecla);
        el.classList.toggle('on', b.puesto);
        return;
      }
      b.dedos.add(e.pointerId);
      b.otra = performance.now() + RITMO_DISPARO;
      this.bajar(b.d.tecla);
      el.classList.add('on');
    });
    el.addEventListener('pointerup', (e) => {
      // el menu se abre al LEVANTAR el dedo: si no, ese mismo toque elegiria
      // ya la opcion que aparece debajo
      if (b.d.menu) { this.abrirMenu(true); return; }
      if (b.dedos.delete(e.pointerId) && !b.dedos.size) this.soltarBoton(b);
    });
    el.addEventListener('pointercancel', (e) => {
      if (b.dedos.delete(e.pointerId) && !b.dedos.size) this.soltarBoton(b);
    });
    return b;
  }

  soltarBoton(b, tambienFijas = false) {
    b.dedos.clear();
    if (b.d.fija && b.puesto && !tambienFijas) return;
    b.puesto = false;
    b.el.classList.remove('on');
    if (b.d.tecla) this.subir(b.d.tecla);
  }

  ponerBotones(lista) {
    const firma = JSON.stringify(lista);
    if (firma === this.firma) return;
    this.firma = firma;

    const vistos = new Set();
    for (const d of lista) {
      const id = `${d.sitio}:${d.menu ? 'menu' : d.tecla}`;
      vistos.add(id);
      let b = this.botones.get(id);
      if (!b) {
        b = this.crearBoton(d);
        this.botones.set(id, b);
      }
      b.d = d;
      const icono = d.icono && this.icono(d.icono);
      const dentro = d.flecha
        ? svg(d.flecha)
        : `${icono ? `<img src="${icono}" draggable="false">` : ''}<span>${d.texto}</span>`;
      if (b.dentro !== dentro) {
        b.dentro = dentro;
        b.el.innerHTML = dentro;
      }
      const barra = { fila: this.fila, arriba: this.arriba, lado: this.lado }[d.sitio];
      const pulsado = b.el.classList.contains('on');
      b.el.className = [barra ? '' : `s-${d.sitio}`, d.clase, d.vivo && 'vivo', pulsado && 'on'].filter(Boolean).join(' ');
      const padre = barra || this.capa;
      if (b.el.parentNode !== padre) padre.appendChild(b.el);
      // en la fila, el orden de la lista
      if (barra) b.el.style.order = lista.indexOf(d);
    }
    for (const [id, b] of this.botones) {
      if (vistos.has(id)) continue;
      this.soltarBoton(b, true);
      b.el.remove();
      this.botones.delete(id);
    }
  }

  // el dibujo del arma que llevas, el mismo del marcador
  icono(clave) {
    if (this.iconos[clave] !== undefined) return this.iconos[clave];
    const t = this.game.textures;
    if (!t.exists(clave)) return null;
    const img = t.get(clave).getSourceImage();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    try {
      c.getContext('2d').drawImage(img, 0, 0);
      this.iconos[clave] = c.toDataURL();
    } catch {
      this.iconos[clave] = null;
    }
    return this.iconos[clave];
  }

  abrirMenu(si) {
    this.soltarTodo();
    this.menu.classList.toggle('abierto', si);
  }

  // ---------- cada fotograma ----------

  cadaFotograma() {
    this.fotograma++;
    for (const t of [...this.porSoltar]) this.subir(t);

    const ahora = performance.now();
    for (const b of this.botones.values()) {
      // mantener el dedo en DISPARAR es seguir disparando
      if (b.d.repite && b.dedos.size && ahora > b.otra) {
        b.otra = ahora + RITMO_DISPARO;
        this.mandar('keyup', b.d.tecla);
        this.mandar('keydown', b.d.tecla);
      }
    }
    if (this.fotograma % 6 === 0) this.mirar();
  }

  // la pantalla que manda es la de mas arriba de las que estan en marcha
  mirar() {
    const activas = this.game.scene.getScenes(true).filter((s) => s.scene.key !== 'UIScene');
    const s = activas[activas.length - 1];
    const clave = s ? s.scene.key : '';
    const cuenta = document.getElementById('cuenta-capa');
    const tapado = !!cuenta && cuenta.classList.contains('abierta');
    let q = {};
    if (s && !tapado && PANTALLAS[clave]) {
      // una escena a medio montar no puede tirar los controles abajo
      try { q = PANTALLAS[clave](s) || {}; } catch { return; }
    }

    const modo = q.volante ? 'volante' : q.palanca ? 'palanca' : '';
    if (clave !== this.clave || modo !== this.modo) {
      // lo que venia pulsado de la pantalla anterior no pasa a esta
      this.soltarTodo();
      if (clave !== this.clave) this.menu.classList.remove('abierto');
      this.clave = clave;
      this.modo = modo;
      this.zona.style.display = modo ? '' : 'none';
      this.base.style.display = modo === 'palanca' ? '' : 'none';
      this.volante.style.display = modo === 'volante' ? '' : 'none';
    }
    this.correr = !!q.correr;
    this.ponerBotones(q.botones || []);
  }

  // ---------- la pantalla del telefono ----------

  colocar() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const u = Math.min(Math.min(W, H) / 100, 5.2);
    this.capa.style.setProperty('--u', `${u}px`);
    this.radio = 17 * u;
    // la camara del telefono cae casi siempre a la izquierda: se deja sitio
    this.reposo = { x: 32 * u, y: H - 25 * u };
    this.volante.style.left = `${this.reposo.x}px`;
    this.volante.style.top = `${this.reposo.y}px`;
    if (this.dedo === null) {
      this.centro = this.reposo;
      this.pintarPalanca(0, 0);
    }

    // EN TABLETA (4:3) el juego deja una franja negra arriba: los botones de
    // arriba van ahi, en fila, y no tapan el dinero ni el arma
    requestAnimationFrame(() => {
      const r = this.game.canvas.getBoundingClientRect();
      const franja = r.top >= Math.max(44, 12 * u) + 3 * u;
      this.arriba.classList.toggle('franja', franja);
      // PANTALLA 16:9 SIN FRANJAS: en la calle, los botones de pausa y menu
      // caian encima del dinero. Se corren a la izquierda, en fila.
      const margen = window.innerWidth - r.right;
      this.arriba.classList.toggle('corrido', !franja && margen < Math.max(44, 12 * u) + 3 * u);
      this.arriba.style.setProperty('--corrido', `${margen + r.width * 0.19}px`);
    });

    const dePie = H > W;
    if (dePie === !!this.dePie) return;
    this.dePie = dePie;
    this.girar.classList.toggle('si', dePie);
    this.soltarTodo();
    if (dePie) {
      this.game.loop.sleep();
      Audio.dormir();
    } else {
      this.game.loop.wake();
      Audio.resume();
    }
  }

  // El navegador solo deja sonar y ponerse a pantalla completa despues de que
  // el jugador toque algo, y en tactil "tocar" es LEVANTAR el dedo.
  primerToque() {
    Audio.start();
    if (!this.dePie) Audio.resume();
    const raiz = document.documentElement;
    const yaEsApp = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    if (this.pantallaPedida || yaEsApp || document.fullscreenElement || !raiz.requestFullscreen) return;
    this.pantallaPedida = true;
    raiz.requestFullscreen({ navigationUI: 'hide' })
      .then(() => window.screen.orientation && window.screen.orientation.lock('landscape'))
      .catch(() => { /* en el iPhone no se puede: se juega igual */ });
  }

  // Te llaman o cambias de aplicacion: se guarda y se queda en pausa
  alEsconderse() {
    this.soltarTodo();
    this.pantallaPedida = false;
    const c = this.game.scene.getScene('CityScene');
    if (c && c.scene.isActive() && c.player && !c.player.ragdoll && !c.respawning) {
      SaveSystem.save();
      c.abrirPausa();
    }
  }
}

export const Tactil = new ControlesTactiles();

// EL SONIDO SE CALLA AL ESCONDER EL JUEGO, en el movil y en el ordenador: el
// motor del coche se quedaba sonando con el juego en otra pestaña.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (Tactil.game) Tactil.alEsconderse();
    Audio.dormir();
  } else {
    Audio.resume();
  }
});
