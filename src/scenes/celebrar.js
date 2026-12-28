import { GameState } from '../core/GameState.js';
import { EventBus, EVT } from '../core/EventBus.js';
import { Audio } from '../core/Audio.js';
import { TACTIL } from '../core/Tactil.js';
import { tr, IDIOMA } from '../i18n/i18n.js';
import { PISOS, clavePiso } from '../config/pisos.js';
import { NEGOCIOS, claveNegocio } from '../config/negocios.js';

// LO QUE SE VE CUANDO GANAS ALGO (vive en UIScene): el dinero que salta y
// corre, la fiesta de mision cumplida, el bote de estilo, el cartel de logro
// y la meta siempre a la vista.

const FONT = 'Bungee, Anton, Impact, sans-serif';
const COLORES = [0xe8b54a, 0x8fd694, 0x6f9ad9, 0xd9584a, 0xf2efe6];
const eur = (n) => `${Math.round(n).toLocaleString('es-ES')} €`;

export function montarCelebraciones(ui) {
  // en el movil la camara del HUD va ampliada: se ve menos ancho y alto
  const zoom = ui.cameras.main.zoom;
  const w = ui.scale.width / zoom;
  const h = ui.scale.height / zoom;
  const texto = (x, y, tam, color) => ui.add.text(x, y, '', {
    fontFamily: FONT, stroke: '#05060a', strokeThickness: 5, fontSize: `${tam}px`, color, align: 'center',
  }).setOrigin(0.5).setDepth(60);

  // ---- el dinero ----
  const contador = { v: GameState.money };
  const dinero = ({ money, delta = 0 }) => {
    ui.tweens.killTweensOf(contador);
    ui.tweens.add({
      targets: contador, v: money, duration: 700, ease: 'Cubic.out',
      onUpdate: () => ui.setMoney(Math.round(contador.v)),
      onComplete: () => ui.setMoney(money),
    });
    if (!delta) return;
    const t = texto(w - 90, 118, delta >= 100 ? 34 : 24, delta > 0 ? '#8fd694' : '#d9584a')
      .setText(`${delta > 0 ? '+' : '−'}${eur(Math.abs(delta))}`).setScale(0.4);
    ui.tweens.add({ targets: t, scale: 1, duration: 220, ease: 'Back.out' });
    ui.tweens.add({ targets: t, y: 92, alpha: 0, delay: 700, duration: 500, onComplete: () => t.destroy() });
    if (delta > 0) {
      ui.tweens.add({ targets: ui.moneyText, scale: { from: 1.25, to: 1 }, duration: 260 });
      Audio.notes([988, 1319], 0.06, 'square', 0.05);
    }
  };

  // ---- confeti ----
  const confeti = (cuantos) => {
    for (let i = 0; i < cuantos; i++) {
      const p = ui.add.image(w / 2 + Phaser.Math.Between(-220, 220), h * 0.42, 'px')
        .setDisplaySize(9, 14).setTint(COLORES[i % COLORES.length]).setDepth(55);
      const dx = Phaser.Math.Between(-330, 330);
      ui.tweens.add({ targets: p, x: p.x + dx, angle: Phaser.Math.Between(-540, 540), duration: 1500, ease: 'Quad.out' });
      ui.tweens.add({
        targets: p, y: p.y - Phaser.Math.Between(80, 280), duration: 520, ease: 'Quad.out',
        onComplete: () => ui.tweens.add({
          targets: p, y: h + 30, duration: 1100, ease: 'Quad.in', onComplete: () => p.destroy(),
        }),
      });
    }
  };
  const mision = ({ ok }) => {
    if (!ok) return;
    const flash = ui.add.image(0, 0, 'px').setOrigin(0, 0).setDisplaySize(w, h).setAlpha(0.55).setDepth(50);
    ui.tweens.add({ targets: flash, alpha: 0, duration: 450, onComplete: () => flash.destroy() });
    confeti(90);
    Audio.notes([523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5], 0.1, 'square', 0.09);
  };

  // ---- logros ----
  const cartel = texto(w / 2, TACTIL ? 130 : 118, 22, '#e8b54a').setAlpha(0);
  const logro = (l) => {
    cartel.setText(`★ ${tr(l.titulo || 'LOGRO')}: ${tr(l.nombre).toUpperCase()}  +${l.premio} €\n${l.llevas} ${IDIOMA === 'en' ? 'of' : 'de'} ${l.de}`);
    ui.tweens.killTweensOf(cartel);
    cartel.setAlpha(0).setScale(1.4);
    ui.tweens.add({ targets: cartel, alpha: 1, scale: 1, duration: 300, ease: 'Back.out' });
    ui.tweens.add({ targets: cartel, alpha: 0, delay: 3000, duration: 500 });
    confeti(24);
    Audio.notes([659.25, 880, 1174.66], 0.09, 'triangle', 0.14);
  };

  // ---- el bote de estilo ----
  const bote = texto(w / 2, h - 190, 24, '#f2efe6');
  const barra = ui.add.image(w / 2, h - 158, 'px').setTint(0xe8b54a).setDepth(60).setVisible(false);
  const combo = (c) => {
    ui.tweens.killTweensOf(bote);
    bote.setAlpha(1).setScale(1);
    if (!c) { bote.setText(''); barra.setVisible(false); return; }
    if (c.cobrado || c.perdido) {
      barra.setVisible(false);
      bote.setText(c.perdido ? '¡BOTE PERDIDO!' : `COBRADO +${c.cobrado} €`).setColor(c.perdido ? '#d9584a' : '#8fd694');
      ui.tweens.add({ targets: bote, alpha: 0, scale: 1.3, delay: 700, duration: 400 });
      return;
    }
    bote.setText(`${c.texto}\n${eur(c.total)}`).setColor('#f2efe6');
    barra.setVisible(true).setDisplaySize(Math.max(2, 220 * c.resto), 7);
  };

  // ---- la meta siempre a la vista: lo mas barato que aun no es tuyo ----
  const metas = [
    ...Object.entries(PISOS).map(([z, c]) => [clavePiso(z), c]),
    ...Object.entries(NEGOCIOS).map(([z, c]) => [claveNegocio(z), c]),
  ].sort((a, b) => a[1].precio - b[1].precio);
  const meta = ui.add.text(w - 16, 212, '', {
    fontFamily: FONT, stroke: '#05060a', strokeThickness: 4, fontSize: '14px', color: '#c9c3b4', align: 'right',
  }).setOrigin(1, 0);
  const fondo = ui.add.image(w - 16, 252, 'px').setOrigin(1, 0.5).setDisplaySize(200, 6).setTint(0x2a2f38);
  const lleno = ui.add.image(w - 216, 252, 'px').setOrigin(0, 0.5).setTint(0x8fd694);
  const pintarMeta = () => {
    const sig = metas.find(([k]) => !GameState.esDueno(k));
    [meta, fondo, lleno].forEach((o) => o.setVisible(!!sig));
    if (!sig) return;
    const falta = sig[1].precio - GameState.money;
    meta.setText(`${falta > 0 ? `TE FALTAN ${eur(falta)}` : '¡YA PUEDES COMPRARLO!'}\n${sig[1].nombre}`)
      .setColor(falta > 0 ? '#c9c3b4' : '#8fd694');
    lleno.setDisplaySize(Math.max(2, 200 * Math.min(1, GameState.money / sig[1].precio)), 6);
  };
  const reto = ui.add.text(w - 16, 264, '', {
    fontFamily: FONT, stroke: '#05060a', strokeThickness: 4, fontSize: '13px', color: '#e8b54a', align: 'right',
  }).setOrigin(1, 0);
  const pintarReto = () => {
    const r = ui.scene.get('CityScene').premios?.retos().find((x) => x.llevas < x.meta);
    reto.setText(r ? `RETO DE HOY +${r.premio} €\n${r.texto} (${r.llevas}/${r.meta})` : '');
  };
  const fuga = texto(w / 2, TACTIL ? 90 : 70, 18, '#d9584a');
  const conFuga = (n) => fuga.setText(n ? `ESCAPA Y COBRA ${eur(n)}` : '');
  pintarMeta();
  ui.time.addEvent({ delay: 600, loop: true, callback: pintarReto });
  ui.time.addEvent({ delay: 600, loop: true, callback: pintarMeta });

  const oyentes = [[EVT.MONEY_CHANGED, dinero], [EVT.MISSION_END, mision], ['logro', logro], ['combo:hud', combo], ['fuga:hud', conFuga]];
  oyentes.forEach(([e, f]) => EventBus.on(e, f));
  ui.events.once('shutdown', () => oyentes.forEach(([e, f]) => EventBus.off(e, f)));
}
