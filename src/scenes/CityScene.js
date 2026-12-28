import { montarRecorte } from '../core/Recorte.js';
import { Tactil, TACTIL } from '../core/Tactil.js';
import { SaltosSystem } from '../systems/SaltosSystem.js';
import { TiempoSystem } from '../systems/TiempoSystem.js';
import { CityMap } from '../world/CityMap.js';
import { CITY } from '../config/city.js';
import { CIUDAD_GRANDE } from '../config/ciudadGrande.js';
import { TILE, PLAYER, CAMERA, SAVE } from '../config/balance.js';
import { VEHICLE_KEYS, VEHICLES, ENGINES } from '../config/vehicles.js';
import { Player } from '../entities/Player.js';
import { Vehicle } from '../entities/Vehicle.js';
import { JobSystem } from '../systems/JobSystem.js';
import { resolveVehicleCollisions } from '../systems/VehicleCollisions.js';
import { RoadNetwork } from '../world/RoadNetwork.js';
import { TrafficSystem } from '../systems/TrafficSystem.js';
import { TrafficLights } from '../systems/TrafficLights.js';
import { NPCSystem } from '../systems/NPCSystem.js';
import { PremiosSystem } from '../systems/PremiosSystem.js';
import { PoliceSystem } from '../systems/PoliceSystem.js';
import { FactionSystem } from '../systems/FactionSystem.js';
import { MissionSystem } from '../systems/MissionSystem.js';
import { PickupSystem } from '../systems/PickupSystem.js';
import { ColeccionablesSystem } from '../systems/ColeccionablesSystem.js';
import { ShopSystem } from '../systems/ShopSystem.js';
import { PisoSystem } from '../systems/PisoSystem.js';
import { LocalSystem } from '../systems/LocalSystem.js';
import { RoboSystem } from '../systems/RoboSystem.js';
import { ROBO } from '../config/robos.js';
import { CINEMATICAS } from '../config/cinematicas.js';
import { ArmasConfiscadasSystem } from '../systems/ArmasConfiscadasSystem.js';
import { ConcesionarioSystem } from '../systems/ConcesionarioSystem.js';
import { NegocioSystem } from '../systems/NegocioSystem.js';
import { GruaSystem } from '../systems/GruaSystem.js';
import { GuerraTerritorioSystem } from '../systems/GuerraTerritorioSystem.js';
import { TrabajoVehiculoSystem } from '../systems/TrabajoVehiculoSystem.js';
import { JusticieroSystem } from '../systems/JusticieroSystem.js';
import { FACTIONS } from '../config/factions.js';
import { CombatSystem } from '../systems/CombatSystem.js';
import { ARMAS } from '../config/weapons.js';
import { ENTRENAR } from '../config/balance.js';
import { SE_ENTRA } from '../config/interiores.js';
import { claveNegocio } from '../config/negocios.js';
import { GameState } from '../core/GameState.js';
import { RadioSystem } from '../systems/RadioSystem.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { EventBus, EVT } from '../core/EventBus.js';
import { Audio } from '../core/Audio.js';
import { PintarCiudad } from '../world/PintarCiudad.js';
import { DanoVehiculos } from '../systems/DanoVehiculos.js';
import { DiaNocheSystem } from '../systems/DiaNocheSystem.js';
import { SucesosSystem } from '../systems/SucesosSystem.js';
import { EncuentroSystem } from '../systems/EncuentroSystem.js';
import { MercadoSystem } from '../systems/MercadoSystem.js';
import { CarreraSystem } from '../systems/CarreraSystem.js';

const IDLE_INPUT = {
  throttle: false, brake: false, left: false, right: false, handbrake: false,
};

// a partir de este precio un coche lleva alarma (punto 18): Bastion y Vela
// GT la llevan, el resto de la gama comprable no
const UMBRAL_ALARMA = 5000;

export class CityScene extends Phaser.Scene {
  constructor() {
    super({ key: 'CityScene', active: false });
  }

