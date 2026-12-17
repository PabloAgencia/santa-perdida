// SEIS ESTRELLAS DE BUSCA. Vive aqui, y no en PoliceSystem, porque lo
// necesitan tanto GameState (para el tope) como el HUD (para pintar las
// estrellas) y la policia: poniendolo en PoliceSystem, GameState tendria que
// importarlo y se armaria un import circular.
// QUE PASA en cada nivel esta en la tabla BUSCA de systems/PoliceSystem.js.
export const BUSCA_MAXIMA = 6;
export const TILE = 32;

export const PLAYER = {
  walkSpeed: 115,
  runSpeed: 200,
  radius: 9,
  enterRange: 58,

  // ---- correr cansa ----
  // Segundos de carrera seguida: con el aguante a cero das para poco, con el
  // aguante al maximo cruzas un barrio. Es lo que hace que entrenar se note.
  alientoBase: 2.6,
  alientoPorAguante: 6,
  alientoRecuperaAndando: 0.9,   // por segundo andando o parado
  alientoRecuperaQuieto: 1.6,

  // ---- lo que hace el cuerpo ----
  // gordo: mas lento y te cansas antes. Cachas: algo mas lento que un flaco
  // pero pegas mas y aguantas mas vida.
  penalizacionPorGrasa: 0.25,    // hasta un 25% mas lento con la grasa a tope
  penalizacionPorMusculo: 0.06,
};

// Cuanto sube cada cosa con el uso. Numeros pequeños a proposito: esto tiene
// que notarse a las horas de juego, no en dos minutos.
export const ENTRENAR = {
  grasaPorSegundoCorriendo: -0.06,
  aguantePorSegundoCorriendo: 0.12,
  volantePorMetro: 0.0009,
  musculoPorGolpe: 0.08,
  punteriaPorAcierto: 0.15,
};

// EL GIMNASIO (SISTEMA-PERSONAJE.txt, punto 4). Cada maquina es un minijuego
// de DURACION segundos. TOPE es lo maximo que se gana (o se quema, la grasa)
// en todo un dia de partida: como en San Andreas, pasado el tope ya no sube.
// Con estos numeros una buena sesion llega al tope; pasar de 20 a 60 de
// musculo (el cuerpo "fuerte") lleva unos siete dias de juego. La cuota de
// entrada esta en config/locales.js, con los demas precios de los locales.
export const GIMNASIO = {
  duracion: 15,
  tope: { musculo: 6, aguante: 8, grasa: 8, punteria: 3 },
  pesas: { musculoPorRep: 0.6 },
  cinta: { grasaPorSegundo: -0.55, aguantePorSegundo: 0.55 },
  saco: { musculoPorGolpe: 0.35, punteriaPorGolpe: 0.2 },
};

export const CAMERA = {
  followLerp: 0.12,
  zoomFoot: 1.45,
  zoomDrive: 1.0,
  acercarMovil: 1.2,
  zoomLerp: 0.035,
};

export const ECONOMY = {
  startingMoney: 35,
  deliveryBase: 40,
  deliveryPerTile: 0.9,
  deliveryTimeBonus: 55,
  deliveryTimePerTile: 0.28,
  repairPerHp: 1.5,
};

export const DRIVING = {
  handbrakeRetention: 0.986,
  rollingDrag: 68,
  crashMinSpeed: 70,
  crashSpeedLoss: 0.45,
  crashDamagePerSpeed: 0.045,
  crashShake: 0.0016,
};

export const SAVE = {
  // tres ranuras de partida, como los GTA de siempre
  key: 'santa-perdida-save',      // se le pega el numero: ...-save-1
  keyRanuraActiva: 'santa-perdida-ranura',
  ranuras: 3,
  version: 1,
  autosaveMs: 15000,
};

export const COLORS = {
  ink: '#e6e1d4',
  money: '#8fd694',
  objective: '#e8b54a',
  danger: '#d9584a',
  dim: '#8a8578',
};
