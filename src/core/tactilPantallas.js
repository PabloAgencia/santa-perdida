import { GameState } from './GameState.js';
import { SaveSystem } from './SaveSystem.js';
import { ARMAS } from '../config/weapons.js';

// QUE BOTONES SALEN EN CADA PANTALLA del movil (ver Tactil.js, que es quien
// los pinta y quien pulsa las teclas). Una pantalla nueva del juego solo
// necesita su linea aqui abajo, en PANTALLAS.
//
// Cada boton:
//   tecla   la que pulsa, la misma del teclado
//   sitio   `a` el grande del pulgar derecho, `b`...`e` alrededor, `izq`
//           encima del pulgar izquierdo, `pulgar` debajo de el, `fila` abajo
//           en el centro, `lado` en columna a la derecha, `arriba` la
//           esquina de arriba a la derecha
//   vivo    encendido en dorado: hay algo que hacer con el
//   repite  manteniendolo se sigue pulsando (las armas de fuego)
//   fija    se queda pulsado hasta que se toca otra vez

const volver = (texto) => ({ tecla: 'ESC', texto, sitio: 'arriba' });
const armaEnMano = () => ARMAS[GameState.armaActual] || ARMAS.puno;

function aPie(s) {
  const arma = armaEnMano();
  const ui = s.scene.get('UIScene');
  const hay = !!(ui.accionTexto && ui.accionTexto.text)
    || !!s.nearestVehicle()
    || !!(s.missions && !s.missions.activa && s.missions.ultimoCerca)
    || !!(s.encuentros && s.encuentros.actual && s.encuentros.actual.dentro);
  const b = [
    { tecla: 'F', sitio: 'a', icono: `icono-${arma.clave}`, texto: arma.cuerpo ? 'PEGAR' : 'DISPARAR', repite: !arma.cuerpo },
    { tecla: 'E', sitio: 'b', texto: 'ACCION', vivo: hay },
    { tecla: 'TAB', sitio: 'c', texto: 'ARMA' },
  ];
  if (s.combat.objetivo) b.push({ tecla: 'Q', sitio: 'd', texto: 'OBJETIVO' });
  return b;
}

function alVolante(s) {
  const arma = armaEnMano();
  const ui = s.scene.get('UIScene');
  const hay = !!(ui.accionTexto && ui.accionTexto.text);
  const b = [
    { tecla: 'W', sitio: 'a', texto: 'GAS', clase: 'gas' },
    { tecla: 'S', sitio: 'b', texto: 'FRENO', clase: 'freno' },
    { tecla: 'SPACE', sitio: 'c', texto: 'F. MANO' },
    { tecla: 'E', sitio: 'd', texto: hay ? 'ACCION' : 'BAJAR', vivo: hay },
  ];
  // el disparo va a la IZQUIERDA: el pulgar derecho no puede soltar el gas
  if (!arma.cuerpo && !arma.dosManos) {
    b.push({ tecla: 'F', sitio: 'izq', icono: `icono-${arma.clave}`, texto: 'DISPARAR', repite: true });
  }
  const v = s.drivingVehicle;
  const oficio = [s.taxista, s.ambulanciaJob, s.justiciero].some((t) => t && t.disponible(v));
  const enMarcha = s.jobs.active || s.taxista.carrera || s.ambulanciaJob.carrera || s.justiciero.fugitivo;
  if (oficio && !enMarcha) b.push({ tecla: 'J', sitio: 'e', texto: 'ENCARGO', vivo: true });
  return b;
}

// club, casino, tiendas, pisos...: palanca, accion, pegar si se puede y salir
function interior(s) {
  const pega = !!(s.keys && s.keys.atacar);
  const b = [{
    tecla: 'E', sitio: pega ? 'b' : 'a', texto: 'ACCION',
    vivo: !!(s.aviso && s.aviso.text && !(s.confirmacion > 0)),
  }];
  if (pega) {
    const arma = armaEnMano();
    const apunta = s.cfg && s.cfg.sePuedeAtracar && !arma.cuerpo;
    b.push({ tecla: 'F', sitio: 'a', icono: apunta ? `icono-${arma.clave}` : 'icono-puno', texto: 'PEGAR' });
  }
  if (s.keys && s.keys.salir) b.push(volver('SALIR'));
  return { palanca: true, botones: b };
}

const listaConFlechas = (aceptar, extra = []) => ({
  botones: [
    { tecla: 'UP', sitio: 'fila', flecha: 'arriba' },
    { tecla: 'DOWN', sitio: 'fila', flecha: 'abajo' },
    ...(aceptar ? [{ tecla: 'ENTER', sitio: 'fila', texto: aceptar, vivo: true }] : []),
    ...extra,
  ],
});

const soloCerrar = () => ({ botones: [volver('CERRAR')] });