  create() {
    montarRecorte(this);   // solo se dibuja lo que se ve
    // la escena se REUTILIZA al volver del menu: todo lo que se crea "solo si
    // no existe" hay que olvidarlo, o apunta a capas ya destruidas y se cuelga
    this.capas = this.capasObj = this.callesG = this.callesRT = null;
    this.techosPorBarrio = this.techosPuestos = this.callesEncendidas = null;
    this.callesCompletas = false;
    this.enTaller = false;
    this.entrando = false;
    // CITY es la ciudad de antes (cuadricula); CIUDAD_GRANDE la nueva
    this.map = new CityMap(CIUDAD_GRANDE).generate();
    this.vehicles = [];
    this.drivingVehicle = null;
    this.autosaveTimer = 0;
    this.hudTimer = 0;
    this.puenteando = null;
    this.jobCooldown = 0;
    this.camAhead = new Phaser.Math.Vector2(0, 0);
    this.respawning = false;

    this.drawGround();
    this.drawCrosswalks();
    this.drawBuildings();
    this.drawLandmarks();

    const loaded = SaveSystem.load();
    this.guiaInicial();

    const guardarAlSalir = (e) => {
      if (e.type === 'visibilitychange' && !document.hidden) return;
      if (this.respawning || !this.player || this.player.ragdoll) return;
      SaveSystem.save();
    };
    document.addEventListener('visibilitychange', guardarAlSalir);
    window.addEventListener('pagehide', guardarAlSalir);
    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', guardarAlSalir);
      window.removeEventListener('pagehide', guardarAlSalir);
    });

    this.player = new Player(this, this.map, 0, 0);
    this.jobs = new JobSystem(this, this.map);
    this.net = new RoadNetwork(CITY, this.map);
    // el orden importa: el trafico pide conductores a los NPC al crearse
    this.npcs = new NPCSystem(this, this.map);
    this.lights = new TrafficLights(this, this.net);
    this.traffic = new TrafficSystem(this, this.map, this.net, this.lights);
    this.police = new PoliceSystem(this, this.map, this.net);
    this.factions = new FactionSystem(this, this.map);
    this.missions = new MissionSystem(this, this.map, this.net);
    this.pickups = new PickupSystem(this, this.map);
    this.coleccionables = new ColeccionablesSystem(this, this.map);

    // Los que "son tuyos" y tienen que salir SIEMPRE en el mismo edificio
    // entre cargas (piso, negocio, guerra de territorio) van primero, y cada
    // uno registra el suyo en `edificiosOcupados`. Los que se reparten al
    // azar en cada carga (armeria, locales, concesionario) van despues y
    // evitan lo ya ocupado: asi nunca hay dos carteles en el mismo sitio,
    // y lo determinista sigue siendolo (lo aleatorio es lo unico que cede).
    this.edificiosOcupados = new Set();
    this.pisos = new PisoSystem(this, this.map);
    this.negocios = new NegocioSystem(this, this.map);
    this.guerra = new GuerraTerritorioSystem(this, this.map);

    this.shops = new ShopSystem(this, this.map);
    this.locales = new LocalSystem(this, this.map);
    this.robos = new RoboSystem(this, this.map);
    this.armasConf = new ArmasConfiscadasSystem(this);
    this.concesionario = new ConcesionarioSystem(this, this.map);
    this.grua = new GruaSystem(this, this.map);
    this.mercado = new MercadoSystem(this, this.map);
    this.carreras = new CarreraSystem(this, this.map, this.net);
    this.taxista = new TrabajoVehiculoSystem(this, this.map, {
      tipo: 'taxista', vehiculo: 'taxi', nombre: 'Taxista',
      pagoBase: 55, pagoPorTile: 1.1, tiempoPorTile: 0.32, bonusATiempo: 70,
    });
    this.ambulanciaJob = new TrabajoVehiculoSystem(this, this.map, {
      tipo: 'ambulancia', vehiculo: 'ambulancia', nombre: 'Ambulancia',
      pagoBase: 70, pagoPorTile: 1.3, tiempoPorTile: 0.36, bonusATiempo: 90,
    });
    this.justiciero = new JusticieroSystem(this, this.map, this.net);
    this.diaNoche = new DiaNocheSystem();
    this.radio = new RadioSystem(this.map);
    this.tiempo = new TiempoSystem();
    this.saltos = new SaltosSystem(this, this.net);
    this.events.once('shutdown', () => this.radio.destroy());
    this.encuentros = new EncuentroSystem(this, this.map);
    this.sucesos = new SucesosSystem(this, this.map);
    this.combat = new CombatSystem(this);
    this.lentoHasta = 0;
    this.premios = new PremiosSystem(this);
    this.danos = new DanoVehiculos(this);
    this.hurtCooldown = 0;
    this.buildMinimapTexture();

    // UNA PARTIDA DE OTRO MAPA. Las posiciones guardadas (tu, tus coches, el
    // encargo a medias) eran del mapa de antes y aqui caen en cualquier
    // sitio: en el rio, en el monte, en medio de un campo. Se vuelve al
    // escondite y los coches se aparcan en las calles de al lado. Los pisos y
    // negocios van por barrio, no por posicion, y se conservan.
    const idMapa = this.map.cfg.id || 'cuadricula';
    const otroMapa = loaded && GameState.mapa !== idMapa;
    GameState.mapa = idMapa;
    if (otroMapa) {
      GameState.inVehicleId = null;
      GameState.job = null;
      const inicio = this.findStartSpot();
      const huecos = this.map.roadSpots
        .filter((s) => !this.map.isSolidBox(s.x, s.y, 34, 34))
        .sort((p, q) => Phaser.Math.Distance.Between(p.x, p.y, inicio.x, inicio.y)
          - Phaser.Math.Distance.Between(q.x, q.y, inicio.x, inicio.y));
      let h = 0;
      for (const v of GameState.vehicles) {
        // cada coche en su hueco, separados para que no salgan montados
        while (h < huecos.length && GameState.vehicles.some((o) => o !== v && o._sitio
          && Phaser.Math.Distance.Between(o._sitio.x, o._sitio.y, huecos[h].x, huecos[h].y) < 120)) h++;
        const s = huecos[h++] || inicio;
        v._sitio = s;
        v.x = s.x;
        v.y = s.y;
      }
      for (const v of GameState.vehicles) delete v._sitio;
      GameState.player = { x: inicio.x, y: inicio.y, angle: 0 };
      this.time.delayedCall(1200, () => EventBus.emit(EVT.NOTIFY, {
        text: 'Santa Perdida ha cambiado: has vuelto a tu escondite', tone: 'objective',
      }));
    }

    if (loaded && GameState.vehicles.length > 0) {
      for (const v of GameState.vehicles) {
        if (v.hp <= 0) continue;
        // F4: una partida guardada con el mapa de antes podia dejar el coche
        // dentro de una pared (el mapa ha cambiado varias veces): se le busca
        // sitio libre en la calle mas cercana
        let { x, y } = v;
        if (this.map.isSolidBox(x, y, 20, 24)) {
          const libre = this.map.roadSpots
            .filter((s) => !this.map.isSolidBox(s.x, s.y, 34, 34))
            .sort((p, q) => Phaser.Math.Distance.Between(p.x, p.y, x, y)
              - Phaser.Math.Distance.Between(q.x, q.y, x, y))[0];
          if (libre) { x = libre.x; y = libre.y; }
        }
        this.vehicles.push(
          new Vehicle(this, this.map, v.type, x, y, v.angle, {
            id: v.id, hp: v.hp, color: v.color, deTuyo: v.deTuyo,
          })
        );
      }
      // lo mismo para ti: si el guardado te dejo dentro de algo solido
      let px = GameState.player.x;
      let py = GameState.player.y;
      if (this.map.isSolidBox(px, py, 8, 8)) {
        const libre = this.findStartSpot({ x: px, y: py });
        px = libre.x;
        py = libre.y;
      }
      this.player.setPosition(px, py);
    } else {
      this.spawnDefaultVehicles();
      const start = this.findStartSpot();
      this.player.setPosition(start.x, start.y);
    }

    if (loaded && GameState.inVehicleId) {
      const v = this.vehicles.find((x) => x.id === GameState.inVehicleId);
      if (v) this.enterVehicle(v);
    }

    // No se empieza con nada encima: la ciudad es tuya y tu decides. Los
    // encargos se piden con J y las misiones se cogen en sus marcadores.
    if (loaded && GameState.job) this.jobs.restore(GameState.job);

    this.drawStreetLights();
    this.drawStreetProps();
    this.drawVegetacion();
    this.drawHideoutMarker();
    this.setupCamera();
    this.setupInput();
    this.setupEvents();

    this.scene.launch('UIScene');

    // La primera vez que se juega una partida de cero, antes de nada:
    // HISTORIA-SANTA-PERDIDA.txt. `loaded` ya dice si esto viene de un
    // guardado (`SaveSystem.load()` de arriba) o de `GameState.reset()`.
    // Tambien una partida CARGADA que aun no lo haya visto y no tenga ninguna
    // mision hecha (las empezadas antes de que existiera el prologo, 4-oct):
    // la historia todavia no ha empezado para ella. Con misiones hechas ya no
    // se fuerza; se puede ver desde PERSONAJES (tecla P).
    const sinMisiones = Object.keys(GameState.flags.misiones || {}).length === 0;
    if (!GameState.flags.prologoVisto && (!loaded || sinMisiones)) this.abrirPrologo();
  }

  // EL PROLOGO (config/cinematicas.js): la llegada de Cero a Santa Perdida.
  // Solo una vez por partida (`flags.prologoVisto`).
  abrirPrologo() {
    this.verCinematica(CINEMATICAS.prologo, () => {
      GameState.flags.prologoVisto = true;
      SaveSystem.save();
    });
  }

  // UNA CINEMATICA ENCIMA DE LA CIUDAD (CinematicaScene): la ciudad y el HUD
  // se quedan en pausa y en silencio, y al acabar se reanuda todo y se
  // llama a `alAcabar` (que la mision arranque, por ejemplo).
  verCinematica(planos, alAcabar = null) {
    if (!planos || planos.length === 0) {
      if (alAcabar) alAcabar();
      return;
    }
    this.captureState();
    Audio.engine(false, 0, false);
    Audio.skid(0);
    Audio.siren(0);
    this.scene.pause();
    this.scene.pause('UIScene');
    this.scene.launch('CinematicaScene', {
      planos,
      alAcabar: () => {
        this.scene.resume('UIScene');
        this.scene.resume();
        this.cameras.main.fadeIn(400, 0, 0, 0);
        if (alAcabar) alAcabar();
      },
    });
  }

  // Sin `desde`, el de siempre: el escondite del principio. Con `desde`
  // (donde acabaste, al morir o al detenerte), el edificio mas cercano de
  // entre el escondite y los pisos que ya son tuyos, para que comprar un
  // piso cerca de donde sueles liarla sirva de algo.
  findStartSpot(desde = null) {
    const h = this.map.hideout;
    const candidatos = [];
    if (h) candidatos.push({ x: h.px, y: h.py, ph: h.ph });
    if (this.pisos) {
      for (const p of this.pisos.pisos) {
        if (GameState.esDueno(p.clave)) candidatos.push({ x: p.edificio.px, y: p.edificio.py });
      }
    }
    if (candidatos.length === 0) return { x: this.map.pixelWidth / 2, y: this.map.pixelHeight / 2 };

    let objetivo = candidatos[0];
    if (desde) {
      let bestD = Infinity;
      for (const c of candidatos) {
        const d = Phaser.Math.Distance.Between(c.x, c.y, desde.x, desde.y);
        if (d < bestD) { bestD = d; objetivo = c; }
      }
    }

    let best = null;
    let bestDist = Infinity;
    for (const s of this.map.sidewalkSpots) {
      const d = Phaser.Math.Distance.Between(s.x, s.y, objetivo.x, objetivo.y);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best || { x: objetivo.x, y: objetivo.y + (objetivo.ph || 0) };
  }

  spawnDefaultVehicles() {
    const spots = Phaser.Utils.Array.Shuffle(this.map.roadSpots.slice());
    const wanted = 18;
    let placed = 0;

    for (const s0 of spots) {
      if (placed >= wanted) break;
      const type = VEHICLE_KEYS[placed % VEHICLE_KEYS.length];
      // en su carril y mirando hacia donde va la calle, sea en el angulo
      // que sea (antes solo habia calles horizontales o verticales)
      const edge = this.net.edgeMasCercano(s0.x, s0.y);
      if (!edge) continue;
      const pr = this.net.progreso(edge, s0.x, s0.y);
      const s = this.net.pointAlong(edge, Phaser.Math.Clamp(pr.t, 0.25, 0.75));
      const angle = edge.angle;

      if (this.map.isSolidBox(s.x, s.y, 34, 34)) continue;
      if (this.vehicles.some((v) => Phaser.Math.Distance.Between(v.x, v.y, s.x, s.y) < 160)) continue;

      const paletteSize = VEHICLES[type].palette.length;
      this.vehicles.push(
        new Vehicle(this, this.map, type, s.x, s.y, angle, {
          color: (placed * 3) % paletteSize,
        })
      );
      placed++;
    }
  }

  // ---------- camara e input ----------

  setupCamera() {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.map.pixelWidth, this.map.pixelHeight);
    cam.startFollow(this.player.sprite, true, CAMERA.followLerp, CAMERA.followLerp);
    cam.setZoom(CAMERA.zoomFoot);
    cam.setBackgroundColor(0x0b0d10);
  }

  setupInput() {
    this.keys = this.input.keyboard.addKeys({
      up: 'W', down: 'S', left: 'A', right: 'D',
      upArrow: 'UP', downArrow: 'DOWN', leftArrow: 'LEFT', rightArrow: 'RIGHT',
      run: 'SHIFT', enter: 'E', handbrake: 'SPACE', save: 'K', newJob: 'J',
      mapa: 'M', mute: 'N', pausa: 'ESC', progreso: 'P', libreta: 'L',
      atacar: 'F', objetivo: 'Q', arma: 'TAB', reintentar: 'R',
    });
    this.input.keyboard.addCapture('SPACE,UP,DOWN,LEFT,RIGHT,W,A,S,D,E,K,J,M,N,P,L,SHIFT,ESC,F,Q,TAB,R');

    // el raton tambien pega, y al volante tambien dispara
    this.input.on('pointerdown', (p) => {
      if (p.leftButtonDown() && this.scene.isActive()) {
        // el clic dispara hacia donde apunta el raton (en coordenadas del mundo)
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        // en el movil se toca la pantalla sin querer a cada rato: un toque
        // solo cuenta si es ENCIMA de alguien, y entonces va a por el
        if (TACTIL) {
          const o = this.combat.objetivoDeClic(w, { cuerpo: true }, 46);
          if (!o) return;
          this.combat.objetivo = o;
          this.atacarAhora({ x: o.x, y: o.y });
          return;
        }
        this.atacarAhora({ x: w.x, y: w.y });
      }
    });

    // los navegadores no dejan sonar nada hasta que el jugador toca algo
    const wake = () => {
      Audio.start();
      Audio.resume();
    };
    this.input.keyboard.once('keydown', wake);
    this.input.once('pointerdown', wake);
  }

  setupEvents() {
    this.onBeforeSave = () => this.captureState();
    this.onCrash = ({ vehicle, impact, otro, meEmbisten }) => {
      // Solo tiembla la pantalla si el golpe es TUYO o te pilla al lado.
      // Antes temblaba por cualquier choque del trafico al otro lado de la
      // ciudad, y sonaba igual de fuerte estuviera donde estuviera.
      const mio = vehicle === this.drivingVehicle;
      const dist = Phaser.Math.Distance.Between(vehicle.x, vehicle.y, this.player.x, this.player.y);
      const cerca = Math.max(0, 1 - dist / 700);

      if (mio) {
        GameState.bumpStat('crashes', 1);
        this.cameras.main.shake(150, Math.min(0.007, impact * 0.000022));
        Audio.crash(impact / 360);
      } else if (cerca > 0) {
        Audio.crash((impact / 360) * cerca * 0.5);
      }

      if (vehicle === this.drivingVehicle && impact > 210) {
        GameState.damage((impact - 210) * 0.05, 'choque');
      }
      // EMBESTIR a una patrulla te sube el nivel de busca. Solo si eres TU
      // quien embiste (20-nov-2026): antes contaba cualquier choque con una
      // patrulla cerca, tambien cuando ella te embestia a ti para cortarte el
      // paso, y en una persecucion de 3 estrellas subias solo hasta 6 sin
      // poder hacer nada (otra vez el fallo de apuntarte lo que hacen otros).
      // Y como mucho una estrella cada pocos segundos: pegado a la patrulla,
      // el choque se repetia cada 0,35 s.
      // (un choque de la patrulla contra una pared no lleva `otro`: no es tuyo)
      const tuyo = !!otro && otro === this.drivingVehicle && meEmbisten;
      if (vehicle.police && this.drivingVehicle && impact > 120 && tuyo
        && this.time.now - (this.ultimaEmbestida || -1e9) > 5000) {
        this.ultimaEmbestida = this.time.now;
        this.police.report(this.player.x, this.player.y, 1);
      }
    };
    this.onJobDone = () => {
      this.jobCooldown = 3;
      Audio.delivered();
    };
    this.onJobStage = () => Audio.pickup();
    this.onJobStarted = () => Audio.newJob();

    this.onPedHit = ({ pedestrian, speed, fatal, culpaDelJugador }) => {
      this.npcs.scare(pedestrian.x, pedestrian.y, fatal ? 420 : 300);

      // un atropello del trafico asusta a la gente, pero no es asunto tuyo
      if (!culpaDelJugador) return;

      // Un atropello mortal PONE la busca en 1, no la suma: antes sumaba (con
      // report(), igual que embestir una patrulla) y cargarte a cuatro
      // peatones de una tacada disparaba a 6 estrellas de golpe, mientras que
      // uno solo ya daba 2. Ahora es el mismo criterio que un tiro delante de
      // testigos (`reportarCrimen`, ver CombatSystem): un atropello no es mas
      // grave que eso. Uno que no mata no avisa a nadie.
      if (fatal && !pedestrian.ladron) this.police.denunciar(pedestrian.x, pedestrian.y, 1);
      Audio.crash(Math.min(0.7, speed / 400));
      this.cameras.main.shake(fatal ? 180 : 110, fatal ? 0.005 : 0.003);
      EventBus.emit(EVT.NOTIFY, {
        text: fatal ? 'Te lo has llevado por delante' : 'Has atropellado a alguien',
        tone: 'danger',
      });
      if (pedestrian.faction) this.factions.onMemberHurt(pedestrian.faction);
    };
    this.onHideoutExit = (datos) => {
      // se sale a la puerta por la que se entro (el escondite o el piso que
      // fuera), no siempre a la del escondite
      const puerta = this.interiorDoor || this.hideoutDoor;
      if (puerta) this.player.setPosition(puerta.x, puerta.y);
      this.player.setVisible(true);
      // por si el cuerpo cambio dentro (el gimnasio sube musculo o quema
      // grasa): no hace nada si el tramo sigue siendo el mismo
      this.player.actualizarCuerpo();
      this.hurtCooldown = 1.5;
      this.cameras.main.startFollow(
        this.player.sprite, true, CAMERA.followLerp, CAMERA.followLerp
      );
      this.cameras.main.fadeIn(420, 0, 0, 0);
      if (datos && datos.sacarCocheDe) this.sacarCocheDelGaraje(datos.sacarCocheDe, puerta);
      if (datos && datos.cocheComprado) this.entregarCocheComprado(datos.cocheComprado, puerta);
      // lo que hiciste dentro de un local (LocalScene): un atraco (2) o
      // tumbar a alguien delante de todos (1). Los de dentro ya han avisado:
      // sales con la policia de camino y la gente de la puerta se aparta.
      if (datos && datos.robo) this.robos.alSalirDeCasa(datos.robo);
      if (datos && datos.delito && puerta) {
        if (this.police) this.police.reportarCrimen(puerta.x, puerta.y, datos.delito);
        if (this.npcs) this.npcs.scare(puerta.x, puerta.y, 500);
      }
    };
    this.onDead = () => {
      // sale despedido hacia atras y un poco a un lado, no siempre igual
      this.player.iniciarRagdoll(this.player.angle + Math.PI + (Math.random() - 0.5) * 0.8);
      this.respawn('muerto');
    };
    this.onBusted = () => this.respawn('busted');

    EventBus.on(EVT.PED_HIT, this.onPedHit);
    EventBus.on(EVT.HIDEOUT_EXIT, this.onHideoutExit);
    EventBus.on(EVT.PLAYER_DEAD, this.onDead);
    EventBus.on(EVT.PLAYER_BUSTED, this.onBusted);

    EventBus.on(EVT.BEFORE_SAVE, this.onBeforeSave);
    EventBus.on(EVT.VEHICLE_CRASHED, this.onCrash);
    EventBus.on(EVT.JOB_DONE, this.onJobDone);
    EventBus.on(EVT.JOB_STAGE, this.onJobStage);
    EventBus.on(EVT.JOB_STARTED, this.onJobStarted);

    this.events.once('shutdown', () => {
      EventBus.off(EVT.BEFORE_SAVE, this.onBeforeSave);
      EventBus.off(EVT.VEHICLE_CRASHED, this.onCrash);
      EventBus.off(EVT.JOB_DONE, this.onJobDone);
      EventBus.off(EVT.JOB_STAGE, this.onJobStage);
      EventBus.off(EVT.JOB_STARTED, this.onJobStarted);
      EventBus.off(EVT.PED_HIT, this.onPedHit);
      EventBus.off(EVT.HIDEOUT_EXIT, this.onHideoutExit);
      EventBus.off(EVT.PLAYER_DEAD, this.onDead);
      EventBus.off(EVT.PLAYER_BUSTED, this.onBusted);
      if (this.danos) this.danos.limpiar();
    });
  }

  captureState() {
    GameState.player = {
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      angle: +this.player.angle.toFixed(3),
    };
    GameState.inVehicleId = this.drivingVehicle ? this.drivingVehicle.id : null;
    // el trafico se genera solo al vuelo, no tiene sentido guardarlo; los
    // aparcados por LocalSystem (ambulancia, patrulla de la comisaria)
    // tampoco, que ese sistema los recrea siempre igual al cargar (si se
    // guardaran, se duplicarian cada carga)
    // Fuera la chatarra (explotaba otra vez al cargar) y los coches de las
    // escenas y misiones. De los abandonados, solo los de al lado.
    const conducido = this.drivingVehicle;
    const validos = this.vehicles.filter((v) => v === conducido ||
      (!v.ai && !v.deLocal && !v.deEscena && !v.esBlanco && !v.deCarrera && !v.quemado && v.hp > 0));
    const lejania = (v) => Phaser.Math.Distance.Between(v.x, v.y, this.player.x, this.player.y);
    const cerca = new Set(validos.filter((v) => !v.deTuyo && v !== conducido)
      .sort((a, b) => lejania(a) - lejania(b)).slice(0, 14));
    GameState.vehicles = validos
      .filter((v) => v === conducido || v.deTuyo || cerca.has(v))
      .map((v) => v.serialize());
  }

  // ---------- entrar y salir del coche ----------

  nearestVehicle() {
    let best = null;
    let bestDist = PLAYER.enterRange;
    for (const v of this.vehicles) {
      // un chasis quemado no se conduce: es chatarra en mitad de la calle
      if (v.quemado || v.esBlanco || v.deCarrera) continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, v.x, v.y);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  // Decide si se entra sin mas (coche ocupado: se saca a quien lleve dentro,
  // o coche ya tuyo) o si hace falta puentearlo primero (punto 18: "robar
  // coches con su gracia, barra de puenteo", a lo Chinatown Wars).
  intentarEntrarEnVehiculo(v) {
    const ocupado = v.ai || v.police;
    if (ocupado || v.deTuyo || v.puenteado) {
      this.enterVehicle(v);
      return;
    }
    this.empezarPuenteo(v);
  }

  // Los caros llevan alarma: saltar la puenteas igual, pero suena y sube la
  // busca en el acto. Cuanto mas caro, mas tarda en arrancar.
  empezarPuenteo(v) {
    const caro = v.stats.price >= UMBRAL_ALARMA;
    this.puenteando = { vehicle: v, tiempo: 0, duracion: caro ? 2.6 : 1.6 };

    const barW = 46;
    this.puenteoBarraFondo = this.add.image(v.x, v.y - 34, 'px')
      .setDisplaySize(barW, 7).setTint(0x05060a).setAlpha(0.75).setDepth(9999);
    this.puenteoBarra = this.add.image(v.x - barW / 2, v.y - 34, 'px')
      .setOrigin(0, 0.5).setDisplaySize(1, 5).setTint(0xe8b54a).setDepth(9999);
    EventBus.emit(EVT.NOTIFY, { text: 'Puenteando el coche...', tone: 'dim' });
  }

  updatePuenteo(dt) {
    const p = this.puenteando;
    // si el coche desaparece de debajo (lo destroza otra cosa, se lo lleva
    // la grua de otro sistema...) se corta sin mas
    if (!this.vehicles.includes(p.vehicle) || p.vehicle.quemado) {
      this.cancelarPuenteo();
      return;
    }
    // moverte lo cancela: no estas ya pendiente del coche
    const k = this.keys;
    if (k.left.isDown || k.right.isDown || k.up.isDown || k.down.isDown ||
        k.leftArrow.isDown || k.rightArrow.isDown || k.upArrow.isDown || k.downArrow.isDown) {
      this.cancelarPuenteo();
      return;
    }

    p.tiempo += dt;
    const barW = 46;
    // el coche se puede desplazar si otro le da un golpe mientras puenteas:
    // la barra le sigue para no quedarse flotando en el sitio equivocado
    this.puenteoBarraFondo.setPosition(p.vehicle.x, p.vehicle.y - 34);
    this.puenteoBarra.setPosition(p.vehicle.x - barW / 2, p.vehicle.y - 34);
    this.puenteoBarra.setDisplaySize(Math.max(1, barW * (p.tiempo / p.duracion)), 5);

    if (p.tiempo >= p.duracion) {
      const v = p.vehicle;
      const caro = v.stats.price >= UMBRAL_ALARMA;
      this.puenteoBarraFondo.destroy();
      this.puenteoBarra.destroy();
      this.puenteando = null;
      v.puenteado = true;
      if (caro) this.dispararAlarma();
      this.enterVehicle(v);
    }
  }

  cancelarPuenteo() {
    if (!this.puenteando) return;
    this.puenteoBarraFondo.destroy();
    this.puenteoBarra.destroy();
    this.puenteando = null;
  }

  dispararAlarma() {
    Audio.notes([880, 587, 880, 587, 880], 0.08, 'square', 0.16);
    GameState.raiseWanted(1);
    EventBus.emit(EVT.NOTIFY, { text: 'La alarma ha saltado', tone: 'danger' });
  }

  enterVehicle(v) {
    // si el coche llevaba a alguien dentro, se baja: unos huyen y otros se
    // encaran, como en un robo de coche de verdad
    if (v.police && this.police) {
      // la patrulla tiene su propio camino: sus agentes no existen mientras
      // van dentro, hay que crearlos al bajarlos
      this.police.robarPatrulla(v);
    } else if (v.ai && this.traffic) {
      const cond = this.traffic.soltarConductor(v);
      if (cond) this.npcs.expulsarConductor(cond, v, this.player);
    }

    this.drivingVehicle = v;
    v.occupied = true;
    v.encendido = true;
    this.player.setVisible(false);
    this.player.setPosition(v.x, v.y);
    EventBus.emit(EVT.VEHICLE_ENTERED, { vehicle: v });
    EventBus.emit(EVT.NOTIFY, { text: `${v.stats.name}`, tone: 'dim' });
  }

  exitVehicle() {
    const v = this.drivingVehicle;
    if (!v) return;
    const spot = v.findExitSpot();
    v.occupied = false;
    v.encendido = false;
    v.frenando = false;
    v.syncSprite();
    this.drivingVehicle = null;
    this.player.setPosition(spot.x, spot.y);
    this.player.setVisible(true);
    this.cameras.main.setFollowOffset(0, 0);
    EventBus.emit(EVT.VEHICLE_EXITED, { vehicle: v });
  }

  // ---------- bucle ----------

  update(time, delta) {
    const dtReal = Math.min(delta / 1000, 0.05);
    // un salto unico va a camara lenta (el salto en si cuenta en tiempo real)
    if (this.saltos) this.saltos.update(dtReal, this.drivingVehicle);
    const lento = (this.saltos && this.saltos.camaraLenta) || this.time.now < this.lentoHasta;
    const dt = lento ? dtReal * 0.4 : dtReal;
    const k = this.keys;
    GameState.avanzarCooldownVenta(dt);
    if (GameState.avanzarPerdidaBusca(dt)) {
      EventBus.emit(EVT.NOTIFY, { text: 'Te has librado de la policía', tone: 'money' });
    }

    // acabas de morir: el mundo se congela un instante mientras el cuerpo
    // cae y se desmadeja, y la pantalla se funde a negro encima (ver respawn)
    if (this.player.ragdoll) {
      this.player.actualizarRagdoll(dt);
      return;
    }

    // puenteando un coche que no es tuyo: quieto ahi hasta que arranque
    // (o se cancela solo si intentas moverte, ver updatePuenteo)
    if (this.puenteando) {
      this.updatePuenteo(dt);
      return;
    }

    const left = k.left.isDown || k.leftArrow.isDown;
    const right = k.right.isDown || k.rightArrow.isDown;
    const up = k.up.isDown || k.upArrow.isDown;
    const down = k.down.isDown || k.downArrow.isDown;

    if (Phaser.Input.Keyboard.JustDown(k.enter)) {
      // en coche: primero se prueba a meterlo en el garaje de tu piso o a
      // entregarlo en la grua; solo si ninguno aplica el E te baja como siempre
      if (this.drivingVehicle) {
        if (
          !this.robos.usar() &&
          !this.entrarEnPisoCerca() && !this.entregarEnGruaCerca() &&
          !this.venderEnDesguaceCerca() && !this.empezarCarreraCerca()
        ) this.exitVehicle();
      } else if (
        // el robo va primero: con algo en brazos el E solo sirve para la furgoneta
        !this.robos.usar() &&
        !this.missions.intentarEmpezar(this.player.x, this.player.y) &&
        !this.encuentros.intentarHablar(this.player.x, this.player.y) &&
        !this.enterHideout() &&
        !this.entrarEnPisoCerca() &&
        !this.entrarEnLaArmeria() &&
        !this.armasConf.usar() &&
        !this.usarLocalCerca() &&
        !this.usarNegocioCerca() &&
        !this.iniciarGuerraCerca() &&
        !this.entrarEnConcesionarioCerca() &&
        !this.usarMaquinaCerca()
      ) {
        const v = this.nearestVehicle();
        if (v) this.intentarEntrarEnVehiculo(v);
      }
    }

    if (Phaser.Input.Keyboard.JustDown(k.pausa)) {
      this.abrirPausa();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(k.save)) {
      const ok = SaveSystem.save();
      EventBus.emit(EVT.NOTIFY, ok
        ? { text: 'Partida guardada', tone: 'dim' }
        : { text: 'No se puede guardar en este navegador', tone: 'danger' });
    }

    // ---- pelea ----
    if (!this.drivingVehicle) {
      if (Phaser.Input.Keyboard.JustDown(k.atacar)) this.atacarAhora();
      // cambiar de objetivo vale a pie y al volante
      if (Phaser.Input.Keyboard.JustDown(k.objetivo)) {
        this.combat.siguienteObjetivo(this.drivingVehicle || this.player);
      }
      if (Phaser.Input.Keyboard.JustDown(k.arma)) this.combat.cambiarArma(1);
    }

    // R: reintentar la mision que acabas de fallar (como en los GTA)
    if (Phaser.Input.Keyboard.JustDown(k.reintentar) && this.missions) this.missions.reintentar();

    if (Phaser.Input.Keyboard.JustDown(k.mapa)) {
      this.abrirMapa();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(k.progreso)) {
      this.abrirProgreso();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(k.libreta)) {
      this.abrirLibreta();
      return;
    }

    if (Phaser.Input.Keyboard.JustDown(k.mute)) {
      const muted = Audio.toggleMute();
      EventBus.emit(EVT.NOTIFY, {
        text: muted ? 'Sonido apagado' : 'Sonido encendido',
        tone: 'dim',
      });
    }

    if (this.drivingVehicle) {
      this.drivingVehicle.update(dt, {
        throttle: up,
        brake: down,
        left,
        right,
        handbrake: k.handbrake.isDown,
        // cuanto mejor conduces, mejor agarra el coche
        pericia: GameState.atributo('volante') / 100,
        // la mejora del taxista: 3% de velocidad extra por nivel, siempre
        atajos: GameState.nivelTrabajo('taxista') * 0.03,
        lluvia: this.tiempo.intensidad,
      });
      this.drivingVehicle.gastar(dt, !!up);
      this.avisarGasolina(this.drivingVehicle);
      const metros = (this.drivingVehicle.speed * dt) / 10;
      GameState.bumpStat('metersDriven', metros);
      GameState.subirAtributo('volante', metros * ENTRENAR.volantePorMetro);
    } else {
      // con algo robado en brazos no se corre (RoboSystem)
      this.player.update(dt, { left, right, up, down, eje: Tactil.eje, run: k.run.isDown && !this.robos.cargando });
    }

    // con un robo en marcha el reloj va al ritmo de San Andreas (config/robos.js)
    this.diaNoche.update(this.robos.activo ? dt * ROBO.ritmoReloj : dt);
    this.radio.update(dt, !!this.drivingVehicle);
    this.tiempo.update(dt);
    this.lights.update(dt, this.player.x, this.player.y);

    // Para el trafico tu tambien eres un peaton cuando vas a pie: antes no
    // estabas en esta lista y ningun coche levantaba el pie por ti.
    const gente = this.drivingVehicle
      ? this.npcs.people
      : this.npcs.people.concat(this.player);
    this.traffic.update(dt, this.player.x, this.player.y, gente);

    // los aparcados solo gastan calculo mientras alguien los mueve
    for (const v of this.vehicles) {
      if (v === this.drivingVehicle || v.ai) continue;
      if (v.speed < 2) {
        v.vx = 0;
        v.vy = 0;
        // el parado con la barra de vida a la vista la repinta para que se esconda a su hora
        if (v.vidaBarra.visible) v.syncSprite();
        continue;
      }
      v.update(dt, IDLE_INPUT);
    }

    resolveVehicleCollisions(this.vehicles);
    this.premios.update(dt);
    this.npcs.update(
      dt, this.player.x, this.player.y, this.vehicles, this.player,
      !this.drivingVehicle, this.drivingVehicle
    );
    this.police.update(dt, this.player, this.drivingVehicle);
    this.factions.update(dt, this.player.x, this.player.y);
    this.missions.update(dt, this.player, this.drivingVehicle);
    this.encuentros.update(dt, this.player, !!this.drivingVehicle);
    this.sucesos.update(dt, this.player, !!this.drivingVehicle);
    this.resolvePlayerVsVehicles();
    this.updateLamps();
    this.checkPlayerHarm(dt);
    this.pickups.update(dt, this.player, !!this.drivingVehicle);
    this.coleccionables.update(this.player, !!this.drivingVehicle);
    this.shops.update(this.player, !!this.drivingVehicle);
    this.pisos.update(this.player, !!this.drivingVehicle);
    this.locales.update(this.player, !!this.drivingVehicle);
    if (!this.drivingVehicle) this.concesionario.update(this.player);
    this.negocios.update(dt, this.player);
    this.grua.update(this.player, this.drivingVehicle);
    this.mercado.update(dt, this.player, this.drivingVehicle);
    this.carreras.update(dt, this.player, this.drivingVehicle);
    this.guerra.update(dt, this.player, !!this.drivingVehicle);
    this.robos.update(dt, this.player, this.drivingVehicle);
    this.combat.update(dt, this.player, !this.drivingVehicle, this.drivingVehicle);
    this.danos.update(dt, this.vehicles, this.player, this.drivingVehicle);
    this.encanonar();

    // el coche te revienta debajo: te suelta en la calle
    if (this.drivingVehicle && this.drivingVehicle.quemado) this.exitVehicle();

    if (this.drivingVehicle) {
      const v = this.drivingVehicle;
      this.player.setPosition(v.x, v.y);
      Audio.engine(true, v.speed / v.stats.maxSpeed, up, ENGINES[v.stats.sonido || v.stats.clase]);
      Audio.skid(Math.max(0, (v.lateral - 45) / 190));
    } else {
      Audio.engine(false, 0, false);
      Audio.skid(0);
    }

    Audio.siren(this.police.nivelSirena(this.player.x, this.player.y));

    this.jobs.update(dt, this.player.x, this.player.y);
    this.armasConf.update(dt, this.player, !!this.drivingVehicle);
    this.taxista.update(dt, this.player, this.drivingVehicle);
    this.ambulanciaJob.update(dt, this.player, this.drivingVehicle);
    this.justiciero.update(dt, this.player);

    // J ofrece un trabajo: cual, segun lo que conduzcas ahora mismo (taxi,
    // ambulancia o patrulla), y si no, el reparto generico de siempre. Solo
    // uno activo a la vez.
    const hayTrabajoActivo = this.jobs.active || this.taxista.carrera ||
      this.ambulanciaJob.carrera || !!this.justiciero.fugitivo;
    if (!hayTrabajoActivo && Phaser.Input.Keyboard.JustDown(k.newJob)) {
      if (this.taxista.disponible(this.drivingVehicle)) {
        this.taxista.ofrecer({ x: this.player.x, y: this.player.y });
      } else if (this.ambulanciaJob.disponible(this.drivingVehicle)) {
        this.ambulanciaJob.ofrecer({ x: this.player.x, y: this.player.y });
      } else if (this.justiciero.disponible(this.drivingVehicle)) {
        this.justiciero.ofrecer({ x: this.player.x, y: this.player.y });
      } else {
        this.jobs.offerNew({ x: this.player.x, y: this.player.y });
      }
    }

    this.updateCamera(dt);
    this.actualizarCapas();

    this.autosaveTimer += delta;
    if (this.autosaveTimer >= SAVE.autosaveMs) {
      this.autosaveTimer = 0;
      SaveSystem.save();
    }

    this.hudTimer += delta;
    if (this.hudTimer >= 90) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  // a pie no se puede atravesar un coche: te empuja fuera
  resolvePlayerVsVehicles() {
    if (this.drivingVehicle) return;
    const r = this.player.radius;

    for (const v of this.vehicles) {
      if (Phaser.Math.Distance.Between(v.x, v.y, this.player.x, this.player.y) > v.stats.length) {
        continue;
      }
      for (const c of v.getCircles()) {
        const dx = this.player.x - c.x;
        const dy = this.player.y - c.y;
        const d = Math.hypot(dx, dy);
        const overlap = c.r + r - d;
        if (overlap <= 0) continue;

        const nx = d > 0.001 ? dx / d : 1;
        const ny = d > 0.001 ? dy / d : 0;
        const px = this.player.x + nx * overlap;
        const py = this.player.y + ny * overlap;

        // si detras hay pared, salir por el eje que quede libre
        if (!this.map.isSolidBox(px, py, r, r)) {
          this.player.setPosition(px, py);
        } else if (!this.map.isSolidBox(px, this.player.y, r, r)) {
          this.player.setPosition(px, this.player.y);
        } else if (!this.map.isSolidBox(this.player.x, py, r, r)) {
          this.player.setPosition(this.player.x, py);
        }
      }
    }
  }

  // farolas: se las lleva por delante el que va rapido, y frenan a quien pasa
  updateLamps() {
    const cerca = [];
    for (const lamp of this.lamps) {
      if (Phaser.Math.Distance.Between(lamp.x, lamp.y, this.player.x, this.player.y) > 1000) {
        continue;
      }
      cerca.push(lamp);
    }

    for (const lamp of cerca) {
      if (!lamp.alive) continue;

      for (const v of this.vehicles) {
        if (v.speed < 35) continue;
        if (Phaser.Math.Distance.Between(v.x, v.y, lamp.x, lamp.y) > v.stats.length) continue;

        let toca = false;
        for (const c of v.getCircles()) {
          if (Math.hypot(c.x - lamp.x, c.y - lamp.y) < c.r + lamp.radius) {
            toca = true;
            break;
          }
        }
        if (!toca) continue;

        if (v.speed > 80) {
          // la farola se rompe y cae, y el coche apenas lo nota
          if (lamp.romper(v.x, v.y)) {
            v.vx *= 0.92;
            v.vy *= 0.92;
            v.hp = Math.max(0, v.hp - 1.5);
            Audio.crash(0.25);
            if (v === this.drivingVehicle) this.cameras.main.shake(90, 0.0015);
          }
        } else {
          // muy despacio no la tiras: te roza y ya
          const a = Math.atan2(v.y - lamp.y, v.x - lamp.x);
          v.vx += Math.cos(a) * 25;
          v.vy += Math.sin(a) * 25;
        }
      }
    }

    // a pie tampoco se atraviesa el poste
    if (!this.drivingVehicle) {
      for (const lamp of cerca) {
        const dx = this.player.x - lamp.x;
        const dy = this.player.y - lamp.y;
        const d = Math.hypot(dx, dy);
        const solape = lamp.radius + this.player.radius - d;
        if (solape <= 0) continue;
        const nx = d > 0.001 ? dx / d : 1;
        const ny = d > 0.001 ? dy / d : 0;
        this.player.setPosition(
          this.player.x + nx * solape,
          this.player.y + ny * solape
        );
      }
    }
  }

  checkPlayerHarm(dt) {
    if (this.hurtCooldown > 0) this.hurtCooldown -= dt;
    if (this.drivingVehicle || this.hurtCooldown > 0 || GameState.health <= 0) return;

    for (const v of this.vehicles) {
      if (v.speed < 55) continue;
      if (Phaser.Math.Distance.Between(v.x, v.y, this.player.x, this.player.y) > v.stats.length) {
        continue;
      }
      for (const c of v.getCircles()) {
        if (Math.hypot(this.player.x - c.x, this.player.y - c.y) < c.r + this.player.radius) {
          this.hurtCooldown = 0.9;
          const a = Math.atan2(this.player.y - v.y, this.player.x - v.x);
          this.player.setPosition(
            this.player.x + Math.cos(a) * 24,
            this.player.y + Math.sin(a) * 24
          );
          this.cameras.main.shake(120, 0.004);
          Audio.crash(0.45);
          GameState.damage(v.speed * 0.14, 'atropello');
          return;
        }
      }
    }
  }

  respawn(reason) {
    if (this.respawning) return;
    this.respawning = true;
    this.missions.abortar(reason === 'busted' ? 'Te han detenido' : 'Has muerto');
    if (this.guerra && this.guerra.activo) this.guerra.cancelar();

    // se llevan una parte, nunca todo: quedarte a cero no deja jugar
    const fee = Math.min(300, Math.round(GameState.money * 0.25));
    const busted = reason === 'busted';

    Audio.engine(false, 0, false);
    Audio.skid(0);

    // EL MOMENTO GTA: la imagen se queda sin color, la camara se acerca despacio
    // y sale el cartel; despues, fundido. Antes era un fundido a negro en seco.
    const cam = this.cameras.main;
    if (cam.postFX && !this.fxMuerte) {
      this.fxMuerte = cam.postFX.addColorMatrix();
      this.fxMuerte.grayscale(busted ? 0.75 : 1);
    }
    this.tweens.add({ targets: cam, zoom: cam.zoom * 1.35, duration: 1700, ease: 'Sine.inOut' });
    cam.shake(240, busted ? 0.003 : 0.006);
    Audio.notes(busted ? [392, 330, 262] : [196, 174.6, 146.8, 110], 0.28, 'sawtooth', 0.07);
    this.time.delayedCall(1600, () => cam.fadeOut(500, 0, 0, 0));

    EventBus.emit(EVT.BIG_MESSAGE, {
      title: busted ? 'TE HAN DETENIDO' : 'ESTAS MUERTO',
      subtitle: busted
        ? `Sales de comisaría sin armas. Fianza: ${fee} €`
        : `Despiertas en el hospital sin armas. Te cobran ${fee} €`,
    });

    this.time.delayedCall(2200, () => {
      if (this.fxMuerte) { cam.postFX.remove(this.fxMuerte); this.fxMuerte = null; }
      if (fee > 0) GameState.spendMoney(fee, reason);
      GameState.setWanted(0);
      GameState.heal(GameState.vidaMaxima);
      GameState.blindaje = 0;   // el chaleco se queda donde te caiste
      this.police.clearAll();

      if (this.drivingVehicle) {
        this.drivingVehicle.occupied = false;
        this.drivingVehicle = null;
        this.cameras.main.setFollowOffset(0, 0);
      }
      // B4: te despiertas en la comisaria (detenido) o en el hospital
      // (muerto), y sin armas: se quedan en un aro rojo ahi al lado
      const sitio = this.sitioDeDespertar(busted);
      const spot = sitio ? sitio.spot : this.findStartSpot({ x: this.player.x, y: this.player.y });
      if (sitio) this.armasConf.confiscar(busted ? 'busted' : 'muerto', sitio.marca);
      this.player.terminarRagdoll();
      this.player.setVisible(true);

      this.player.setPosition(spot.x, spot.y);
      this.hurtCooldown = 2;
      this.cameras.main.startFollow(
        this.player.sprite, true, CAMERA.followLerp, CAMERA.followLerp
      );
      this.cameras.main.fadeIn(600, 0, 0, 0);
      this.respawning = false;
    });
  }

  // El local mas cercano del tipo que toca (comisaria / hospital): donde
  // despiertas y, a unos pasos, el aro para recuperar las armas.
  sitioDeDespertar(busted) {
    const clave = busted ? 'comisaria' : 'hospital';
    const lista = this.locales.locales.filter((l) => l.cfg.clave === clave);
    if (lista.length === 0) return null;
    let local = lista[0];
    let mejor = Infinity;
    for (const l of lista) {
      const d = Phaser.Math.Distance.Between(l.x, l.y, this.player.x, this.player.y);
      if (d < mejor) { mejor = d; local = l; }
    }
    // el aro, apartado de la puerta hacia fuera del edificio y en suelo libre
    const base = Math.atan2(local.y - local.edificio.py, local.x - local.edificio.px);
    let marca = { x: local.x, y: local.y };
    for (const giro of [0, 0.8, -0.8, 1.6, -1.6, Math.PI]) {
      const x = local.x + Math.cos(base + giro) * 78;
      const y = local.y + Math.sin(base + giro) * 78;
      if (this.map.isSolidBox(x, y, 16, 16) || this.map.isRoadPoint(x, y)) continue;
      marca = { x, y };
      break;
    }
    return { spot: { x: local.x, y: local.y }, marca };
  }

  // marcador giratorio en la puerta del escondite, como los de GTA
  drawHideoutMarker() {
    const h = this.map.hideout;
    if (!h) return;

    // La puerta se pone en el lado que da a la calle y en sitio LIBRE. Antes
    // se plantaba 26 px por debajo a ciegas y caia dentro del edificio de al
    // lado: al salir del escondite aparecias encajado en una pared.
    const candidatos = [];
    for (const dist of [24, 34, 46, 60]) {
      candidatos.push(
        { x: h.px, y: h.py + h.ph / 2 + dist },
        { x: h.px, y: h.py - h.ph / 2 - dist },
        { x: h.px + h.pw / 2 + dist, y: h.py },
        { x: h.px - h.pw / 2 - dist, y: h.py }
      );
    }

    let mejor = null;
    for (const c of candidatos) {
      if (this.map.isSolidBox(c.x, c.y, 14, 14)) continue;
      // mejor aun si mira a la calle
      if (this.map.isRoadPoint(c.x, c.y)) continue;
      mejor = c;
      break;
    }
    if (!mejor) {
      mejor = candidatos.find((c) => !this.map.isSolidBox(c.x, c.y, 14, 14)) || candidatos[0];
    }

    this.hideoutDoor = mejor;

    const aro = this.add.image(this.hideoutDoor.x, this.hideoutDoor.y, 'ring')
      .setDisplaySize(64, 64).setTint(0xe8b54a).setDepth(6);
    this.tweens.add({
      targets: aro, scale: { from: 0.85, to: 1.1 },
      duration: 1000, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
    this.add.image(this.hideoutDoor.x, this.hideoutDoor.y, 'px')
      .setDisplaySize(16, 20).setTint(0xe8b54a).setAlpha(0.8).setDepth(6);
  }

  atacarAhora(clic = null) {
    // al volante se dispara por la ventanilla, y solo con una mano
    if (this.drivingVehicle) {
      this.combat.dispararDesdeCoche(this.drivingVehicle, clic);
      return;
    }
    this.combat.atacar(this.player, this.player.running, clic);
  }

  // EL BRAZO SIGUE AL OBJETIVO. Con un arma de fuego y alguien fijado, el
  // personaje le encañona aunque este andando hacia otro lado. Con los puños
  // o el bate no: ahi el brazo solo sale al pegar.
  encanonar() {
    const obj = this.combat.objetivo;
    const arma = ARMAS[GameState.armaActual] || ARMAS.puno;

    if (!obj || obj.down || arma.cuerpo || this.drivingVehicle) {
      this.player.apuntarA(null);
      return;
    }
    this.player.apuntarA(
      Math.atan2(obj.y - this.player.y, obj.x - this.player.x),
      !!arma.dosManos
    );
  }

  // la armeria: E en la puerta y se abre el mostrador con la ciudad congelada
  entrarEnLaArmeria() {
    if (!this.shops || !this.shops.cerca) return false;
    if (GameState.wanted > 0) {
      EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no te abren', tone: 'danger' });
      return true;
    }
    Audio.engine(false, 0, false);
    this.captureState();
    this.scene.pause();
    this.scene.pause('UIScene');
    this.scene.launch('ShopScene');
    return true;
  }

  // hospital, taller de pintura y sitios de comida: E en la puerta (o dentro
  // del coche, en el taller) y LocalSystem resuelve que pasa. La comisaria
  // no tiene accion (accion: 'ninguna'), asi que no consume el E.
  usarLocalCerca() {
    if (this.entrando) return true;
    const local = this.locales && this.locales.cerca;
    if (!local || local.cfg.accion === 'ninguna') return false;

    // El gimnasio no es un efecto instantaneo como curar o comer: se entra,
    // como en un piso o el concesionario. La cuota se cobra en la puerta.
    if (local.cfg.accion === 'gimnasio') {
      if (GameState.wanted > 0) {
        EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no puedes entrar', tone: 'danger' });
        return true;
      }
      if (!GameState.canAfford(local.cfg.precio)) {
        EventBus.emit(EVT.NOTIFY, {
          text: `${local.cfg.nombre}: ${local.cfg.precio} €. No te llega`, tone: 'danger',
        });
        return true;
      }
      GameState.spendMoney(local.cfg.precio, 'gimnasio');
      this.interiorDoor = { x: local.x, y: local.y, edificio: local.edificio };
      this.abrirInterior({}, 'GimnasioScene');
      return true;
    }

    // EL CLUB: misma mecanica que el gimnasio (se paga en la puerta, se
    // entra de verdad). Con la policia detras tampoco se puede entrar: no
    // tendria sentido colarte en El Terciopelo con dos coches patrulla
    // parados en la puerta.
    if (local.cfg.accion === 'club') {
      if (GameState.wanted > 0) {
        EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no te dejan pasar', tone: 'danger' });
        return true;
      }
      if (!GameState.canAfford(local.cfg.precio)) {
        EventBus.emit(EVT.NOTIFY, {
          text: `${local.cfg.nombre}: ${local.cfg.precio} €. No te llega`, tone: 'danger',
        });
        return true;
      }
      GameState.spendMoney(local.cfg.precio, 'club');
      this.interiorDoor = { x: local.x, y: local.y, edificio: local.edificio };
      this.abrirInterior({}, 'ClubScene');
      return true;
    }

    // TIENDA 24H, COMIDA, BAR Y HOSPITAL (APUNTES H1): se entra, y lo que
    // se compra o se atraca pasa dentro, en el mostrador (LocalScene). Aqui
    // no se cobra nada: entrar es gratis.
    if (SE_ENTRA.includes(local.cfg.clave)) {
      if (GameState.wanted > 0) {
        EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no puedes entrar', tone: 'danger' });
        return true;
      }
      this.interiorDoor = { x: local.x, y: local.y, edificio: local.edificio };
      this.abrirInterior({ local }, 'LocalScene');
      return true;
    }

    // EL MECANICO Y EL TALLER DE PINTURA: se entra con el coche por la
    // persiana. Fundido a negro mientras se trabaja, como en los GTA, y el
    // coche quieto en la puerta.
    if (local.cfg.enCoche && this.drivingVehicle) {
      if (this.enTaller) return true;
      const v = this.drivingVehicle;
      const precio = local.cfg.precio;
      if (precio > 0 && !GameState.canAfford(precio)) {
        EventBus.emit(EVT.NOTIFY, { text: `${local.cfg.nombre}: ${precio} €. No te llega`, tone: 'danger' });
        return true;
      }
      this.enTaller = true;
      v.vx = 0;
      v.vy = 0;
      this.cameras.main.fadeOut(300, 0, 0, 0);
      this.time.delayedCall(700, () => {
        this.enTaller = false;
        v.vx = 0;
        v.vy = 0;
        const resultado = this.locales.usar(local, v);
        if (resultado) EventBus.emit(EVT.NOTIFY, { text: resultado.texto, tone: resultado.tono });
        this.cameras.main.fadeIn(360, 0, 0, 0);
      });
      return true;
    }

    const resultado = this.locales.usar(local, this.drivingVehicle);
    if (resultado) EventBus.emit(EVT.NOTIFY, { text: resultado.texto, tone: resultado.tono });
    return true;
  }

  // el negocio: si no es tuyo, E lo compra; si ya es tuyo, E cobra la caja
  // (salvo que este bajo ataque de banda, ver NegocioSystem)
  usarNegocioCerca() {
    if (!this.negocios || !this.negocios.cerca) return false;
    const n = this.negocios.cerca;

    // EL CASINO (APUNTES H2): su puerta es para ENTRAR. Comprarlo y cobrar
    // la caja se hace dentro, en el despacho (CasinoScene).
    if (n.clave === claveNegocio('casino')) {
      if (GameState.wanted > 0) {
        EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no te dejan pasar', tone: 'danger' });
        return true;
      }
      this.interiorDoor = { x: n.x, y: n.y, edificio: n.edificio };
      this.abrirInterior({ negocio: n }, 'CasinoScene');
      return true;
    }

    if (!GameState.esDueno(n.clave)) {
      const que = this.negocios.comprar(n);
      if (que === 'sin-dinero') {
        EventBus.emit(EVT.NOTIFY, {
          text: `${n.cfg.nombre}: ${n.cfg.precio} €. No te llega`, tone: 'danger',
        });
      } else if (que === 'comprado') {
        Audio.notes([392, 523.25, 659.25], 0.1);
        EventBus.emit(EVT.BIG_MESSAGE, { title: 'YA ES TUYO', subtitle: n.cfg.nombre });
        EventBus.emit(EVT.NOTIFY, { text: `${n.cfg.nombre} comprado`, tone: 'money' });
      }
      return true;
    }

    const resultado = this.negocios.cobrar(n);
    if (resultado) EventBus.emit(EVT.NOTIFY, { text: resultado.texto, tone: resultado.tono });
    return true;
  }

  // guerra por el territorio: E en el punto de una banda y empiezan las oleadas
  iniciarGuerraCerca() {
    if (!this.guerra || !this.guerra.cerca) return false;
    if (GameState.wanted > 0) {
      EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no es buen momento', tone: 'danger' });
      return true;
    }
    this.guerra.iniciar(this.guerra.cerca);
    return true;
  }

  // el concesionario: E en la puerta y se entra, como un piso. Lo que se
  // compra dentro (ConcesionarioScene) sale a esta misma puerta al salir.
  entrarEnConcesionarioCerca() {
    if (!this.concesionario || !this.concesionario.cerca) return false;

    if (GameState.wanted > 0) {
      EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no puedes entrar', tone: 'danger' });
      return true;
    }
    this.interiorDoor = { x: this.concesionario.puerta.x, y: this.concesionario.puerta.y, edificio: this.concesionario.puerta.edificio };
    this.abrirInterior({}, 'ConcesionarioScene');
    return true;
  }

  // la maquina de refrescos de la acera: E al lado y a beber
  usarMaquinaCerca() {
    if (!this.pickups.cercaDeMaquina) return false;
    const engorda = this.pickups.usarMaquina();
    if (engorda) this.player.actualizarCuerpo();
    return true;
  }

  // el mapa entero: se congela la ciudad y se abre encima, como la pausa
  abrirMapa() {
    this.captureState();
    this.scene.pause();
    this.scene.pause('UIScene');
    this.scene.launch('MapaScene');
  }

  // el "100%" al estilo San Andreas: P congela la ciudad y enseña cuanto
  // falta
  abrirProgreso() {
    this.captureState();
    this.scene.pause();
    this.scene.pause('UIScene');
    this.scene.launch('ProgresoScene');
  }

  // la libreta del mercado: L congela la ciudad y dice donde pagan mejor
  // los coches ahora mismo, en los desguaces (MercadoSystem)
  abrirLibreta() {
    this.captureState();
    this.scene.pause();
    this.scene.pause('UIScene');
    this.scene.launch('MercadoScene', { filas: this.mercado.resumen(this.player.x, this.player.y) });
  }

  // menu de pausa: la ciudad se congela y se abre por encima
  abrirPausa() {
    if (this.respawning) return;
    this.captureState();
    Audio.engine(false, 0, false);
    Audio.skid(0);
    Audio.siren(0);
    this.scene.pause();
    this.scene.pause('UIScene');
    this.scene.launch('PauseScene');
  }

  // entrar al escondite: se pausa la ciudad y se abre el interior
  enterHideout() {
    if (!this.hideoutDoor) return false;
    const d = Phaser.Math.Distance.Between(
      this.player.x, this.player.y, this.hideoutDoor.x, this.hideoutDoor.y
    );
    if (d > 60) return false;

    if (GameState.wanted > 0) {
      EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no puedes entrar', tone: 'danger' });
      return true;
    }

    // se recuerda por donde se entro, para salir a la misma puerta y no
    // aparecer siempre en el escondite aunque hubieras entrado a otro sitio.
    // `edificio` es para sacar coches del garaje sin que caigan en la pared.
    this.interiorDoor = { x: this.hideoutDoor.x, y: this.hideoutDoor.y, edificio: this.map.hideout };
    this.abrirInterior({ clave: 'escondite', nombre: 'TU ESCONDITE', plazas: 0 });
    return true;
  }

  // TU PISO COMPRADO: E en la puerta. Si todavia no es tuyo, E lo compra.
  // Si vas EN COCHE, E no compra ni entra: mete el coche en el garaje.
  entrarEnPisoCerca() {
    if (!this.pisos || !this.pisos.cerca) return false;
    const piso = this.pisos.cerca;

    if (this.drivingVehicle) return this.guardarCocheEnGaraje(piso);

    if (!GameState.esDueno(piso.clave)) {
      const que = this.pisos.comprar(piso);
      if (que === 'sin-dinero') {
        EventBus.emit(EVT.NOTIFY, {
          text: `${piso.nombre}: ${piso.precio} €. No te llega`, tone: 'danger',
        });
      } else if (que === 'comprado') {
        Audio.notes([392, 523.25, 659.25], 0.1);
        EventBus.emit(EVT.BIG_MESSAGE, { title: 'YA ES TUYO', subtitle: piso.nombre });
        EventBus.emit(EVT.NOTIFY, {
          text: `${piso.nombre} comprado. Garaje para ${piso.plazas}`, tone: 'money',
        });
      }
      return true;
    }

    if (GameState.wanted > 0) {
      EventBus.emit(EVT.NOTIFY, { text: 'Con la policía detrás no puedes entrar', tone: 'danger' });
      return true;
    }
    this.interiorDoor = { x: piso.x, y: piso.y, edificio: piso.edificio };
    this.abrirInterior({
      clave: piso.clave, nombre: piso.nombre, plazas: piso.plazas, lamina: piso.lamina,
      distribucion: piso.distribucion,
    });
    return true;
  }

  // meter el coche en el garaje: E en la puerta de TU piso yendo dentro de el
  guardarCocheEnGaraje(piso) {
    if (!GameState.esDueno(piso.clave)) return false;
    const v = this.drivingVehicle;

    if (GameState.plazasLibres(piso.clave) <= 0) {
      EventBus.emit(EVT.NOTIFY, { text: `${piso.nombre}: el garaje esta lleno`, tone: 'danger' });
      return true;
    }

    GameState.guardarCoche(piso.clave, { tipo: v.type, color: v.color, hp: Math.round(v.hp) });
    const spot = v.findExitSpot();
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    v.destroy();
    this.drivingVehicle = null;
    this.player.setPosition(spot.x, spot.y);
    this.player.setVisible(true);
    this.cameras.main.setFollowOffset(0, 0);

    Audio.notes([392, 523.25], 0.09);
    EventBus.emit(EVT.NOTIFY, { text: `Guardado en el garaje · ${piso.nombre}`, tone: 'money' });
    return true;
  }

  // import/export: E en coche junto a la grua del puerto, con un modelo que
  // piden ahora mismo. Se lo lleva la grua (el coche desaparece, como el
  // piso vendido) y paga segun lo entero que llegue.
  entregarEnGruaCerca() {
    if (!this.grua || !this.grua.cerca) return false;
    if (!GameState.puedeVenderCoche()) {
      EventBus.emit(EVT.NOTIFY, {
        text: `Espera ${Math.ceil(GameState.cooldownVentaCoche)} s antes de traer otro coche`,
        tone: 'dim',
      });
      return true;
    }
    const v = this.drivingVehicle;
    const resultado = this.grua.entregar(v);
    if (!resultado) return false;

    const spot = v.findExitSpot();
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    v.destroy();
    this.drivingVehicle = null;
    this.player.setPosition(spot.x, spot.y);
    this.player.setVisible(true);
    this.cameras.main.setFollowOffset(0, 0);

    Audio.notes([392, 523.25, 659.25, 783.99], 0.09);
    EventBus.emit(EVT.NOTIFY, {
      text: `${resultado.nombre} entregado · ${resultado.pago} €`, tone: 'money',
    });
    return true;
  }

  // el desguace del mercado (MercadoSystem): igual que la grua, pero
  // acepta cualquier modelo y paga segun la demanda de ese barrio ahora
  venderEnDesguaceCerca() {
    if (!this.mercado || !this.mercado.cerca) return false;
    if (!GameState.puedeVenderCoche()) {
      EventBus.emit(EVT.NOTIFY, {
        text: `Espera ${Math.ceil(GameState.cooldownVentaCoche)} s antes de vender otro coche`,
        tone: 'dim',
      });
      return true;
    }
    const v = this.drivingVehicle;
    const resultado = this.mercado.vender(v);
    if (!resultado) return false;

    const spot = v.findExitSpot();
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    v.destroy();
    this.drivingVehicle = null;
    this.player.setPosition(spot.x, spot.y);
    this.player.setVisible(true);
    this.cameras.main.setFollowOffset(0, 0);

    Audio.notes([392, 523.25, 659.25, 783.99], 0.09);
    return true;
  }

  // el punto de salida de una carrera (CarreraSystem): E en coche, y solo si
  // no hay ya otro trabajo o mision en marcha, para no liarla con el HUD
  empezarCarreraCerca() {
    if (!this.carreras || !this.carreras.cerca || this.carreras.activa) return false;
    if (this.missions.activa || this.jobs.active || this.taxista.carrera ||
        this.ambulanciaJob.carrera || this.justiciero.fugitivo) return false;
    this.carreras.empezar(this.carreras.cerca);
    return true;
  }

  // sacar un coche del garaje a la puerta del piso, al salir de HideoutScene
  // con `sacarCocheDe` (ver HideoutScene.sacarCoche). La puerta en si cae
  // pegada a la pared (zona solida): se desplaza hacia la calle, igual que
  // LocalSystem.aparcar con la ambulancia.
  sacarCocheDelGaraje(clave, puerta) {
    if (!puerta) return;
    const b = puerta.edificio;
    const lado = b ? Math.atan2(puerta.y - b.py, puerta.x - b.px) : 0;
    const x = puerta.x + Math.cos(lado) * 46;
    const y = puerta.y + Math.sin(lado) * 46;

    if (
      this.map.isSolidBox(x, y, 34, 34) ||
      this.vehicles.some((v) => Phaser.Math.Distance.Between(v.x, v.y, x, y) < 70)
    ) {
      EventBus.emit(EVT.NOTIFY, {
        text: 'La puerta esta ocupada, aparta algo y prueba otra vez', tone: 'danger',
      });
      return;
    }
    const coche = GameState.sacarCoche(clave, 0);
    if (!coche) return;
    if (!VEHICLES[coche.tipo]) {
      // una partida vieja puede traer un tipo que ya no existe: se avisa y
      // se pierde ese coche en vez de reventar al crearlo
      EventBus.emit(EVT.NOTIFY, { text: 'Ese coche ya no se puede sacar', tone: 'danger' });
      return;
    }
    const v = new Vehicle(this, this.map, coche.tipo, x, y, lado + Math.PI / 2, {
      hp: coche.hp, color: coche.color, deTuyo: true,
    });
    this.vehicles.push(v);
    EventBus.emit(EVT.NOTIFY, { text: `${v.stats.name} · sacado del garaje`, tone: 'money' });
  }

  // el coche recien comprado en ConcesionarioScene, esperando en la puerta
  // del concesionario (ya esta pagado: aqui solo se materializa, `deTuyo`
  // para que no haga falta puentearlo)
  entregarCocheComprado(compra, puerta) {
    if (!puerta) return;
    const b = puerta.edificio;
    const lado = b ? Math.atan2(puerta.y - b.py, puerta.x - b.px) : 0;
    // ya esta pagado: hay que entregarlo si o si. Primero en la puerta, luego
    // alrededor, y en ultimo caso en la calle libre mas cercana
    const libre = (px, py) => !this.map.isSolidBox(px, py, 34, 34) &&
      !this.vehicles.some((v) => Phaser.Math.Distance.Between(v.x, v.y, px, py) < 70);
    let sitio = null;
    for (const r of [46, 90, 140, 200]) {
      for (const giro of [0, 0.6, -0.6, 1.2, -1.2, Math.PI / 2, -Math.PI / 2]) {
        const px = puerta.x + Math.cos(lado + giro) * r;
        const py = puerta.y + Math.sin(lado + giro) * r;
        if (libre(px, py)) { sitio = { x: px, y: py }; break; }
      }
      if (sitio) break;
    }
    if (!sitio) {
      const d = (s) => Phaser.Math.Distance.Between(s.x, s.y, puerta.x, puerta.y);
      sitio = this.map.roadSpots.filter((s) => libre(s.x, s.y)).sort((a, b) => d(a) - d(b))[0] || puerta;
    }
    const { x, y } = sitio;
    const v = new Vehicle(this, this.map, compra.tipo, x, y, lado + Math.PI / 2, {
      color: compra.color, deTuyo: true,
    });
    this.vehicles.push(v);
    EventBus.emit(EVT.BIG_MESSAGE, { title: 'TUYO', subtitle: v.stats.name });
    EventBus.emit(EVT.NOTIFY, { text: `${v.stats.name} te espera en la puerta`, tone: 'money' });
  }

  // El paso a cualquier interior: congelar la ciudad, fundir a negro y
  // levantar la escena de dentro. Antes esto vivia dentro de enterHideout;
  // se saco aqui al haber mas de un sitio donde entrar.
  abrirInterior(datos, sceneKey = 'HideoutScene') {
    Audio.engine(false, 0, false);
    Audio.skid(0);
    this.captureState();
    this.entrando = true;
    this.cameras.main.fadeOut(360, 0, 0, 0);
    this.time.delayedCall(380, () => {
      this.scene.pause();
      this.scene.setVisible(false);
      this.scene.pause('UIScene');
      this.scene.setVisible(false, 'UIScene');
      this.entrando = false;
      this.scene.launch(sceneKey, datos);
      this.cameras.main.fadeIn(1, 0, 0, 0);
    });
  }

  updateCamera(dt) {
    const cam = this.cameras.main;

    // Seguro: si por lo que sea la camara se queda suelta (volver del
    // escondite, reaparecer, una pausa rara), se vuelve a enganchar sola.
    if (cam._follow !== this.player.sprite) {
      cam.startFollow(this.player.sprite, true, CAMERA.followLerp, CAMERA.followLerp);
    }
    const driving = !!this.drivingVehicle;
    // en el movil todo se ve a la mitad de tamaño: la camara se acerca algo mas
    const targetZoom = (driving ? CAMERA.zoomDrive : CAMERA.zoomFoot) * (TACTIL ? CAMERA.acercarMovil : 1);
    // muriendo, el acercamiento lo lleva el tween de respawn()
    if (!this.respawning) cam.setZoom(Phaser.Math.Linear(cam.zoom, targetZoom, CAMERA.zoomLerp * 60 * dt));

    // mirar un poco hacia donde vas: da tiempo de reaccion al conducir rapido
    let aheadX = 0;
    let aheadY = 0;
    if (driving) {
      aheadX = Phaser.Math.Clamp(this.drivingVehicle.vx * 0.22, -190, 190);
      aheadY = Phaser.Math.Clamp(this.drivingVehicle.vy * 0.22, -190, 190);
    }
    this.camAhead.x = Phaser.Math.Linear(this.camAhead.x, aheadX, 2.2 * dt);
    this.camAhead.y = Phaser.Math.Linear(this.camAhead.y, aheadY, 2.2 * dt);
    cam.setFollowOffset(-this.camAhead.x, -this.camAhead.y);
  }

  // cual de los cuatro trabajos manda en el HUD: el que este en marcha, o si
  // ninguno lo esta, el que conduzcas ahora mismo (taxi, ambulancia,
  // patrulla), o si no, el reparto de siempre
  trabajoActual() {
    const robo = this.robos && this.robos.objetivo(this.player);
    if (robo) return robo;
    if (this.encuentros.activo) {
      return {
        objective: this.encuentros.objectiveText(), remaining: this.encuentros.remainingTime(),
        target: this.encuentros.target,
      };
    }
    if (this.sucesos.activo) {
      return { objective: this.sucesos.objectiveText(), remaining: this.sucesos.remainingTime(), target: this.sucesos.target };
    }
    if (this.jobs.active) {
      return { objective: this.jobs.objectiveText(), remaining: this.jobs.remainingTime(), target: this.jobs.target };
    }
    if (this.taxista.carrera) {
      return { objective: this.taxista.objectiveText(), remaining: this.taxista.remainingTime(), target: this.taxista.target };
    }
    if (this.ambulanciaJob.carrera) {
      return {
        objective: this.ambulanciaJob.objectiveText(), remaining: this.ambulanciaJob.remainingTime(),
        target: this.ambulanciaJob.target,
      };
    }
    if (this.justiciero.fugitivo) {
      return {
        objective: this.justiciero.objectiveText(), remaining: null,
        target: { x: this.justiciero.fugitivo.vehicle.x, y: this.justiciero.fugitivo.vehicle.y },
      };
    }
    if (this.taxista.disponible(this.drivingVehicle)) return { objective: this.taxista.objectiveText(), remaining: null, target: null };
    if (this.ambulanciaJob.disponible(this.drivingVehicle)) {
      return { objective: this.ambulanciaJob.objectiveText(), remaining: null, target: null };
    }
    if (this.justiciero.disponible(this.drivingVehicle)) {
      return { objective: this.justiciero.objectiveText(), remaining: null, target: null };
    }
    // QUIEN EMPIEZA: sin ninguna mision hecha, la flecha le lleva al primer
    // contacto en vez de soltarle en la ciudad con un "busca un encargo"
    if (!this.jobs.job && !Object.keys(GameState.flags.misiones || {}).length) {
      const lejos = (d) => Phaser.Math.Distance.Between(d.x, d.y, this.player.x, this.player.y);
      const d = [...this.missions.dadores].sort((a, b) => lejos(a) - lejos(b))[0];
      if (d) return { objective: 'Sigue la flecha: tu primer encargo', remaining: null, target: d };
    }
    return { objective: this.jobs.objectiveText(), remaining: this.jobs.remainingTime(), target: this.jobs.target };
  }

  // lo basico, una sola vez por partida
  guiaInicial() {
    if (GameState.flags.guiaVista || Object.keys(GameState.flags.misiones || {}).length) return;
    const pasos = TACTIL
      ? ['Pulgar izquierdo para andar', 'ACCIÓN para subir a un coche y hablar', 'Entra en el haz de luz para aceptar trabajos']
      : ['WASD para andar, SHIFT para correr', 'E para subir a un coche y hablar', 'M abre el mapa, ESC la pausa'];
    pasos.forEach((text, i) => this.time.delayedCall(1500 + i * 3200, () => {
      GameState.flags.guiaVista = true;
      EventBus.emit(EVT.NOTIFY, { text, tone: 'objective' });
    }));
  }

  // el aviso de reserva y el de deposito vacio, una vez por tramo
  avisarGasolina(v) {
    if (v.gasolina <= 0 && v.avisoGas !== 2) {
      v.avisoGas = 2;
      EventBus.emit(EVT.NOTIFY, { text: 'Sin gasolina. Busca una gasolinera (G en el mapa)', tone: 'danger' });
    } else if (v.gasolina <= 0.15 && v.gasolina > 0 && !v.avisoGas) {
      v.avisoGas = 1;
      EventBus.emit(EVT.NOTIFY, { text: 'Reserva: te queda poca gasolina', tone: 'danger' });
    } else if (v.gasolina > 0.2) {
      v.avisoGas = 0;
    }
  }

  // los que van a por ti, para el minimapa (puntos rojos, como en los GTA):
  // la gente hostil cercana y los coches de una escena de mision
  enemigosEnMapa() {
    const p = this.player;
    const lista = [];
    for (const q of this.npcs.people) {
      if (q.down || !q.hostile) continue;
      if (Math.abs(q.x - p.x) > 1400 || Math.abs(q.y - p.y) > 1400) continue;
      lista.push({ x: q.x, y: q.y });
    }
    const e = this.missions && this.missions.escena && this.missions.escena.e;
    if (e) for (const c of e.persecutores) if (c.v.hp > 0) lista.push({ x: c.v.x, y: c.v.y, coche: true });
    return lista;
  }

  emitHud() {
    const trabajo = this.trabajoActual();
    EventBus.emit(EVT.HUD_TICK, {
      money: GameState.money,
      objective: trabajo.objective,
      remaining: trabajo.remaining,
      driving: !!this.drivingVehicle,
      speed: this.drivingVehicle ? this.drivingVehicle.speedKmh : 0,
      vehicleName: this.drivingVehicle ? this.drivingVehicle.stats.name : '',
      hp: this.drivingVehicle ? this.drivingVehicle.hp / this.drivingVehicle.stats.maxHp : 1,
      gasolina: this.drivingVehicle ? this.drivingVehicle.gasolina : 1,
      target: trabajo.target,
      // el angulo es para la flecha del mapa: si vas en coche, manda el coche
      player: {
        x: this.player.x, y: this.player.y,
        angle: this.drivingVehicle ? this.drivingVehicle.angle : this.player.angle,
      },
      deliveries: GameState.stats.deliveries,
      wanted: GameState.wanted,
      perdiendoBusca: GameState.perdiendoBusca > 0,
      health: GameState.health,
      healthMax: GameState.vidaMaxima,
      blindaje: GameState.blindaje,
      tiendaCerca: !!(this.shops && this.shops.cerca),
      armasConfCerca: !!(this.armasConf && this.armasConf.cerca),
      localCerca: this.locales && this.locales.cerca ? this.locales.cerca.cfg : null,
      roboTexto: this.robos && this.robos.activo ? this.robos.textoAccion() : '',
      concesionarioCerca: !!(this.concesionario && this.concesionario.cerca),
      guerraCerca: this.guerra && this.guerra.cerca ? FACTIONS[this.guerra.cerca.faction].name : null,
      guerraActiva: this.guerra && this.guerra.activo
        ? { faccion: FACTIONS[this.guerra.activo.faction].short, oleada: this.guerra.activo.oleada }
        : null,
      gruaCerca: this.grua && this.grua.cerca
        ? {
          nombre: VEHICLES[this.drivingVehicle.type].name,
          pago: this.grua.estimarPago(this.drivingVehicle),
          cooldown: GameState.puedeVenderCoche() ? 0 : Math.ceil(GameState.cooldownVentaCoche),
        }
        : null,
      desguaceCerca: this.mercado && this.mercado.cerca
        ? {
          pago: this.mercado.estimar(this.mercado.cerca, this.drivingVehicle),
          cooldown: GameState.puedeVenderCoche() ? 0 : Math.ceil(GameState.cooldownVentaCoche),
        }
        : null,
      carreraCerca: !!(
        this.carreras && this.carreras.cerca && !this.carreras.activa &&
        !this.missions.activa && !this.jobs.active && !this.taxista.carrera &&
        !this.ambulanciaJob.carrera && !this.justiciero.fugitivo
      ),
      negocioCerca: this.negocios && this.negocios.cerca
        ? {
          nombre: this.negocios.cerca.cfg.nombre,
          esCasino: this.negocios.cerca.clave === claveNegocio('casino'),
          precio: this.negocios.cerca.cfg.precio,
          esTuyo: GameState.esDueno(this.negocios.cerca.clave),
          enAtaque: !!this.negocios.cerca.ataque,
          caja: Math.round(GameState.caja(this.negocios.cerca.clave)),
        }
        : null,
      aliento: this.drivingVehicle ? 1 : this.player.alientoRatio,
      maquinaCerca: !!this.pickups.cercaDeMaquina && !this.drivingVehicle,
      arma: this.drivingVehicle ? null : {
        clave: GameState.armaActual,
        nombre: ARMAS[GameState.armaActual].nombre,
        balas: GameState.municion(),
      },
      chasing: this.police.chasing,
      territory: this.factions.currentInfo(),
      mission: this.missions.estado() || this.carreras.estado(),
      siguiente: this.carreras.siguientePunto(),
      police: this.police.units.map((u) => ({ x: u.vehicle.x, y: u.vehicle.y })),
      zonaBusca: this.police.zona,
      teVen: this.police.teVen,
      evadiendo: this.police.evadiendo,
      enemigos: this.enemigosEnMapa(),
      contactos: this.missions.puntos().concat(this.encuentros.puntos(), this.sucesos.puntos()),
      diaNoche: this.diaNoche.velo(),
      lluvia: this.tiempo.intensidad,
    });
  }
}

// EL PINTADO DE LA CIUDAD VIVE EN OTRO FICHERO (world/PintarCiudad.js): eran
// 575 lineas que solo dibujan y no tienen nada que ver con el bucle del juego.
// Se pegan aqui al prototipo, asi que dentro de esos metodos `this` es esta
// misma escena y se llaman igual que siempre: this.drawGround(), etc.
//
// OJO al tocar: si se añade un metodo alli con el mismo nombre que uno de
// aqui, este Object.assign lo PISA. Por eso va al final del fichero, para que
// se vea, y por eso alli dentro no hay nada que no sea pintar.
Object.assign(CityScene.prototype, PintarCiudad);
