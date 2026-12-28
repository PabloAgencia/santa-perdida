import { Tactil, TACTIL } from '../core/Tactil.js';
import { EVT_RADIO } from '../systems/RadioSystem.js';
import { Audio } from '../core/Audio.js';
import { sinTildes } from '../config/personajes.js';
import { EventBus, EVT } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';
import { COLORS, TILE, BUSCA_MAXIMA } from '../config/balance.js';

// Pablo lo quiere todo en Bungee, sin excepciones
const FONT = 'Bungee, Anton, Impact, sans-serif';
const TITULO = 'Bungee, Anton, Impact, sans-serif';

const ZOOM_MOVIL = 1.35;

export class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UIScene', active: false });
  }

  create() {
    // EN EL MOVIL EL MARCADOR VA MAS GRANDE: la pantalla entera son siete
    // centimetros y a su tamaño de siempre no se lee. Se acerca la camara del
    // marcador y todo se coloca dentro del hueco que queda (this.W x this.H).
    this.zoom = TACTIL ? ZOOM_MOVIL : 1;
    this.W = this.scale.width / this.zoom;
    this.H = this.scale.height / this.zoom;
    this.cameras.main.setOrigin(0, 0).setZoom(this.zoom);
    const w = this.W;
    const h = this.H;
    this.cityCam = this.scene.get('CityScene').cameras.main;
    this.notices = [];

    // EL VELO DE LA NOCHE. Va lo primero de todo para quedar por debajo del
    // resto del HUD (el marcador se tiene que leer igual de bien a las tres
    // de la madrugada que a mediodia). MULTIPLY para que oscurezca de verdad
    // en vez de tapar el mundo con una niebla plana.
    this.veloNoche = this.add.image(0, 0, 'px').setOrigin(0, 0)
      .setDisplaySize(w, h).setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setTint(0xffffff).setAlpha(0);
    // LA LLUVIA (TiempoSystem): un velo gris encima del de la noche, las gotas
    // cayendo en diagonal por toda la pantalla y el fogonazo de los relampagos
    this.veloLluvia = this.add.image(0, 0, 'px').setOrigin(0, 0)
      .setDisplaySize(w, h).setTint(0x3a4450).setAlpha(0);
    if (!this.textures.exists('gota')) {
      const gg = this.make.graphics({}, false);
      gg.fillStyle(0xcfe0f0, 1).fillRect(0, 0, 2, 14);
      gg.generateTexture('gota', 2, 14);
      gg.destroy();
    }
    this.gotas = this.add.particles(0, 0, 'gota', {
      x: { min: -100, max: w + 200 }, y: -20,
      speedY: { min: 900, max: 1200 }, speedX: { min: -260, max: -200 },
      rotate: 14, lifespan: 800, alpha: { start: 0.6, end: 0.25 },
      quantity: 0, frequency: 16, emitting: true,
    });
    this.relampago = this.add.image(0, 0, 'px').setOrigin(0, 0)
      .setDisplaySize(w, h).setTint(0xeef4ff).setAlpha(0);
    this.onRayo = () => {
      this.tweens.killTweensOf(this.relampago);
      this.relampago.setAlpha(0.65);
      this.tweens.add({ targets: this.relampago, alpha: 0, duration: 380, ease: 'Expo.out' });
      this.time.delayedCall(700 + Math.random() * 900, () => Audio.crash(0.55));
    };
    EventBus.on('tiempo:rayo', this.onRayo);
    this.events.once('shutdown', () => EventBus.off('tiempo:rayo', this.onRayo));

    // LAS LUCES DE LOS LOCALES, justo encima del velo (ver pintarLucesNoche)
    this.lucesNoche = [];
    for (let i = 0; i < 16; i++) {
      this.lucesNoche.push(this.add.image(0, 0, 'lamp').setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    }
    this.relojTexto = this.add.text(16, TACTIL ? 188 : 38, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 3, fontSize: '14px', color: '#a49c8a',
    }).setOrigin(0, 0);

    // TODO EL MARCADOR VA ARRIBA A LA DERECHA, como en San Andreas: primero
    // lo que llevas en la mano, debajo el dinero, debajo la busca y abajo
    // del todo las barras. El mapa se baja a la esquina de abajo, que es
    // donde esta en ese juego y donde menos estorba.
    this.moneyText = this.add.text(w - 16, 56, '', {
      fontFamily: TITULO, stroke: '#05060a', strokeThickness: 5, fontSize: '34px', color: COLORS.money,
    }).setOrigin(1, 0);

    this.deliveriesText = this.add.text(16, 14, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 4,
      fontSize: '18px', color: '#c9c3b4',
    });

    this.objectiveText = this.add.text(w / 2, 20, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 5, fontSize: '23px', color: COLORS.objective,
    }).setOrigin(0.5, 0);

    this.distanceText = this.add.text(w / 2, 46, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 4, fontSize: '17px', color: '#c9c3b4',
    }).setOrigin(0.5, 0);

    this.arrow = this.add.image(0, 0, 'arrow').setVisible(false).setAlpha(0.9);

    this.buildMinimap(w);
    this.buildTerritory();
    this.buildWanted(w);
    this.buildHealth(h);

    // en el movil, al centro: las dos esquinas de abajo son de los pulgares
    this.vehiclePanel = this.add.container(TACTIL ? w / 2 + 115 : w - 20, TACTIL ? h - 8 : h - 72).setVisible(false);
    const panelBg = this.add.image(0, 0, 'px')
      .setOrigin(1, 1)
      .setDisplaySize(230, 90)
      .setTint(0x000000)
      .setAlpha(0.45);
    this.speedText = this.add.text(-16, -72, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 3, fontSize: '26px', color: COLORS.ink,
    }).setOrigin(1, 0);
    this.vehicleName = this.add.text(-16, -42, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 2, fontSize: '13px', color: COLORS.dim,
    }).setOrigin(1, 0);
    this.hpBarBg = this.add.image(-16, -14, 'px')
      .setOrigin(1, 1).setDisplaySize(198, 6).setTint(0x3a3f45);
    this.hpBar = this.add.image(-16, -14, 'px')
      .setOrigin(1, 1).setDisplaySize(198, 6).setTint(0x8fd694);
    this.gasBg = this.add.image(-16, -24, 'px')
      .setOrigin(1, 1).setDisplaySize(198, 5).setTint(0x3a3f45);
    this.gasBar = this.add.image(-16, -24, 'px')
      .setOrigin(1, 1).setDisplaySize(198, 5).setTint(0x7fc4e8);
    this.vehiclePanel.add([panelBg, this.speedText, this.vehicleName, this.hpBarBg, this.hpBar, this.gasBg, this.gasBar]);

    // La chuleta de teclas: antes era gris oscuro a 14 px sobre el asfalto y
    // no habia quien la leyera. Ahora va en dos lineas, mas grande, en claro
    // y con una banda oscura detras.
    this.helpBg = this.add.image(w - 10, h - 10, 'px')
      .setOrigin(1, 1).setDisplaySize(470, 52).setTint(0x05060a).setAlpha(0.55);
    this.helpText = this.add.text(w - 20, h - 18, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 4,
      fontSize: '17px', color: '#ddd8ca', align: 'right', lineSpacing: 3,
    }).setOrigin(1, 1);
    this.helpText.setText([
      'WASD mover · SHIFT correr · E entrar · F pegar · Q objetivo',
      'TAB arma · M mapa · P progreso · L mercado · J encargo · ESPACIO freno · K guardar',
    ]);
    this.tweens.add({
      targets: [this.helpText, this.helpBg], alpha: 0.4, delay: 16000, duration: 2500,
    });

    // la chuleta de teclas y las entregas sobran: aqui cada pixel cuenta
    if (TACTIL) for (const o of [this.helpBg, this.helpText, this.deliveriesText]) o.setVisible(false);

    this.setMoney(GameState.money);
    this.deliveriesText.setText(`Entregas: ${GameState.stats.deliveries}`);

    this.buildBigMessage(w, h);

    // EL NOMBRE DEL BARRIO al entrar en uno, abajo a la derecha, y se va solo
    this.distritoTexto = this.add.text(TACTIL ? w / 2 + 150 : w - 26, TACTIL ? h - 130 : h - 166, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 6,
      fontSize: '38px', color: '#e6e1d4',
    }).setOrigin(1, 1).setAlpha(0).setDepth(50);
    this.onDistrito = ({ nombre }) => {
      this.tweens.killTweensOf(this.distritoTexto);
      this.distritoTexto.setText(nombre).setAlpha(0);
      this.tweens.chain({
        targets: this.distritoTexto,
        tweens: [
          { alpha: 1, duration: 350 },
          { alpha: 1, duration: 2300 },
          { alpha: 0, duration: 700 },
        ],
      });
    };
    EventBus.on(EVT.DISTRITO, this.onDistrito);

    this.onHud = (d) => this.updateHud(d);
    this.onMoney = (d) => this.setMoney(d.money);
    this.onNotify = (n) => this.notify(n);
    this.onBig = (m) => {
      // muerto o detenido: fuera la radio y los avisos, que se cruzaban
      if (m.title === 'ESTAS MUERTO' || m.title === 'TE HAN DETENIDO') {
        this.tweens.killTweensOf(this.radioCaja);
        this.radioCaja.setAlpha(0);
        for (const n of this.notices.splice(0)) { this.tweens.killTweensOf(n); n.destroy(); }
      }
      this.showBigMessage(m);
    };
    EventBus.on(EVT.HUD_TICK, this.onHud);
    EventBus.on(EVT.MONEY_CHANGED, this.onMoney);
    EventBus.on(EVT.NOTIFY, this.onNotify);
    EventBus.on(EVT.BIG_MESSAGE, this.onBig);
    this.onRadio = (r) => this.mostrarRadio(r);
    EventBus.on(EVT_RADIO, this.onRadio);
    this.buildRadio(w, h);

    this.events.once('shutdown', () => {
      EventBus.off(EVT_RADIO, this.onRadio);
      EventBus.off(EVT.HUD_TICK, this.onHud);
      EventBus.off(EVT.MONEY_CHANGED, this.onMoney);
      EventBus.off(EVT.NOTIFY, this.onNotify);
      EventBus.off(EVT.BIG_MESSAGE, this.onBig);
      EventBus.off(EVT.DISTRITO, this.onDistrito);
    });
  }

  // MAREJADA FM (RadioSystem): un rotulo abajo en el centro con la emisora y
  // la frase del locutor, que entra, se queda lo que tarda en leerse y se va
  buildRadio(w, h) {
    this.radioCaja = this.add.container(w / 2, TACTIL ? 112 : h - 118).setAlpha(0).setDepth(40);
    this.radioFondo = this.add.image(0, 0, 'px').setTint(0x05060a).setAlpha(0.62);
    this.radioEmisora = this.add.text(0, -22, '', {
      fontFamily: FONT, fontSize: '14px', color: '#e8b54a', stroke: '#05060a', strokeThickness: 3,
    }).setOrigin(0.5);
    this.radioTexto = this.add.text(0, 6, '', {
      fontFamily: FONT, fontSize: '17px', color: '#f2efe6',
      stroke: '#05060a', strokeThickness: 3, align: 'center', wordWrap: { width: TACTIL ? 480 : Math.min(700, w - 80) },
    }).setOrigin(0.5, 0);
    this.radioCaja.add([this.radioFondo, this.radioEmisora, this.radioTexto]);
  }

  mostrarRadio(r) {
    this.radioEmisora.setText((r.noticia ? 'ULTIMA HORA · ' : '') + r.emisora);
    this.radioTexto.setText(sinTildes(r.texto).replace(/[¿¡]/g, ''));
    const alto = this.radioTexto.height + 44;
    this.radioFondo.setDisplaySize(TACTIL ? 510 : Math.min(740, this.scale.width - 40), alto).setPosition(0, alto / 2 - 34);
    this.tweens.killTweensOf(this.radioCaja);
    this.radioCaja.setAlpha(0);
    // lo que se tarda en leer: unas 14 letras por segundo, entre 6 y 14 s
    const dura = Math.max(6000, Math.min(14000, r.texto.length * 70));
    this.tweens.add({ targets: this.radioCaja, alpha: 1, duration: 350 });
    this.tweens.add({ targets: this.radioCaja, alpha: 0, duration: 600, delay: dura });
    Audio.notes(r.noticia ? [659.25, 523.25, 659.25] : [523.25, 659.25], 0.07, 'triangle', 0.05);
  }

  // EL MINIMAPA. Antes era la ciudad entera encogida en una esquina: con el
  // mapa al doble no se distinguia una calle de otra. Ahora es un recuadro
  // con zoom que te sigue, como el de los GTA, y el mapa entero se abre con M.
  buildMinimap(w) {
    const city = this.scene.get('CityScene');
    this.world = { w: city.map.pixelWidth, h: city.map.pixelHeight };
    this.mapaTam = 176;
    this.mapaZoom = 4.4;                       // pixeles de mapa por casilla
    this.mapaAncho = city.map.w * this.mapaZoom;
    this.mapaAlto = city.map.h * this.mapaZoom;

    this.mapX = 16;
    this.mapY = this.H - 16 - this.mapaTam;
    if (TACTIL) {
      // arriba a la izquierda, que abajo va la palanca. Tocarlo abre el grande.
      this.mapaTam = 150;
      this.mapX = 14;
      this.mapY = 14;
    }

    const marco = this.add.image(this.mapX - 3, this.mapY - 3, 'px')
      .setOrigin(0, 0).setDisplaySize(this.mapaTam + 6, this.mapaTam + 6)
      .setTint(0x05060a).setAlpha(0.8);
    if (TACTIL) marco.setInteractive().on('pointerdown', () => Tactil.toque('M'));

    // el contenido va en un contenedor que se desplaza, recortado por la
    // mascara del recuadro
    this.mapaMundo = this.add.container(this.mapX, this.mapY);
    this.mapaImg = this.add.image(0, 0, 'minimap')
      .setOrigin(0, 0).setDisplaySize(this.mapaAncho, this.mapaAlto).setAlpha(0.95);
    this.mapaMundo.add(this.mapaImg);

    const recorte = this.make.graphics({ add: false });
    recorte.fillStyle(0xffffff);
    recorte.fillRect(this.mapX, this.mapY, this.mapaTam, this.mapaTam);
    this.mapaMundo.setMask(recorte.createGeometryMask());

    this.mapTarget = this.add.image(0, 0, 'px')
      .setDisplaySize(9, 9).setTint(0xe8b54a).setRotation(Math.PI / 4).setVisible(false);
    // en las carreras, el punto de control de despues del que toca: mas
    // pequeño y apagado, para ver por donde sigue la ruta (como en San Andreas)
    this.mapSiguiente = this.add.image(0, 0, 'px')
      .setDisplaySize(6, 6).setTint(0xe8b54a).setAlpha(0.5).setRotation(Math.PI / 4).setVisible(false);
    this.mapPolice = [];
    this.mapContactos = [];
    this.mapPlayer = this.add.image(0, 0, 'arrow')
      .setDisplaySize(13, 13).setTint(0xf2efe6);
    this.mapaMundo.add([this.mapSiguiente, this.mapTarget, this.mapPlayer]);

    // Las armerias salen en el mapa solo cuando las has descubierto. Se
    // crean todas y se enseñan o no: asi no hay que rehacer nada al
    // encontrar una.
    this.puntosTienda = [];
    for (const t of city.shops ? city.shops.tiendas : []) {
      const q = this.toMinimap(t.x, t.y);
      const conIcono = this.textures.exists('marca-armeria');
      const punto = this.add.image(q.x, q.y, conIcono ? 'marca-armeria' : 'px')
        .setDisplaySize(conIcono ? 13 : 7, conIcono ? 13 : 7)
        .setVisible(GameState.conoce(t.clave));
      if (!conIcono) punto.setTint(0x7fd08a);
      punto.clave = t.clave;
      this.puntosTienda.push(punto);
      this.mapaMundo.add(punto);
    }

    // los puntos de referencia si se ven desde el principio: para eso estan
    for (const L of city.map.cfg.landmarks || []) {
      const q = this.toMinimap((L.x + L.w / 2) * 32, (L.y + L.h / 2) * 32);
      this.mapaMundo.add(
        this.add.image(q.x, q.y, 'px').setDisplaySize(6, 6).setTint(0xc8a465).setAlpha(0.9)
      );
    }
    if (city.hideoutDoor) {
      const q = this.toMinimap(city.hideoutDoor.x, city.hideoutDoor.y);
      const casa = this.textures.exists('marca-casa');
      const marca = this.add.image(q.x, q.y, casa ? 'marca-casa' : 'px')
        .setDisplaySize(casa ? 15 : 8, casa ? 15 : 8);
      if (!casa) marca.setTint(0xe8b54a).setAlpha(0.9);
      this.mapaMundo.add(marca);
    }

    this.add.text(this.mapX + this.mapaTam - 2, this.mapY - 17, 'M mapa', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 3,
      fontSize: '13px', color: COLORS.dim,
    }).setOrigin(1, 0);
  }
  // SEIS ESTRELLAS. Eran tres, y con seis niveles se quedaban cortas: pasabas
  // de 3 a 6 y el HUD decia lo mismo. Se han hecho un poco mas pequeñas y mas
  // juntas para que las seis quepan sin comerse el dinero.
  buildWanted(w) {
    this.wantedPips = [];
    for (let i = 0; i < BUSCA_MAXIMA; i++) {
      this.wantedPips.push(
        this.add.image(w - 16 - i * 19, 98, 'estrella')
          .setOrigin(1, 0)
          .setDisplaySize(16, 16)
          .setTint(0x3a3f45)
      );
    }
    this.wantedLabel = null;
  }

  buildBigMessage(w, h) {
    this.bigBox = this.add.container(w / 2, h / 2).setAlpha(0).setDepth(500);
    const velo = this.add.image(0, 0, 'px')
      .setDisplaySize(w, 190).setTint(0x000000).setAlpha(0.72);
    this.bigTitle = this.add.text(0, -26, '', {
      fontFamily: TITULO, stroke: '#05060a', strokeThickness: 8, fontSize: '62px', color: '#d9584a',
    }).setOrigin(0.5);
    this.bigSub = this.add.text(0, 30, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 2, fontSize: '19px', color: COLORS.ink,
    }).setOrigin(0.5);
    this.bigBox.add([velo, this.bigTitle, this.bigSub]);
  }

  showBigMessage({ title, subtitle, color = '#d9584a' }) {
    this.bigTitle.setText(title.split('').join(' ')).setColor(color);
    this.bigSub.setText(subtitle || '');
    this.tweens.killTweensOf(this.bigBox);
    this.bigBox.setAlpha(0).setScale(1.12);
    this.tweens.add({ targets: this.bigBox, alpha: 1, scale: 1, duration: 320, ease: 'Back.out' });
    this.tweens.add({ targets: this.bigBox, alpha: 0, delay: 2600, duration: 700 });
  }

  buildTerritory() {
    const yTerritorio = TACTIL ? this.mapY + this.mapaTam + 6 : this.mapY - 17;
    this.territoryText = this.add.text(this.mapX, yTerritorio, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 2, fontSize: '13px', color: COLORS.dim,
    }).setOrigin(0, 0);
    this.guerraText = this.add.text(TACTIL ? this.mapX + 60 : this.mapX, TACTIL ? 188 : this.mapY - 34, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 3, fontSize: '14px', color: COLORS.danger,
    }).setOrigin(0, 0);
  }

  updateGuerra(g) {
    this.guerraText.setText(g ? `GUERRA · ${g.faccion} · OLEADA ${g.oleada}/4` : '');
  }

  // el texto de "E para..." de hospital, taller y comida (la comisaria no
  // tiene accion, asi que ni entra aqui: ver CityScene.usarLocalCerca)
  // (tienda, comida, bar y hospital se entran: lo que se compra se ve
  // dentro, en el mostrador de LocalScene)
  textoLocal(cfg) {
    if (['curar', 'comer', 'tienda', 'beber'].includes(cfg.accion)) return `E para entrar · ${cfg.nombre}`;
    if (cfg.accion === 'pintar') return `E para pintar el coche · ${cfg.precio} €`;
    if (cfg.accion === 'gimnasio') return `E para entrar al gimnasio · ${cfg.precio} €`;
    if (cfg.accion === 'club') return `E para entrar · ${cfg.nombre} · ${cfg.precio} €`;
    if (cfg.accion === 'repostar') return 'E para repostar el deposito';
    if (cfg.accion === 'reparar') return `E para arreglar la chapa · ${cfg.precio} €`;
    return '';
  }

  // el texto de "E para..." de los negocios
  textoNegocio(n) {
    // el casino se compra y se cobra dentro, en el despacho
    if (n.esCasino) return n.enAtaque ? `${n.nombre}: ¡te lo estan atacando!` : `E para entrar · ${n.nombre}`;
    if (!n.esTuyo) return `E para comprar ${n.nombre} · ${n.precio} €`;
    if (n.enAtaque) return `${n.nombre}: ¡te lo estan atacando!`;
    if (n.caja <= 0) return `${n.nombre}: la caja esta vacia`;
    return `E para cobrar ${n.nombre} · ${n.caja} €`;
  }

  updateTerritory(info) {
    if (!info) {
      this.territoryText.setText('');
      return;
    }
    const signo = info.rep > 0 ? '+' : '';
    this.territoryText.setText(`${info.short}  ${signo}${info.rep}`);
    this.territoryText.setColor(
      info.hostile ? COLORS.danger : info.rep >= 30 ? COLORS.money : COLORS.dim
    );
  }

  // Las barras y el arma, arriba a la derecha y con el mismo orden que en
  // San Andreas: arma arriba del todo, dinero, busca, chaleco y salud.
  buildHealth(h) {
    const w = this.W;
    const der = w - 16;
    const ANCHO = 150;
    const yChaleco = 126;
    const ySalud = 146;

    // el arma que llevas, con su munición al lado
    this.armaIcono = this.add.image(der - 4, 8, 'icono-puno')
      .setOrigin(1, 0).setDisplaySize(40, 40).setVisible(false);
    this.armaTexto = this.add.text(der - 50, 16, '', {
      fontFamily: TITULO, stroke: '#05060a', strokeThickness: 4,
      fontSize: '25px', color: COLORS.ink,
    }).setOrigin(1, 0);

    // El icono va FUERA de la barra, a su izquierda, y el relleno se vacia
    // hacia la derecha: es como se lee en San Andreas.
    const izq = der - ANCHO;
    this.healthAncho = ANCHO - 4;

    this.armorIcono = this.add.image(izq - 14, yChaleco + 8, 'hud-escudo')
      .setOrigin(0.5, 0.5).setDisplaySize(20, 20).setVisible(false);
    this.armorBg = this.add.image(der, yChaleco, 'px')
      .setOrigin(1, 0).setDisplaySize(ANCHO, 16).setTint(0x05060a).setAlpha(0.62).setVisible(false);
    this.armorBar = this.add.image(izq + 2, yChaleco + 2, 'px')
      .setOrigin(0, 0).setDisplaySize(ANCHO - 4, 12).setTint(0xdfe4ea).setVisible(false);

    this.healthIcono = this.add.image(izq - 14, ySalud + 8, 'hud-corazon')
      .setOrigin(0.5, 0.5).setDisplaySize(21, 21);
    this.add.image(der, ySalud, 'px')
      .setOrigin(1, 0).setDisplaySize(ANCHO, 16).setTint(0x05060a).setAlpha(0.62);
    this.healthBar = this.add.image(izq + 2, ySalud + 2, 'px')
      .setOrigin(0, 0).setDisplaySize(ANCHO - 4, 12).setTint(0xd9384a);
    this.healthLabel = null;

    // el aliento: solo sale cuando no esta lleno, para no ensuciar la pantalla
    this.stamBg = this.add.image(der, ySalud + 20, 'px')
      .setOrigin(1, 0).setDisplaySize(ANCHO, 7).setTint(0x05060a).setAlpha(0.62).setVisible(false);
    this.stamBar = this.add.image(izq + 2, ySalud + 21, 'px')
      .setOrigin(0, 0).setDisplaySize(ANCHO - 4, 5).setTint(0x6f9ad9).setVisible(false);

    // aviso de "E para...", encima del mapa de la esquina
    // (en el movil abajo en el centro y mas grande: el boton ACCION se enciende)
    this.accionTexto = this.add.text(w / 2, TACTIL ? h - 104 : h - 18, '', {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 3, fontSize: TACTIL ? '20px' : '18px',
      color: COLORS.objective,
    }).setOrigin(0.5, 1);
  }
  // coordenadas dentro del contenedor del mapa, no de la pantalla
  toMinimap(x, y) {
    return {
      x: (x / this.world.w) * this.mapaAncho,
      y: (y / this.world.h) * this.mapaAlto,
    };
  }

  updateMinimap(d) {
    const p = this.toMinimap(d.player.x, d.player.y);

    // el mapa se desplaza para llevarte en el centro, y se frena en los
    // bordes para no enseñar el vacio de fuera de la ciudad
    const medio = this.mapaTam / 2;
    const ox = Phaser.Math.Clamp(medio - p.x, this.mapaTam - this.mapaAncho, 0);
    const oy = Phaser.Math.Clamp(medio - p.y, this.mapaTam - this.mapaAlto, 0);
    this.mapaMundo.setPosition(this.mapX + ox, this.mapY + oy);

    this.mapPlayer.setPosition(p.x, p.y).setRotation((d.player.angle || 0) + Math.PI / 2);

    for (const punto of this.puntosTienda) {
      if (!punto.visible && GameState.conoce(punto.clave)) punto.setVisible(true);
    }

    if (d.target) {
      const t = this.toMinimap(d.target.x, d.target.y);
      this.mapTarget.setPosition(t.x, t.y).setVisible(true);
    } else {
      this.mapTarget.setVisible(false);
    }
    if (d.siguiente) {
      const s = this.toMinimap(d.siguiente.x, d.siguiente.y);
      this.mapSiguiente.setPosition(s.x, s.y).setVisible(true);
    } else {
      this.mapSiguiente.setVisible(false);
    }

    const contactos = d.contactos || [];
    while (this.mapContactos.length < contactos.length) {
      const trabajo = this.textures.exists('marca-trabajo');
      const punto = this.add.image(0, 0, trabajo ? 'marca-trabajo' : 'px')
        .setDisplaySize(trabajo ? 13 : 8, trabajo ? 13 : 8);
      punto.conIcono = trabajo;
      this.mapContactos.push(punto);
      this.mapaMundo.add(punto);
    }
    this.mapContactos.forEach((punto, i) => {
      if (i < contactos.length) {
        const q = this.toMinimap(contactos[i].x, contactos[i].y);
        punto.setPosition(q.x, q.y).setVisible(true);
        if (!punto.conIcono) punto.setTint(contactos[i].color);
      } else {
        punto.setVisible(false);
      }
    });

    // los enemigos: puntos rojos (los coches, algo mas grandes)
    const enemigos = d.enemigos || [];
    this.mapEnemigos = this.mapEnemigos || [];
    while (this.mapEnemigos.length < enemigos.length) {
      const dot = this.add.image(0, 0, 'px').setTint(0xe8463a);
      this.mapEnemigos.push(dot);
      this.mapaMundo.add(dot);
    }
    this.mapEnemigos.forEach((dot, i) => {
      if (i < enemigos.length) {
        const q = this.toMinimap(enemigos[i].x, enemigos[i].y);
        const t = enemigos[i].coche ? 8 : 5;
        dot.setPosition(q.x, q.y).setDisplaySize(t, t).setVisible(true);
      } else {
        dot.setVisible(false);
      }
    });

    const police = d.police || [];
    while (this.mapPolice.length < police.length) {
      const dot = this.add.image(0, 0, 'px').setDisplaySize(7, 7).setTint(0x5aa8e8);
      this.mapPolice.push(dot);
      this.mapaMundo.add(dot);
    }
    this.mapPolice.forEach((dot, i) => {
      if (i < police.length) {
        const q = this.toMinimap(police[i].x, police[i].y);
        dot.setPosition(q.x, q.y).setVisible(true);
      } else {
        dot.setVisible(false);
      }
    });
  }
  updateWanted(level, perdiendo = false) {
    this.wantedPips.forEach((pip, i) => {
      const puesta = i < level;
      pip.setTint(puesta ? 0xf2d06b : 0x2a2f36);
      pip.setAlpha(puesta ? 1 : 0.45);
    });

    if (this.latido) { this.latido.stop(); this.latido = null; }

    // SALIENDO DEL TALLER: todas las estrellas puestas parpadean juntas
    // mientras se estan yendo solas. Manda sobre el parpadeo normal de la
    // ultima: aqui lo que importa es "se esta perdiendo", no "vas al limite".
    if (perdiendo && level > 0) {
      const puestas = this.wantedPips.slice(0, level);
      this.latido = this.tweens.add({
        targets: puestas, alpha: { from: 1, to: 0.25 },
        duration: 260, yoyo: true, repeat: -1,
      });
      return;
    }

    // LA ULTIMA PARPADEA. Con seis estrellas encima hace falta que se note
    // que estas en lo mas alto y no en un nivel cualquiera.
    const ultima = this.wantedPips[level - 1];
    if (ultima && level >= BUSCA_MAXIMA - 1) {
      this.latido = this.tweens.add({
        targets: ultima, alpha: { from: 1, to: 0.35 },
        duration: 320, yoyo: true, repeat: -1,
      });
    }
  }

  // la vida maxima sube con el musculo, asi que la barra se mide contra ella
  updateHealth(health, maximo = 100) {
    const ratio = Phaser.Math.Clamp(health / (maximo || 100), 0, 1);
    this.healthBar.setDisplaySize(Math.max(0, this.healthAncho * ratio), 12);
    // en San Andreas la salud siempre es del mismo color; solo parpadea
    // cuando estas a punto de caer, que es cuando hay que enterarse
    this.healthBar.setTint(ratio > 0.22 ? 0xd9384a : 0xff6b5a);
    this.healthIcono.setAlpha(ratio > 0.22 ? 1 : 0.35 + Math.abs(Math.sin(this.time.now / 160)) * 0.65);
  }

  updateBlindaje(valor) {
    const puesto = valor > 0;
    this.armorBg.setVisible(puesto);
    this.armorBar.setVisible(puesto);
    this.armorIcono.setVisible(puesto);
    if (!puesto) return;
    this.armorBar.setDisplaySize(
      Math.max(0, this.healthAncho * Phaser.Math.Clamp(valor / 100, 0, 1)), 12
    );
  }

  updateAliento(ratio) {
    const lleno = ratio >= 0.999;
    this.stamBg.setVisible(!lleno);
    this.stamBar.setVisible(!lleno);
    if (lleno) return;
    this.stamBar.setDisplaySize(Math.max(0, this.healthAncho * Phaser.Math.Clamp(ratio, 0, 1)), 4);
    this.stamBar.setTint(ratio > 0.25 ? 0x6f9ad9 : 0xd9584a);
  }

  setMoney(money) {
    this.moneyText.setText(`${money.toLocaleString('es-ES')} €`);
  }

  update() {
    this.pintarLucesNoche();
  }

  // DE NOCHE, LOS LOCALES ENCENDIDOS (LocalSystem.luces). El velo de la noche
  // es una sola imagen que oscurece la pantalla entera por encima de la
  // ciudad: cualquier luz pintada en la ciudad queda apagada por el. Asi que
  // estas se pintan aqui, en la pantalla, encima del velo, siguiendo a la
  // camara de la ciudad en cada fotograma. Solo las que se ven (hay 16
  // preparadas, de sobra para lo que cabe en pantalla).
  pintarLucesNoche() {
    const city = this.scene.get('CityScene');
    const luces = city && city.locales && city.locales.luces;
    const noche = Phaser.Math.Clamp(this.veloNoche.alpha / 0.76, 0, 1);
    let n = 0;
    if (luces && noche > 0.02) {
      const cam = this.cityCam;
      const v = cam.worldView;
      const M = 120;
      for (const l of luces) {
        if (n >= this.lucesNoche.length) break;
        if (l.x < v.x - M || l.x > v.right + M || l.y < v.y - M || l.y > v.bottom + M) continue;
        const img = this.lucesNoche[n++];
        const tam = 180 * cam.zoom;
        const z = this.zoom;
        img.setPosition(((l.x - v.x) * cam.zoom + cam.x) / z, ((l.y - v.y) * cam.zoom + cam.y) / z)
          .setDisplaySize(tam / z, tam / z).setTint(l.color).setAlpha(noche * 0.75).setVisible(true);
      }
    }
    for (let i = n; i < this.lucesNoche.length; i++) this.lucesNoche[i].setVisible(false);
  }

  updateLluvia(i) {
    this.veloLluvia.setAlpha(0.22 * i);
    // de nada a unas 22 gotas por tanda con tormenta (unas 1.100 en pantalla)
    this.gotas.setQuantity(Math.round(i * 22));
  }

  updateDiaNoche(velo) {
    if (!velo) return;
    this.veloNoche.setTint(velo.color).setAlpha(velo.alpha);
    const h = Math.floor(velo.hora);
    const m = Math.floor((velo.hora - h) * 60);
    this.relojTexto.setText(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }

  updateHud(d) {
    this.deliveriesText.setText(`Entregas: ${d.deliveries}`);

    // una mision manda sobre el encargo de reparto
    const m = d.mission;
    const destino = m ? m.objetivo : d.target;

    if (m) {
      this.objectiveText.setColor('#e8b54a');
      this.objectiveText.setText(`${m.nombre}   ${m.pasoActual}/${m.pasos}`);
      const partes = [m.texto];
      if (destino) {
        partes.push(`${Math.round(
          Phaser.Math.Distance.Between(d.player.x, d.player.y, destino.x, destino.y) / TILE
        )} m`);
      }
      if (m.restante !== null) partes.push(`${Math.ceil(m.restante)} s`);
      this.distanceText.setText(partes.join('  ·  '));
    } else {
      this.objectiveText.setColor(COLORS.objective);
      this.objectiveText.setText(d.objective);
      if (destino) {
        const tiles = Math.round(
          Phaser.Math.Distance.Between(d.player.x, d.player.y, destino.x, destino.y) / TILE
        );
        const time = d.remaining !== null ? `  ·  ${Math.ceil(d.remaining)} s para la prima` : '';
        this.distanceText.setText(`${tiles} m${time}`);
      } else {
        this.distanceText.setText('');
      }
    }

    d = Object.assign({}, d, { target: destino });
    this.updateArrow(destino);
    this.updateMinimap(d);
    this.updateWanted(d.wanted || 0, !!d.perdiendoBusca);
    this.updateHealth(d.health ?? 100, d.healthMax ?? 100);
    this.updateBlindaje(d.blindaje ?? 0);
    this.updateAliento(d.aliento ?? 1);
    this.accionTexto.setText(
      d.roboTexto ? d.roboTexto
        : d.tiendaCerca ? 'E para entrar en la armeria'
        : d.armasConfCerca ? 'E para recuperar tus armas · 500 €'
        : d.localCerca ? this.textoLocal(d.localCerca)
        : d.negocioCerca ? this.textoNegocio(d.negocioCerca)
        : d.gruaCerca ? (d.gruaCerca.cooldown
            ? `Espera ${d.gruaCerca.cooldown} s para traer otro coche`
            : `E para entregar el ${d.gruaCerca.nombre} en la grua · ${d.gruaCerca.pago} €`)
        : d.desguaceCerca ? (d.desguaceCerca.cooldown
            ? `Espera ${d.desguaceCerca.cooldown} s para vender otro coche`
            : `E para vender el coche aqui · ${d.desguaceCerca.pago} €`)
        : d.carreraCerca ? 'E para empezar la carrera'
        : d.guerraCerca ? `E para desafiar a ${d.guerraCerca}`
        : d.concesionarioCerca ? 'E para entrar en el concesionario'
        : d.maquinaCerca ? 'E para comprar algo de comer'
        : ''
    );
    if (d.arma) {
      this.armaIcono.setTexture(`icono-${d.arma.clave}`).setVisible(true);
      // los puños y el bate no gastan nada, asi que no se pone numero
      this.armaTexto.setText(d.arma.balas === null ? '' : `${d.arma.balas}`);
      this.armaTexto.setColor(d.arma.balas === 0 ? COLORS.danger : COLORS.ink);
    } else {
      this.armaIcono.setVisible(false);
      this.armaTexto.setText('');
    }
    this.updateTerritory(d.territory);
    this.updateGuerra(d.guerraActiva);
    this.updateDiaNoche(d.diaNoche);
    this.updateLluvia(d.lluvia || 0);

    this.vehiclePanel.setVisible(d.driving);
    if (d.driving) {
      this.speedText.setText(`${d.speed} km/h`);
      this.vehicleName.setText(d.vehicleName.toUpperCase());
      this.hpBar.setDisplaySize(Math.max(0, 198 * d.hp), 6);
      this.hpBar.setTint(d.hp > 0.5 ? 0x8fd694 : d.hp > 0.2 ? 0xe8b54a : 0xd9584a);
      const g = d.gasolina ?? 1;
      this.gasBar.setDisplaySize(Math.max(0, 198 * g), 5);
      // en reserva parpadea
      const parpadeo = g <= 0.15 && Math.floor(this.time.now / 350) % 2 === 0;
      this.gasBar.setTint(g > 0.15 ? 0x7fc4e8 : parpadeo ? 0xffffff : 0xd9584a);
    }
  }

  updateArrow(target) {
    if (!target) {
      this.arrow.setVisible(false);
      return;
    }
    const view = this.cityCam.worldView;
    if (view.contains(target.x, target.y)) {
      this.arrow.setVisible(false);
      return;
    }
    const ang = Math.atan2(target.y - view.centerY, target.x - view.centerX);
    const w = this.W;
    const h = this.H;
    const px = w / 2 + Math.cos(ang) * (w / 2 - 80);
    const py = h / 2 + Math.sin(ang) * (h / 2 - 80);
    this.arrow.setPosition(px, py).setRotation(ang + Math.PI / 2).setVisible(true);
  }

  notify({ text, tone = 'ink' }) {
    const color = COLORS[tone] || COLORS.ink;
    const label = this.add.text(16, 0, text, {
      fontFamily: FONT, stroke: '#05060a', strokeThickness: 4, fontSize: '18px', color,
    }).setAlpha(0);

    this.notices.unshift(label);
    if (this.notices.length > 4) this.notices.pop().destroy();
    this.layoutNotices();

    this.tweens.add({ targets: label, alpha: 1, duration: 180 });
    this.tweens.add({
      targets: label,
      alpha: 0,
      delay: 3600,
      duration: 700,
      onComplete: () => {
        const i = this.notices.indexOf(label);
        if (i >= 0) this.notices.splice(i, 1);
        label.destroy();
        this.layoutNotices();
      },
    });
  }

  // Los avisos van MUY por encima del marcador de salud y de la linea de
  // ayuda: antes se pintaban a 56 px del borde y se pisaban unos a otros.
  // Los avisos van arriba a la izquierda, que es lo unico que queda libre:
  // el mapa ocupa la esquina de abajo y el marcador toda la derecha.
  layoutNotices() {
    this.notices.forEach((label, i) => {
      label.setPosition(16, (TACTIL ? 222 : 64) + i * 24);
    });
  }
}
