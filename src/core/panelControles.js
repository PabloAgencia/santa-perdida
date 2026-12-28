// EL PANEL DE LOS CONTROLES, el mismo en el menu y en la pausa (estaba escrito
// dos veces). Va en DOS COLUMNAS de verdad: alineandolo con espacios salia
// torcido, porque en Bungee cada letra mide distinto.
import { COLORS } from '../config/balance.js';
import { TACTIL } from './Tactil.js';
import { CONTROLES_TACTIL } from './textosTactil.js';

const FONT = 'Bungee, Anton, Impact, sans-serif';

const CONTROLES_TECLADO = [
  ['WASD / FLECHAS', 'moverte y conducir'],
  ['SHIFT', 'correr'],
  ['E', 'subir o bajar del coche'],
  ['E EN UN MARCADOR', 'hablar o entrar'],
  ['F / RATON', 'pegar o disparar'],
  ['Q', 'cambiar de objetivo'],
  ['TAB', 'cambiar de arma'],
  ['ESPACIO', 'freno de mano'],
  ['J', 'pedir otro encargo'],
  ['K', 'guardar'],
  ['M', 'mapa'],
  ['N', 'sonido'],
  ['P', 'progreso'],
  ['L', 'libreta de precios'],
  ['ESC', 'pausa'],
];

export function panelControles(escena, alTocar, escala = 1) {
  const filas = TACTIL ? CONTROLES_TACTIL : CONTROLES_TECLADO;
  const panel = escena.add.container(escena.scale.width / 2, escena.scale.height / 2);
  const columna = (x, n, color) => escena.add.text(x, 0, filas.map((f) => f[n]).join('\n'), {
    fontFamily: FONT, stroke: '#05060a', strokeThickness: 2,
    fontSize: '16px', color, align: 'left', lineSpacing: 8,
  }).setOrigin(0, 0.5).setResolution(escala > 1 ? 2 : 1);
  const a = columna(0, 0, '#e8b54a');
  const b = columna(0, 1, COLORS.ink);
  const hueco = 26;
  const ancho = a.width + hueco + b.width;
  a.x = -ancho / 2;
  b.x = a.x + a.width + hueco;
  const fondo = escena.add.image(0, 0, 'px')
    .setInteractive().on('pointerdown', alTocar)
    .setDisplaySize(ancho + 90, a.height + 56).setTint(0x0d1014).setAlpha(0.98);
  panel.add([fondo, a, b]);
  return panel.setScale(escala);
}
