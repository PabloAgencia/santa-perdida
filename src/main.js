import { montarIdioma } from './i18n/i18n.js';
import { TACTIL } from './core/Tactil.js';
import { Tactil } from './core/Tactil.js';
import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { CityScene } from './scenes/CityScene.js';
import { UIScene } from './scenes/UIScene.js';
import { HideoutScene } from './scenes/HideoutScene.js';
import { PauseScene } from './scenes/PauseScene.js';
import { ShopScene } from './scenes/ShopScene.js';
import { MapaScene } from './scenes/MapaScene.js';
import { SlotsScene } from './scenes/SlotsScene.js';
import { ProgresoScene } from './scenes/ProgresoScene.js';
import { MercadoScene } from './scenes/MercadoScene.js';
import { ConcesionarioScene } from './scenes/ConcesionarioScene.js';
import { GimnasioScene } from './scenes/GimnasioScene.js';
import { TiroScene } from './scenes/TiroScene.js';
import { CinematicaScene } from './scenes/CinematicaScene.js';
import { PersonajesScene } from './scenes/PersonajesScene.js';
import { ClubScene } from './scenes/ClubScene.js';
import { LocalScene } from './scenes/LocalScene.js';
import { CasinoScene } from './scenes/CasinoScene.js';
import { RoboCasaScene } from './scenes/RoboCasaScene.js';
import { engancharAndroid } from './core/android.js';

// Phaser dibuja el texto sobre el lienzo una sola vez: si la fuente no esta
// cargada antes de arrancar, los titulos salen con la de repuesto y ya no se
// corrigen solos.
try {
  await document.fonts.load('64px Bungee');
  await document.fonts.load('64px Bungee', '7');
  await document.fonts.load('64px Anton');
  await document.fonts.ready;
} catch {
  /* sin la fuente se usa la de repuesto y el juego sigue */
}

montarIdioma();

// EN EL MOVIL LA PANTALLA ES PEQUEÑA: la letra menuda se agranda un 25 %
if (TACTIL) {
  const crear = Phaser.GameObjects.GameObjectFactory.prototype.text;
  Phaser.GameObjects.GameObjectFactory.prototype.text = function (x, y, texto, estilo) {
    const px = parseInt(estilo?.fontSize, 10);
    const grande = px && px <= 16 ? { ...estilo, fontSize: `${Math.round(px * 1.25)}px` } : estilo;
    return crear.call(this, x, y, texto, grande);
  };
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#0b0d10',
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 3 },   // en el movil, varios dedos a la vez
  render: {
    antialias: true,
    powerPreference: 'high-performance',
  },
  scene: [
    BootScene, MenuScene, SlotsScene, CityScene, UIScene, HideoutScene, PauseScene,
    ShopScene, MapaScene, ProgresoScene, MercadoScene, ConcesionarioScene, GimnasioScene, TiroScene,
    CinematicaScene, PersonajesScene, ClubScene, LocalScene, CasinoScene, RoboCasaScene,
  ],
});

Tactil.montar(game);
engancharAndroid(game);

window.SantaPerdida = { game };
