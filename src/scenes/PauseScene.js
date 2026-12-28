import { IDIOMA, cambiarIdioma } from '../i18n/i18n.js';
import { TACTIL, acercar } from '../core/Tactil.js';
import { panelControles } from '../core/panelControles.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { GameState } from '../core/GameState.js';
import { Audio } from '../core/Audio.js';
import { COLORS } from '../config/balance.js';
import { EventBus, EVT } from '../core/EventBus.js';

const FONT = 'Bungee, Anton, Impact, sans-serif';

// Menu de pausa. Se abre con ESC mientras juegas y sirve para guardar, empezar
// de cero o volver al menu principal sin tener que recargar la pagina.
export class PauseScene extends Phaser.Scene {
  constructor() {
    super({ key: 'PauseScene', active: false });
  }

  create() {
    const w = this.scale.width;
    const h = this.scale.height;
    Audio.menuOpen();
    // en el movil las opciones tienen que caber debajo de un dedo
    acercar(this, 444);

    this.add.image(0, 0, 'px').setOrigin(0, 0)
      .setDisplaySize(w, h).setTint(0x05060a).setAlpha(0.72);

    // El panel y el reparto de dentro estan medidos para que quepan las SIETE
    // opciones mas el aviso. Antes eran 340 px de alto con las opciones cada
    // 42: la ultima caia en h/2+180, fuera del panel, y el aviso estaba en
    // h/2+148, o sea PISANDO las opciones.
    this.add.image(w / 2, h / 2, 'px')
      .setDisplaySize(440, 412).setTint(0x0d1014).setAlpha(0.95);

    this.add.text(w / 2, h / 2 - 172, 'PAUSA', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 6,
      fontSize: '42px', color: '#e8b54a',
    }).setOrigin(0.5);

    this.opciones = [
      { label: 'SEGUIR JUGANDO', accion: () => this.reanudar() },
      { label: `GUARDAR EN LA ${SaveSystem.ranura}`, accion: () => this.guardar() },
      { label: 'CAMBIAR DE PARTIDA', accion: () => this.aLasRanuras() },
      { label: 'EMPEZAR DE CERO AQUÍ', accion: () => this.nueva() },
      { label: 'ESTADÍSTICAS', accion: () => this.verAtributos() },
      // la gente de Santa Perdida que ya conoces (PersonajesScene)
      { label: 'PERSONAJES', accion: () => this.verPersonajes() },
      { label: 'CONTROLES', accion: () => this.controles() },
      { label: IDIOMA === 'en' ? 'ESPAÑOL' : 'ENGLISH', accion: () => this.idioma() },
      { label: 'VOLVER AL MENÚ', accion: () => this.alMenu() },
    ];

    this.indice = 0;
    this.items = this.opciones.map((op, i) =>
      this.add.text(w / 2, h / 2 - 118 + i * 33, op.label, {
        fontFamily: FONT, stroke: '#05060a', strokeThickness: 4,
        fontSize: '24px', color: COLORS.ink,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true })
        // con el raton suena igual que con las flechas, pero solo al CAMBIAR
        // de opcion: pasando por encima de la que ya esta elegida sonaba en
        // cada temblor del raton y era un traqueteo insoportable
        .on('pointerover', () => {
          if (this.indice === i) return;
          this.indice = i;
          this.pintar();
          Audio.menuMove();
        })
        .on('pointerdown', () => {
          if (this.panel) return;
          // se elige LO QUE SE TOCA: con el dedo no hay "pasar por encima"
          this.indice = i;
          this.pintar();
          this.elegir();
        })
    );

