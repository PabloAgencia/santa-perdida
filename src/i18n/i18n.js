// IDIOMA. El juego esta escrito en español; en ingles (el idioma por defecto)
// cada texto se traduce justo antes de pintarse, con el diccionario de en.js.
import { EN as BASE } from './en.js';
import { EXTRAS } from './extras.js';

const EN = { ...BASE, ...EXTRAS };

const CLAVE = 'santaperdida-idioma';
export const IDIOMA = (() => {
  try { return localStorage.getItem(CLAVE) === 'es' ? 'es' : 'en'; } catch { return 'en'; }
})();

export function cambiarIdioma() {
  try { localStorage.setItem(CLAVE, IDIOMA === 'en' ? 'es' : 'en'); } catch { return; }
  location.reload();
}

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
    return { re: new RegExp(`^${re}$`, 'i'), orden, en, gritado: es === es.toUpperCase() };
  });
const hechas = new Map();

function frase(s, hondo) {
  if (Object.hasOwn(EN, s)) return EN[s];
  const gritada = s === s.toUpperCase();
  if (gritada && mayus.has(s)) return mayus.get(s);
  for (const p of patrones) {
    const m = s.match(p.re);
    if (!m) continue;
    const v = {};
    p.orden.forEach((n, i) => { v[n] = tr(m[i + 1], hondo + 1); });
    const sale = p.en.replace(/\{(\d)\}/g, (_, n) => v[n] ?? '');
    return gritada ? sale.toUpperCase() : sale;
  }
  // trozos unidos con · o saltos de linea, y las flechas de los menus
  const partes = s.split(/(\n|\s*·\s*)/);
  if (partes.length > 1) return partes.map((p, i) => (i % 2 ? p : tr(p, hondo + 1))).join('');
  const marca = s.match(/^([>▶★]\s*)(.+)$/);
  if (marca) return marca[1] + tr(marca[2], hondo + 1);
  // "DERRAPE +12   x2" o "Derrapa 5 veces (2/5)": se traduce lo de delante
  const cola = s.match(/^(.*?[^\d\s])(\s+(?:[+x]\d|\(\d).*)$/);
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
// botones tactiles, pantalla de carga) sin tocarlos uno a uno.
export function montarIdioma() {
  document.documentElement.lang = IDIOMA;
  if (IDIOMA !== 'en') return;
  const poner = Phaser.GameObjects.Text.prototype.setText;
  Phaser.GameObjects.Text.prototype.setText = function (v) {
    return poner.call(this, Array.isArray(v) ? v.map((x) => tr(x)) : tr(v));
  };
  const nodo = (n) => {
    if (n.nodeType === 3) {
      const limpio = n.nodeValue.replace(/\s+/g, ' ');
      const t = tr(limpio) === limpio ? n.nodeValue : tr(limpio);
      if (t !== n.nodeValue) n.nodeValue = t;
      return;
    }
    if (n.nodeType !== 1 || n.tagName === 'STYLE' || n.tagName === 'SCRIPT') return;
    if (n.placeholder) n.placeholder = tr(n.placeholder);
    n.childNodes.forEach(nodo);
  };
  nodo(document.body);
  new MutationObserver((cambios) => cambios.forEach((c) => {
    if (c.type === 'characterData') nodo(c.target); else c.addedNodes.forEach(nodo);
  })).observe(document.body, { childList: true, subtree: true, characterData: true });
}
