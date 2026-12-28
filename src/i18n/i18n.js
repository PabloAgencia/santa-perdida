// IDIOMA. El juego esta escrito en español; en ingles (el idioma por defecto)
// cada texto se traduce justo antes de pintarse, con el diccionario de en.js.
import { EN as BASE } from './en.js';
import { EXTRAS } from './extras.js';

const EN = { ...BASE, ...EXTRAS };

const CLAVE = 'santaperdida-idioma';
export let IDIOMA = (() => {
  try { return localStorage.getItem(CLAVE) === 'es' ? 'es' : 'en'; } catch { return 'en'; }
})();

const mayus = new Map(Object.entries(EN).map(([es, en]) => [es.toUpperCase(), en.toUpperCase()]));
// las frases con huecos ({0}, {1}) se reconocen por patron, las mas concretas primero
const patrones = Object.entries(EN)
  .filter(([es]) => /\{\d\}/.test(es) && es.replace(/\{\d\}/g, '').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length >= 2)
  .sort((a, b) => b[0].replace(/\{\d\}/g, '').length - a[0].replace(/\{\d\}/g, '').length)
  .map(([es, en]) => {
    const orden = [];
    const re = es.split(/(\{\d\})/).map((t) => {
      const m = t.match(/^\{(\d)\}$/);
      if (m) { orden.push(m[1]); return '(.*?)'; }
      return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return { re: new RegExp(`^${re}$`, 'i'), orden, en, junta: /[·\n]/.test(es) };
  });
const hechas = new Map();

function casar(s, hondo, gritada, vale) {
  for (const p of patrones) {
    if (!vale(p)) continue;
    const m = s.match(p.re);
    if (!m) continue;
    const v = {};
    p.orden.forEach((n, i) => { v[n] = tr(m[i + 1], hondo + 1); });
    const sale = p.en.replace(/\{(\d)\}/g, (_, n) => v[n] ?? '');
    return gritada ? sale.toUpperCase() : sale;
  }
  return null;
}

function frase(s, hondo) {
  if (Object.hasOwn(EN, s)) return EN[s];
  const gritada = s === s.toUpperCase();
  if (gritada && mayus.has(s)) return mayus.get(s);
  // primero linea a linea: cada una se traduce por su cuenta
  if (s.includes('\n')) return s.split('\n').map((p) => tr(p, hondo)).join('\n');
  // "<  Pistola  >" y las barras de datos separadas por varios espacios
  const flechas = s.match(/^(<\s+)(.*?)(\s+>)$/);
  if (flechas) return flechas[1] + tr(flechas[2], hondo + 1) + flechas[3];
  const conPunto = casar(s, hondo, gritada, (p) => p.junta);
  if (conPunto !== null) return conPunto;
  if (/ {2}\d+ a 1$/.test(s)) return s.replace(/ a 1$/, ' to 1');
  if (/\S {3,}\S/.test(s) && !Object.hasOwn(EN, s)) return s.split(/( {3,})/).map((p, i) => (i % 2 ? p : tr(p, hondo + 1))).join('');
  // trozos unidos con · o saltos de linea, y las flechas de los menus
  const partes = s.split(/(\n|\s*·\s*)/);
  if (partes.length > 1) return partes.map((p, i) => (i % 2 ? p : tr(p, hondo + 1))).join('');
  const marca = s.match(/^([>▶★]\s*)(.+)$/);
  if (marca) return marca[1] + tr(marca[2], hondo + 1);
  const entero = casar(s, hondo, gritada, (p) => !p.junta);
  if (entero !== null) return entero;
  // las cuotas de los caballos: "1. Rayo de Lunes  2 a 1"
  if (/\d a 1$/.test(s)) return s.replace(/ a 1$/, ' to 1');
  // "DERRAPE +12   x2" o "Derrapa 5 veces (2/5)": se traduce lo de delante
  const cola = s.match(/^(.*?[^\d\s])(\s+(?:[+x]\d|\(\d|\d+\/\d).*)$/);
  if (cola) return tr(cola[1], hondo + 1) + cola[2];
  return s;
}

export function tr(texto, hondo = 0) {
  if (IDIOMA !== 'en' || typeof texto !== 'string' || hondo > 3) return texto;
  const ya = hechas.get(texto);
  if (ya !== undefined) return ya;
  const [, antes, centro, despues] = texto.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const sale = centro ? antes + frase(centro, hondo) + despues : texto;
  if (hechas.size > 3000) hechas.clear();
  hechas.set(texto, sale);
  return sale;
}

// Se engancha a todos los textos del juego y a los de la pagina (cuenta,
// botones tactiles, pantalla de carga) sin tocarlos uno a uno. De cada uno se
// guarda el original en español, para poder cambiar de idioma sin recargar.
const originales = new WeakMap();

function nodo(n) {
  if (n.nodeType === 3) {
    const antes = originales.get(n);
    const es = antes && n.nodeValue === antes.puesto ? antes.es : n.nodeValue;
    const limpio = es.replace(/\s+/g, ' ');
    const puesto = tr(limpio) === limpio ? es : tr(limpio);
    originales.set(n, { es, puesto });
    if (puesto !== n.nodeValue) n.nodeValue = puesto;
    return;
  }
  if (n.nodeType !== 1 || n.tagName === 'STYLE' || n.tagName === 'SCRIPT') return;
  if (n.placeholder) {
    const es = n.dataset.es ?? (n.dataset.es = n.placeholder);
    n.placeholder = tr(es);
  }
  n.childNodes.forEach(nodo);
}

export function montarIdioma() {
  document.documentElement.lang = IDIOMA;
  const poner = Phaser.GameObjects.Text.prototype.setText;
  Phaser.GameObjects.Text.prototype.setText = function (v) {
    this.textoEs = v;
    return poner.call(this, Array.isArray(v) ? v.map((x) => tr(x)) : tr(v));
  };
  nodo(document.body);
  new MutationObserver((cambios) => cambios.forEach((c) => {
    if (c.type === 'characterData') nodo(c.target); else c.addedNodes.forEach(nodo);
  })).observe(document.body, { childList: true, subtree: true, characterData: true });
}

export function cambiarIdioma(game) {
  IDIOMA = IDIOMA === 'en' ? 'es' : 'en';
  try { localStorage.setItem(CLAVE, IDIOMA); } catch { /* sin almacenamiento, solo por esta vez */ }
  document.documentElement.lang = IDIOMA;
  hechas.clear();
  const repintar = (lista) => lista.forEach((o) => {
    if (o.type === 'Text') {
      // en el movil el original en español es `textoCrudo` (ver textosTactil.js)
      const es = o.textoCrudo ?? o.textoEs;
      o.textoCrudo = undefined;
      if (es !== undefined) o.setText(es);
    }
    if (o.list) repintar(o.list);
  });
  game.scene.scenes.forEach((s) => s.children && repintar(s.children.list));
  nodo(document.body);
}