    this.cursor = this.add.text(0, 0, '>', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 3,
      fontSize: '22px', color: '#e8b54a',
    }).setOrigin(0.5);

    this.aviso = this.add.text(w / 2, h / 2 + 178, 'ESC para seguir jugando', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 2,
      fontSize: '14px', color: COLORS.dim,
    }).setOrigin(0.5);

    this.panel = null;
    this.confirmando = false;
    this.pintar();

    this.teclas = this.input.keyboard.addKeys({
      arriba: 'UP', abajo: 'DOWN', w: 'W', s: 'S',
      entrar: 'ENTER', espacio: 'SPACE', salir: 'ESC',
    });
    this.input.keyboard.addCapture('UP,DOWN,W,S,ENTER,SPACE,ESC');
    // al volver de PERSONAJES, el ESC con el que se cerro no puede cerrar
    // tambien la pausa
    this.events.on('resume', () => this.input.keyboard.resetKeys());
  }

  // cambia todo lo que hay en pantalla, sin salir de la partida
  idioma() {
    cambiarIdioma(this.game);
    this.items[7].setText(IDIOMA === 'en' ? 'ESPAÑOL' : 'ENGLISH');
    this.pintar();
  }

  pintar() {
    this.items.forEach((item, i) => {
      const elegido = i === this.indice;
      item.setColor(elegido ? '#e8b54a' : COLORS.ink);
      item.setScale(elegido ? 1.06 : 1);
    });
    const sel = this.items[this.indice];
    this.cursor.setPosition(sel.x - sel.width / 2 - 24, sel.y);
  }

  mover(paso) {
    this.indice = (this.indice + paso + this.opciones.length) % this.opciones.length;
    this.confirmando = false;
    this.items[3].setText('EMPEZAR DE CERO AQUÍ');
    this.pintar();
    Audio.menuMove();
  }

  elegir() {
    Audio.menuSelect();
    this.opciones[this.indice].accion();
  }

  // ---------- acciones ----------

  reanudar() {
    this.scene.resume('CityScene');
    this.scene.resume('UIScene');
    this.scene.stop();
  }

  guardar() {
    const ok = SaveSystem.save();
    this.aviso.setColor(ok ? '#8fd694' : '#d9584a');
    this.aviso.setText(ok ? 'PARTIDA GUARDADA' : 'No se ha podido guardar');
  }

  aLasRanuras() {
    SaveSystem.save();
    this.apagarSonido();
    this.scene.stop('UIScene');
    this.scene.stop('CityScene');
    this.scene.stop();
    this.scene.start('SlotsScene');
  }

  // pide confirmacion: borrar la partida sin querer seria una faena
  nueva() {
    if (!this.confirmando) {
      this.confirmando = true;
      this.items[3].setText(`¿SEGURO? BORRA LA PARTIDA ${SaveSystem.ranura}`);
      this.aviso.setColor(COLORS.danger);
      this.aviso.setText('Vuelve a pulsar para empezar de cero en esta ranura');
      this.pintar();
      return;
    }
    SaveSystem.clear();
    GameState.reset();
    this.apagarSonido();
    this.scene.stop('UIScene');
    this.scene.stop('CityScene');
    this.scene.stop();
    this.scene.start('CityScene');
  }

  // Como esta el personaje ahora mismo. Cada barra dice ademas PARA QUE sirve:
  // un numero sin explicacion no le dice nada a nadie.
  verAtributos() {
    if (this.panel) {
      this.panel.destroy();
      this.panel = null;
      this.items.forEach((t) => t.setVisible(true));
      return;
    }
    this.items.forEach((t) => t.setVisible(false));
    const w = this.scale.width;
    const h = this.scale.height;
    const a = GameState.atributos;

    const filas = [
      ['GRASA', a.grasa, 'comes mucho: más lento, pero aguantas'],
      ['MÚSCULO', a.musculo, `pegas más fuerte · vida máxima ${GameState.vidaMaxima}`],
      ['AGUANTE', a.aguante, 'cuanto corres seguido'],
      ['VOLANTE', a.volante, 'el coche agarra mejor en las curvas'],
      ['PUNTERÍA', a.punteria, 'dispara más junto con todas las armas'],
      ['COMO TE MIRAN', a.atractivo, 'precios y encargos mejores'],
    ];

    this.panel = this.add.container(w / 2, h / 2);
    const fondo = this.add.image(0, 0, 'px')
      .setInteractive().on('pointerdown', () => this.verAtributos())
      .setDisplaySize(600, 360).setTint(0x0d1014).setAlpha(0.98);
    this.panel.add(fondo);

    this.panel.add(this.add.text(0, -150, 'COMO ESTAS', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 5,
      fontSize: '30px', color: '#e8b54a',
    }).setOrigin(0.5));

    filas.forEach(([nombre, valor, para], i) => {
      const y = -95 + i * 46;
      this.panel.add(this.add.text(-260, y - 12, nombre, {
        fontFamily: FONT, stroke: '#05060a', strokeThickness: 2,
        fontSize: '16px', color: COLORS.ink,
      }));
      this.panel.add(this.add.text(-260, y + 8, para, {
        fontFamily: FONT, stroke: '#05060a', strokeThickness: 2,
        fontSize: '12px', color: COLORS.dim,
      }));
      this.panel.add(this.add.image(60, y, 'px')
        .setOrigin(0, 0.5).setDisplaySize(180, 9).setTint(0x2a2f38));
      this.panel.add(this.add.image(60, y, 'px')
        .setOrigin(0, 0.5)
        .setDisplaySize(Math.max(2, 180 * (valor / 100)), 9)
        .setTint(valor > 66 ? 0x8fd694 : valor > 33 ? 0xe8b54a : 0x8a8578));
      this.panel.add(this.add.text(252, y, String(Math.round(valor)), {
        fontFamily: FONT, stroke: '#05060a', strokeThickness: 2,
        fontSize: '15px', color: COLORS.dim,
      }).setOrigin(0, 0.5));
    });

    this.panel.add(this.add.text(0, 164, 'Todo esto sube solo con lo que haces', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 2,
      fontSize: '13px', color: COLORS.dim,
    }).setOrigin(0.5));
  }

  verPersonajes() {
    this.scene.pause();
    this.scene.launch('PersonajesScene');
  }

  controles() {
    if (this.panel) {
      this.panel.destroy();
      this.panel = null;
      this.items.forEach((t) => t.setVisible(true));
      return;
    }
    this.items.forEach((t) => t.setVisible(false));
    this.panel = panelControles(this, () => this.controles());
  }

  alMenu() {
    SaveSystem.save();
    this.apagarSonido();
    EventBus.emit(EVT.NOTIFY, { text: '', tone: 'dim' });
    this.scene.stop('UIScene');
    this.scene.stop('CityScene');
    this.scene.stop();
    this.scene.start('MenuScene');
  }

  apagarSonido() {
    Audio.engine(false, 0, false);
    Audio.skid(0);
    Audio.siren(0);
  }

  update() {
    const k = this.teclas;
    if (this.panel) {
      // con el panel de controles abierto, cualquier tecla lo cierra
      if (Phaser.Input.Keyboard.JustDown(k.entrar) ||
          Phaser.Input.Keyboard.JustDown(k.espacio) ||
          Phaser.Input.Keyboard.JustDown(k.salir)) {
        this.controles();
      }
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(k.arriba) || Phaser.Input.Keyboard.JustDown(k.w)) {
      this.mover(-1);
    }
    if (Phaser.Input.Keyboard.JustDown(k.abajo) || Phaser.Input.Keyboard.JustDown(k.s)) {
      this.mover(1);
    }
    if (Phaser.Input.Keyboard.JustDown(k.entrar) || Phaser.Input.Keyboard.JustDown(k.espacio)) {
      this.elegir();
    }
    // el sonido de cerrar va AQUI y no dentro de reanudar(): eligiendo
    // "SEGUIR JUGANDO" con ENTER ya suena el de elegir, y los dos juntos se
    // pisaban y quedaba un ruido sucio
    if (Phaser.Input.Keyboard.JustDown(k.salir)) {
      Audio.menuClose();
      this.reanudar();
    }
  }
}
