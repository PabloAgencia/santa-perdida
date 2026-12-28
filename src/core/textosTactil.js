import { tr, IDIOMA } from '../i18n/i18n.js';
// LOS TEXTOS EN EL MOVIL. Por todo el juego hay avisos que nombran teclas
// ("E para entrar en la armeria", "R para reintentar"). En un telefono no hay
// teclas, hay botones con nombre, asi que se traducen AQUI, en un solo sitio,
// justo antes de pintarse. Quien escriba un aviso nuevo lo sigue escribiendo
// para teclado como siempre.
//
// Una chuleta de teclas entera ("WASD para moverte · E en la barra") se borra:
// en el movil los botones ya estan a la vista con su nombre.

const CHULETA = /WASD|^Flechas|^ENTER |^ESC |^W\/S |^IZQUIERDA\/DERECHA|^M o ESC|^L o ESC|^P o ESC|^M mapa$/;

const CAMBIOS = [
  [/^E: "/, '"'],
  [/^ESPACIO cuando/, 'Dale a GOLPE cuando'],
  [/^A y D alternando, a buen ritmo/, 'Los dos botones, uno y otro, a buen ritmo'],
  [/ {3}· {3}ESC para dejarlo$/, ''],
  [/clic: ENCAÑONARLE/, 'PEGAR: ENCAÑONARLE'],
  [/R para reintentar/, 'Dale a REINTENTAR'],
  [/^J para /, 'Dale a ENCARGO para '],
  [/Pulsa N \(o ENTER\) otra vez/, 'Dale otra vez'],
  [/Cambia de ranura o ESC para cancelar/, 'Toca otra ranura para cancelar'],
  [/Vuelve a pulsar [BT]/, 'Vuelve a darle'],
  [/Vuelve a pulsar/, 'Vuelve a tocar'],
  [/Clic para disparar/, 'Toca donde quieras disparar'],
  [/APUESTA {2}· {2}FLECHAS IZQ\/DER/, 'APUESTA'],
  [/ \((o )?1-[56]\)/, ''],
  [/ {2}\[[A-Z0-9]+\]$/, ''],          // los botones del casino: "TIRAR  [ENTER]"
];

// lo mismo, para cuando el juego va en ingles (primero se traduce y luego se adapta)
const CHULETA_EN = /^Arrows|^LEFT\/RIGHT|^(M|L|P) or ESC|^M map$/;
const CAMBIOS_EN = [
  [/^E: "/, '"'],
  [/^E for a drink/, 'Get a drink'],
  [/^E (?:to )?(.)/, (_, c) => c.toUpperCase()],
  [/^SPACE when/, 'Hit PUNCH when'],
  [/^Alternate A and D, keep the rhythm/, 'Both buttons, one then the other, keep the rhythm'],
  [/ {2,3}· {2,3}ESC to quit$/, ''],
  [/click: HOLD AT GUNPOINT/, 'PUNCH: HOLD AT GUNPOINT'],
  [/R to retry/, 'Tap RETRY'],
  [/^J (to|for) /, 'Tap JOB $1 '],
  [/Press N \(or ENTER\) again/, 'Tap again'],
  [/Press( [BT])? again/, 'Tap again'],
  [/Click to shoot/, 'Tap where you want to shoot'],
  [/BET {2}· {2}LEFT\/RIGHT ARROWS/, 'BET'],
  [/ \((or )?1-[56]\)/, ''],
  [/ {2}\[[A-Z0-9]+\]$/, ''],
];

export function textoTactil(crudo) {
  if (typeof crudo !== 'string' || crudo.length < 3) return tr(crudo);
  const t = tr(crudo);
  if (CHULETA.test(t)) return '';
  if (IDIOMA === 'en') {
    if (CHULETA_EN.test(t)) return '';
    return CAMBIOS_EN.reduce((s, [de, a]) => s.replace(de, a), t);
  }
  // "E para entrar..." pasa a "Entrar...": el boton que se enciende es ACCION
  let s = t.replace(/^E para (.)/, (_, c) => c.toUpperCase());
  for (const [de, a] of CAMBIOS) s = s.replace(de, a);
  return s;
}

// Se engancha a todos los textos de Phaser de una vez (tambien al crearlos).
export function traducirTextos() {
  const P = Phaser.GameObjects.Text.prototype;
  const original = P.setText;
  P.setText = function (valor) {
    // casi todos los avisos se ponen iguales en cada fotograma
    if (typeof valor !== 'string' || valor !== this.textoCrudo) {
      this.textoCrudo = valor;
      this.textoHecho = textoTactil(valor);
    }
    return original.call(this, this.textoHecho);
  };
}

// La chuleta de CONTROLES del menu y de la pausa
export const CONTROLES_TACTIL = [
  ['PULGAR IZQUIERDO', 'moverte'],
  ['EMPUJAR HASTA EL BORDE', 'correr'],
  ['EL PUÑO O EL ARMA', 'pegar o disparar'],
  ['ACCIÓN', 'coches, puertas y gente'],
  ['ARMA', 'cambiar de arma'],
  ['OBJETIVO', 'apuntar a otro'],
  ['TOCAR A ALGUIEN', 'ir a por el'],
  ['AL VOLANTE', 'flechas, GAS, FRENO y F. MANO'],
  ['TOCAR EL MAPA', 'verlo entero'],
  ['LOS TRES PUNTOS', 'encargos, progreso, guardar...'],
];