export const PANTALLAS = {
  CityScene(s) {
    if (!s.player || !s.keys || s.player.ragdoll || s.respawning) return {};
    const enCoche = !!s.drivingVehicle;
    const botones = enCoche ? alVolante(s) : aPie(s);
    const r = s.missions && s.missions.reintento;
    if (r && !s.missions.activa && !s.missions.hablando && s.time.now <= r.hasta) {
      botones.push({ tecla: 'R', sitio: 'fila', texto: 'REINTENTAR', vivo: true });
    }
    botones.push({ tecla: 'ESC', sitio: 'arriba', texto: 'II', clase: 'cuadrado' });
    botones.push({ menu: true, sitio: 'arriba', texto: '...', clase: 'cuadrado' });
    return { palanca: !enCoche, volante: enCoche, correr: true, botones };
  },
  ClubScene: interior,
  LocalScene: interior,
  ConcesionarioScene: interior,
  CasinoScene(s) {
    // en la mesa todo se toca en el propio tapete: solo falta levantarse
    return s.mesa ? { botones: [volver('LEVANTARSE')] } : interior(s);
  },
  HideoutScene(s) {
    if (!s.armarioAbierto) return interior(s);
    return listaConFlechas(null, [{ tecla: 'E', sitio: 'fila', texto: 'PONERTELA', vivo: true }, volver('CERRAR')]);
  },
  RoboCasaScene(s) {
    const r = interior(s);
    r.botones.push({ tecla: 'C', sitio: 'b', texto: 'AGACHADO', fija: true });
    r.botones.push({ tecla: 'SHIFT', sitio: 'c', texto: 'CORRER' });
    return r;
  },
  GimnasioScene(s) {
    if (!s.juego) return interior(s);
    const dejarlo = volver('DEJARLO');
    if (s.juego.tipo === 'cinta') {
      return { botones: [{ tecla: 'A', sitio: 'pulgar', texto: 'IZQ' }, { tecla: 'D', sitio: 'a', texto: 'DER' }, dejarlo] };
    }
    return { botones: [{ tecla: 'SPACE', sitio: 'a', texto: 'GOLPE', vivo: true }, dejarlo] };
  },
  TiroScene(s) {
    if (s.estado === 'fin') {
      return { botones: [{ tecla: 'ENTER', sitio: 'fila', texto: 'OTRA RONDA', vivo: true }, volver('SALIR')] };
    }
    if (s.estado !== 'elegir') return { botones: [volver('SALIR')] };
    return {
      botones: [
        { tecla: 'LEFT', sitio: 'fila', flecha: 'izq' },
        { tecla: 'RIGHT', sitio: 'fila', flecha: 'der' },
        { tecla: 'ENTER', sitio: 'fila', texto: 'EMPEZAR', vivo: true },
        volver('SALIR'),
      ],
    };
  },
  // la lista de la armeria llega hasta abajo: los botones, a un lado
  ShopScene: () => ({
    botones: [...listaConFlechas('COMPRAR').botones.map((b) => ({ ...b, sitio: 'lado' })), volver('SALIR')],
  }),
  PersonajesScene(s) {
    const r = s.lista && s.lista.length ? listaConFlechas(null) : { botones: [] };
    r.botones.push({ tecla: 'P', sitio: 'fila', texto: 'VER EL PROLOGO' }, volver('VOLVER'));
    return r;
  },
  SlotsScene(s) {
    const n = s.indice + 1;
    const hay = SaveSystem.hasSave(n);
    const nueva = s.modo === 'nueva';
    const b = [{
      tecla: 'ENTER', sitio: 'fila', vivo: true,
      texto: hay ? (nueva ? 'EMPEZAR DE CERO' : 'SEGUIR') : 'EMPEZAR AQUI',
    }];
    if (hay && !nueva) b.push({ tecla: 'N', sitio: 'fila', texto: 'DE CERO' });
    if (hay) b.push({ tecla: 'B', sitio: 'fila', texto: 'BORRAR' });
    if (s.nube && s.nube[n]) b.push({ tecla: 'T', sitio: 'fila', texto: 'TRAER DE LA CUENTA' });
    b.push(volver('VOLVER'));
    return { botones: b };
  },
  CinematicaScene: (s) => ({
    botones: s.eleccion ? [{ tecla: 'ENTER', sitio: 'fila', texto: 'HACERLO', vivo: true }] : [volver('SALTAR')],
  }),
  PauseScene: (s) => ({ botones: [volver(s.panel ? 'CERRAR' : 'SEGUIR')] }),
  MapaScene: soloCerrar,
  ProgresoScene: soloCerrar,
  MercadoScene: soloCerrar,
};

// lo que no se usa a cada momento, detras de los tres puntos
export const MENU_CIUDAD = [
  ['J', 'PEDIR ENCARGO'], ['M', 'MAPA'], ['P', 'PROGRESO'],
  ['L', 'MERCADO'], ['K', 'GUARDAR'], ['N', 'SONIDO'],
];
