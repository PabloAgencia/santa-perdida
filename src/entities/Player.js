import { PLAYER, ENTRENAR } from '../config/balance.js';
import { FASES, makeWalkFrames } from '../world/personArt.js';
import { ROPA, LIENZO, CUERPO, anchoDelCuerpo, tramoDelCuerpo } from '../config/aspecto.js';
import { GameState } from '../core/GameState.js';
import { colorDelCuerpo, costadosDelCuerpo, makeExtremidad, aclarar } from '../world/extremidades.js';
import { Ragdoll, piezaRagdoll } from './Ragdoll.js';

// CUANTO SE MUEVE EL BRAZO, EN PIXELES ADELANTE Y ATRAS.
//
// Ojo con esto, que se hizo mal la primera vez: el brazo NO gira sobre el
// hombro, se DESLIZA a lo largo del cuerpo. Visto desde arriba, un brazo al
// andar va adelante y atras; si lo giras, se separa del cuerpo y parece que
// el personaje esta haciendo aspavientos. Girando 35 grados quedaba la mano
// flotando a un lado, suelta del brazo.
//
// Lo que si lleva es un GIRO PEQUEÑO, de adorno, para que no parezca una
// pieza deslizandose por un raíl.
// Estos dos son A GUSTO: si el brazo se despega del cuerpo y parece una
// pieza suelta flotando al lado, bajalos; si no se nota que anda, subelos.
const ANDANDO = 2.4;        // px de recorrido del brazo
const CORRIENDO = 3.8;      // correr es zancada mas larga, no mas rapida
const GIRO_ADORNO = 0.14;   // radianes
const PIERNA = 0.85;        // la pierna recorre algo menos que el brazo

// Apuntar y pegar
const SACA_BRAZO = 3.2;     // px que adelanta el brazo al apuntar
// LOS TRES GOLPES DE LA SERIE (ver CombatSystem.golpear): derecha, izquierda y
// el remate. `brazo` 1 = derecho, -1 = izquierdo. `saca` son los px que sale
// el puño y `cuerpo` los que se echa el tronco detras de el.
const GOLPES = [
  { dura: 0.16, saca: 5.5, cuerpo: 0.4, brazo: 1 },
  { dura: 0.16, saca: 5.5, cuerpo: 0.4, brazo: -1 },
  { dura: 0.26, saca: 8.5, cuerpo: 2.4, brazo: 1 },
];

export class Player {
  constructor(scene, map, x, y) {
    this.scene = scene;
    this.map = map;
    this.x = x;
    this.y = y;
    this.angle = 0;
    this.radius = PLAYER.radius;
    this.running = false;
    this.tramoCuerpo = null;

    // aliento: los segundos de carrera que te quedan ahora mismo
    this.aliento = this.alientoMaximo;

    this.shadow = scene.add.image(x, y + 5, 'shadow').setScale(0.42).setAlpha(0.5);
    this.paso = 0;
    this.fase = 0;
    this.vaiven = 0;
    this.apuntando = null;    // {angulo, dosManos} cuando tienes a alguien fijado
    this.golpeando = 0;       // segundos que le quedan al brazo estirado
    this.ragdoll = null;

    // EL CUERPO ES UN CONTENEDOR, no una sola imagen. Dentro, y en este
    // orden (lo de antes queda detras):
    //   piernas -> brazos -> tronco
    // El tronco tapa la parte de dentro de brazos y piernas, y por fuera
    // asoma lo que se mueve. Es el mismo orden en que lo dibujaba a mano
    // `personArt.js`, solo que ahora las piezas giran de verdad.
    //
    // OJO: la camara sigue a `this.sprite`. Un contenedor tiene x e y como
    // cualquier objeto, asi que `startFollow` le vale igual.
    this.piernaIzq = scene.add.image(0, 0, 'px');
    this.piernaDer = scene.add.image(0, 0, 'px');
    this.brazoIzq = scene.add.image(0, 0, 'px');
    this.brazoDer = scene.add.image(0, 0, 'px');
    this.tronco = scene.add.image(0, 0, 'player-0').setOrigin(0.5);
    // Punto 23 del plan: el color de la ropa puesta se ve encima del pecho,
    // tambien con el cuerpo de foto (que por su cuenta ignora los colores
    // de ROPA por completo). `actualizarCuerpo()` lo tiñe cada vez que
    // cambia la ropa.
    this.detalle = scene.add.image(-1, 0, 'detalle-ropa').setOrigin(0.5).setAlpha(0.85);
    // Punto 25 del plan: el chaleco se ve en el sprite, no solo en la barra
    // del HUD. Encima de todo (se pinta el ultimo, tapa el pecho y el
    // detalle de la ropa) y oculto por defecto: `update()` lo enseña solo
    // si GameState.blindaje > 0.
    this.chaleco = scene.add.image(0, -1, 'chaleco').setOrigin(0.5).setVisible(false);

    this.sprite = scene.add.container(x, y, [
      this.piernaIzq, this.piernaDer, this.brazoIzq, this.brazoDer,
      this.tronco, this.detalle, this.chaleco,
    ]);

    this.actualizarCuerpo(true);
  }

  // ---------- como se ve ----------

  get alientoMaximo() {
    return PLAYER.alientoBase + (GameState.atributo('aguante') / 100) * PLAYER.alientoPorAguante;
  }

  // Redibuja el personaje con el cuerpo que tiene ahora. Solo hace trabajo de
  // verdad al cambiar de tramo o de ropa: son cuatro texturas nuevas.
  // Si hay imagenes preparadas, se usa la del cuerpo que toca: normal, gordo
  // o fuerte. Es lo unico que hace falta mirar, porque comer engorda y pelear
  // pone fuerte, y el personaje tiene que verse asi.
  cuerpoDeImagen(grasa, musculo) {
    // Las fotos van con clave propia ('player-foto'), porque 'player' es la
    // que dibuja el juego y siempre existe: sin distinguirlas, el cuerpo se
    // quedaba congelado y ya no engordabas ni te ponias fuerte.
    const hay = (c) => this.scene.textures.exists(`${c}-0`);
    if (grasa >= 60 && hay('player-gordo')) return 'player-gordo';
    if (musculo >= 60 && hay('player-fuerte')) return 'player-fuerte';
    return hay('player-foto') ? 'player-foto' : null;
  }

  actualizarCuerpo(forzar = false) {
    const grasa = GameState.atributo('grasa');
    const musculo = GameState.atributo('musculo');
    const tramo = `${tramoDelCuerpo(grasa, musculo)}-${GameState.ropa}`;
    if (!forzar && tramo === this.tramoCuerpo) return;
    this.tramoCuerpo = tramo;

    const ropa = ROPA[GameState.ropa] || ROPA.calle;
    this.detalle.setTint(ropa.detalle);
    const conFoto = this.cuerpoDeImagen(grasa, musculo);

    if (conFoto) {
      this.texturaBase = conFoto;
      if (this.tronco) this.tronco.setTexture(`${conFoto}-${this.fase}`);
    } else {
      this.texturaBase = 'player';
      for (let f = 0; f < FASES; f++) {
        const clave = `player-${f}`;
        if (this.scene.textures.exists(clave)) this.scene.textures.remove(clave);
      }
      // SOLO EL TRONCO: los brazos y las piernas ya no van cocidos en la
      // textura, son piezas aparte que se mueven. Dibujarlos aqui tambien
      // dejaria al personaje con cuatro brazos.
      makeWalkFrames(this.scene, 'player', {
        chaqueta: ropa.chaqueta,
        piel: ropa.piel,
        pelo: ropa.pelo,
        detalle: ropa.detalle,
        ancho: anchoDelCuerpo(grasa, musculo),
        largo: CUERPO.largo,
        soloTronco: true,
      }, LIENZO);
      if (this.tronco) this.tronco.setTexture(`player-${this.fase}`);
    }

    this.rehacerExtremidades(ropa, grasa, musculo);
  }

  // Rehace brazos y piernas para el cuerpo que toca. Solo se llama al cambiar
  // de tramo o de ropa, no en cada fotograma: son cuatro texturas.
  rehacerExtremidades(ropa, grasa, musculo) {
    const ancho = anchoDelCuerpo(grasa, musculo);

    // El color se saca del propio sprite del tronco, asi los brazos pegan
    // igual con el dibujo por codigo que con cualquiera de las fotos.
    const base = colorDelCuerpo(
      this.scene, `${this.texturaBase}-0`, ropa.chaqueta
    );

    // El brazo va mas CLARO que el tronco, no mas oscuro. Del mismo tono se
    // confundia con el cuerpo, y mas oscuro se comia con el contorno.
    const largoBrazo = 8.5 + musculo * 0.012;
    const anchoBrazo = 4.2 + musculo * 0.014;
    makeExtremidad(this.scene, 'jug-brazo', {
      color: aclarar(base, 1.28), largo: largoBrazo, ancho: anchoBrazo, piel: ropa.piel,
    });
    makeExtremidad(this.scene, 'jug-pierna', {
      color: aclarar(base, 0.72), largo: 8, ancho: 4.6, piel: null,
    });

    // Origen cerca del extremo de dentro, que es el hombro y la cadera: el
    // giro de adorno tiene que salir de ahi, no del centro de la pieza.
    for (const b of [this.brazoIzq, this.brazoDer]) {
      b.setTexture('jug-brazo').setOrigin(0.2, 0.5);
    }
    for (const p of [this.piernaIzq, this.piernaDer]) {
      p.setTexture('jug-pierna').setOrigin(0.25, 0.5);
    }

    // LOS HOMBROS, FUERA DE LA SILUETA. Los brazos van detras del tronco: si
    // el hombro cae dentro del cuerpo, el brazo no se ve NADA. Asi paso la
    // primera vez, poniendolos a `ancho * 0.44` cuando la silueta de la foto
    // llega a 11 px: quedaron enterrados.
    // Por eso se MIDE el cuerpo en vez de calcularlo: las fotos de IA no son
    // simetricas (la del jugador llega a -11 arriba y a +8 abajo) y ademas
    // cambian al engordar.
    const costados = costadosDelCuerpo(this.scene, `${this.texturaBase}-0`, ancho * 0.6);
    this.hombroX = -2.2;
    // Justo por FUERA del borde del cuerpo: asi asoman unos 3 px de los 5 que
    // mide el brazo y el resto queda tapado por el tronco, que es lo que lo
    // hace parecer pegado al hombro y no una pieza flotando.
    this.hombroYArriba = costados.arriba + 0.8;
    this.hombroYAbajo = costados.abajo + 0.8;

    // Las piernas SOLO con el cuerpo dibujado por codigo. Las fotos de IA ya
    // traen los pies pintados por detras: añadirle piernas le dejaria cuatro.
    this.conPiernas = this.texturaBase === 'player';
    this.piernaIzq.setVisible(this.conPiernas);
    this.piernaDer.setVisible(this.conPiernas);
    this.caderaX = -CUERPO.largo * 0.34;
    this.caderaY = ancho * 0.24;
    this.colocarExtremidades(0);
  }

  // ---------- poses de los brazos ----------

  // LO QUE MANDA SOBRE EL BRACEO. Por orden: si acabas de pegar, el golpe;
  // si tienes a alguien fijado con un arma de fuego, la de apuntar; si no,
  // el braceo de andar. Las PIERNAS siguen andando en los tres casos, que
  // apuntar no te deja los pies clavados.
  apuntarA(anguloMundo, dosManos = false) {
    this.apuntando = anguloMundo === null || anguloMundo === undefined
      ? null
      : { angulo: anguloMundo, dosManos };
  }

  // un golpe: el brazo sale del todo y vuelve. Lo llama el combate, que es
  // quien lleva la serie: 0 derecha, 1 izquierda, 2 el remate.
  golpe(tipo = 0) {
    this.golpeTipo = GOLPES[tipo] || GOLPES[0];
    this.golpeando = this.golpeTipo.dura;
  }

  // el tronco (y lo que lleva encima) echado hacia delante, en px
  echarCuerpo(px) {
    if (px === (this.cuerpoEchado || 0)) return;
    this.cuerpoEchado = px;
    this.tronco.x = px;
    this.detalle.x = px - 1;
    this.chaleco.x = px;
  }

  // Coloca las cuatro piezas para un punto del ciclo de paso (-1 a 1).
  // El brazo se desliza por el eje del cuerpo; el giro es solo un adorno.
  colocarExtremidades(swing) {
    const paso = this.running ? CORRIENDO : ANDANDO;
    const d = swing * paso;

    // las piernas van al reves que los brazos, y andan pase lo que pase
    this.piernaIzq.setPosition(this.caderaX - d * PIERNA, -this.caderaY)
      .setRotation(-swing * GIRO_ADORNO * 0.6);
    this.piernaDer.setPosition(this.caderaX + d * PIERNA, this.caderaY)
      .setRotation(swing * GIRO_ADORNO * 0.6);

    if (this.golpeando > 0) return this.poseGolpe();
    this.echarCuerpo(0);
    if (this.apuntando) return this.poseApuntar();

    this.brazoIzq.setPosition(this.hombroX + d, -this.hombroYArriba)
      .setRotation(swing * GIRO_ADORNO);
    this.brazoDer.setPosition(this.hombroX - d, this.hombroYAbajo)
      .setRotation(-swing * GIRO_ADORNO);
    return undefined;
  }

  // El brazo apunta AL OBJETIVO, no hacia delante. Como el contenedor ya va
  // girado con el cuerpo, al brazo se le da el angulo RELATIVO: la
  // diferencia entre donde esta el objetivo y hacia donde mira el cuerpo.
  // Asi el tio puede ir andando en una direccion y encañonando en otra.
  poseApuntar() {
    const rel = Phaser.Math.Angle.Wrap(this.apuntando.angulo - this.angle);
    const x = this.hombroX + SACA_BRAZO;

    // OJO: los hombros NO se meten hacia el centro al apuntar. Los brazos van
    // detras del tronco, asi que cualquier cosa que los acerque al eje los
    // esconde debajo del cuerpo. Se quedan en su costado y lo que cambia es
    // que se adelantan y giran.
    if (this.apuntando.dosManos) {
      // LAS DOS MANOS AL ARMA, ESCALONADAS. Con los dos brazos en el mismo
      // sitio y el mismo giro se superponian exactos y las manos se apilaban:
      // salia un rombo brillante, no unos brazos. Asi va una mano por delante
      // de la otra, como se agarra un arma larga.
      const adelanto = 2.2;
      this.brazoDer.setPosition(x, this.hombroYAbajo).setRotation(rel);
      this.brazoIzq.setPosition(
        x + Math.cos(rel) * adelanto,
        -this.hombroYArriba + Math.sin(rel) * adelanto
      ).setRotation(rel);
    } else {
      // una mano: el brazo de tirar fuera, el otro recogido al costado
      this.brazoDer.setPosition(x, this.hombroYAbajo).setRotation(rel);
      this.brazoIzq.setPosition(this.hombroX - 1.5, -this.hombroYArriba)
        .setRotation(rel * 0.2);
    }
  }

  // El puñetazo: un brazo sale del todo y el otro se echa atras, que es lo
  // que hace el cuerpo de verdad al pegar.
  poseGolpe() {
    const g = this.golpeTipo || GOLPES[0];
    const t = Math.min(1, this.golpeando / g.dura);      // 1 al empezar, 0 al acabar
    // sale de golpe y vuelve mas despacio: pegar es seco, recoger no
    const k = Math.sin(t * Math.PI);
    const fuera = k * g.saca;
    this.echarCuerpo(k * g.cuerpo);
    const der = g.brazo > 0;
    const pega = der ? this.brazoDer : this.brazoIzq;
    const recoge = der ? this.brazoIzq : this.brazoDer;
    const yPega = der ? this.hombroYAbajo : -this.hombroYArriba;
    const yRecoge = der ? -this.hombroYArriba : this.hombroYAbajo;
    // el puño se cierra un poco hacia el centro, que es donde esta el otro
    pega.setPosition(this.hombroX + fuera, yPega).setRotation(-g.brazo * 0.2 * k);
    recoge.setPosition(this.hombroX - fuera * 0.5, yRecoge).setRotation(g.brazo * 0.1);
  }

  // El armario (HideoutScene) llama a GameState.ponerRopa directamente: esa
  // escena no tiene una referencia al Player de verdad (vive en CityScene,
  // otra escena distinta), y GameState es la fuente unica de verdad de todo
  // lo que hay que recordar entre escenas. Aqui solo hace falta enterarse de
  // que ha cambiado para redibujar el cuerpo.
  setVisible(v) {
    this.sprite.setVisible(v);
    this.shadow.setVisible(v);
  }

  setPosition(x, y) {
    this.x = x;
    this.y = y;
    this.syncSprite();
  }

  // ---------- moverse ----------

  update(dt, input) {
    let dx = 0;
    let dy = 0;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
    if (input.up) dy -= 1;
    if (input.down) dy += 1;
    // la palanca del movil va en cualquier direccion, no solo en ocho
    if (input.eje) { dx = input.eje.x; dy = input.eje.y; }

    const moviendose = dx !== 0 || dy !== 0;
    const quiereCorrer = input.run && moviendose;

    // Correr gasta aliento; andar o pararse lo recupera. Al quedarte sin
    // fuelle hay que recuperar un tercio antes de poder volver a correr: si
    // no, en cuanto entra una gota de aliento se corre otra vez y se avanza
    // a tirones ridiculos.
    if (this.aliento <= 0) this.sinFuelle = true;
    if (this.sinFuelle && this.aliento > this.alientoMaximo * 0.33) this.sinFuelle = false;

    if (quiereCorrer && !this.sinFuelle) {
      this.running = true;
      // el premio de los robos (RoboSystem): con aguante infinito no se gasta
      if (!GameState.flags.aguanteInfinito) this.aliento = Math.max(0, this.aliento - dt);
      GameState.subirAtributo('aguante', ENTRENAR.aguantePorSegundoCorriendo * dt);
      if (GameState.subirAtributo('grasa', ENTRENAR.grasaPorSegundoCorriendo * dt)) {
        this.actualizarCuerpo();
      }
    } else {
      this.running = false;
      const recupera = moviendose
        ? PLAYER.alientoRecuperaAndando
        : PLAYER.alientoRecuperaQuieto;
      this.aliento = Math.min(this.alientoMaximo, this.aliento + recupera * dt);
    }

    const speed = (this.running ? PLAYER.runSpeed : PLAYER.walkSpeed) * this.lastreDelCuerpo;

    if (moviendose) {
      const len = Math.hypot(dx, dy);
      dx = (dx / len) * speed * dt;
      dy = (dy / len) * speed * dt;

      this.moveAxis(dx, 0);
      this.moveAxis(0, dy);

      const target = Math.atan2(dy, dx);
      this.angle = Phaser.Math.Angle.RotateTo(this.angle, target, 14 * dt);

      // el ciclo de paso corre con la velocidad: si andas despacio, anda despacio
      this.paso += (speed / 46) * dt;
      const fase = Math.floor(this.paso) % FASES;
      if (fase !== this.fase) {
        this.fase = fase;
        this.tronco.setTexture(`${this.texturaBase || 'player'}-${fase}`);
      }
    } else if (this.fase !== 0) {
      this.fase = 0;
      // OJO: la textura de parado tiene que ser la MISMA familia que la de
      // andar. Aqui estaba puesto 'player-0' a pelo, que es el monigote que
      // dibuja el codigo, asi que con las imagenes de IA puestas el
      // personaje cambiaba de aspecto cada vez que te parabas y volvia al
      // sprite bueno al andar. Parecia que parpadeaba.
      this.tronco.setTexture(`${this.texturaBase || 'player'}-0`);
    }

    // LOS BRAZOS SE MUEVEN SIEMPRE, no en cuatro saltos. El vaiven sale del
    // mismo contador del paso que las texturas, pero aqui se usa entero y no
    // redondeado, asi que el brazo va donde toca en cada fotograma.
    //
    // Y al pararse NO se corta en seco: el vaiven se apaga en medio segundo.
    // Cortarlo de golpe dejaba el brazo tieso a media zancada.
    if (moviendose) {
      this.vaiven = Math.min(1, (this.vaiven ?? 0) + dt * 5);
    } else {
      this.vaiven = Math.max(0, (this.vaiven ?? 0) - dt * 2.2);
      if (this.vaiven > 0) this.paso += dt * 1.4;   // sigue el ciclo mientras se apaga
    }
    if (this.golpeando > 0) this.golpeando = Math.max(0, this.golpeando - dt);
    this.colocarExtremidades(Math.sin(this.paso * Math.PI * 2) * this.vaiven);
    this.chaleco.setVisible(GameState.blindaje > 0);

    this.syncSprite();
  }

  // el peso te frena: la grasa mucho, el musculo un poco
  get lastreDelCuerpo() {
    const grasa = GameState.atributo('grasa') / 100;
    const musculo = GameState.atributo('musculo') / 100;
    return 1 - grasa * PLAYER.penalizacionPorGrasa - musculo * PLAYER.penalizacionPorMusculo;
  }

  // 0 a 1, para pintar la barra
  get alientoRatio() {
    return Phaser.Math.Clamp(this.aliento / this.alientoMaximo, 0, 1);
  }

  moveAxis(dx, dy) {
    if (dx === 0 && dy === 0) return;
    const nx = this.x + dx;
    const ny = this.y + dy;

    // Red de seguridad: si por lo que sea acabas DENTRO de un muro, se te deja
    // salir. Sin esto, al prohibir todo movimiento hacia zona solida te
    // quedabas bloqueado para siempre.
    if (this.map.isSolidBox(this.x, this.y, this.radius, this.radius)) {
      this.x = nx;
      this.y = ny;
      return;
    }

    if (!this.map.isSolidBox(nx, ny, this.radius, this.radius)) {
      this.x = nx;
      this.y = ny;
    }
  }

  syncSprite() {
    this.sprite.setPosition(this.x, this.y);
    this.sprite.setRotation(this.angle);
    this.sprite.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 5);
    this.shadow.setDepth(this.y - 1);
  }

  // ---------- morir: el ragdoll ----------
  //
  // Sacar las cinco piezas del contenedor para que vuelen sueltas por el
  // mundo seria lo mas fiel, pero tocar la lista de hijos de un Container de
  // Phaser en caliente es fragil. En su lugar, el CONTENEDOR ENTERO hace de
  // pieza de ragdoll (cae, rebota, gira como un solo cuerpo) y, DENTRO de
  // el, brazos y piernas se desparraman con un pequeño offset local propio.
  // El efecto de "las piezas se separan" se ve igual sin tocar el arbol de
  // objetos de Phaser.

  iniciarRagdoll(anguloImpacto = this.angle + Math.PI, fuerza = 140) {
    if (this.ragdoll) return;
    this.golpeando = 0;
    this.echarCuerpo(0);
    this.apuntando = null;

    this.ragdollCuerpo = piezaRagdoll(this.sprite, this.x, this.y, anguloImpacto, fuerza, this.angle);
    this.ragdoll = new Ragdoll([this.ragdollCuerpo]);

    this.extremidadesSueltas = [this.brazoIzq, this.brazoDer, this.piernaIzq, this.piernaDer]
      .map((img) => ({
        img,
        x0: img.x,
        y0: img.y,
        dx: (Math.random() - 0.5) * 14,
        dy: (Math.random() - 0.5) * 14,
        rot0: img.rotation,
        rotVel: (Math.random() - 0.5) * 6,
        t: 0,
      }));
  }

  actualizarRagdoll(dt) {
    if (!this.ragdoll) return;
    this.ragdoll.update(dt);
    this.x = this.ragdollCuerpo.x;
    this.y = this.ragdollCuerpo.y;
    this.angle = this.ragdollCuerpo.rot;
    this.shadow.setPosition(this.x, this.y + 5).setAlpha(0.15).setDepth(this.y - 1);

    for (const e of this.extremidadesSueltas) {
      e.t = Math.min(1, e.t + dt * 3.2);
      const k = 1 - (1 - e.t) ** 2;   // se abre rapido y frena
      e.img.setPosition(e.x0 + e.dx * k, e.y0 + e.dy * k);
      e.img.setRotation(e.rot0 + e.rotVel * k);
    }
  }

  // vuelve a dejar las piezas en su sitio de reposo, para el respawn
  terminarRagdoll() {
    if (!this.ragdoll) return;
    this.ragdoll = null;
    this.ragdollCuerpo = null;
    this.extremidadesSueltas = null;
    this.angle = 0;
    this.shadow.setAlpha(0.5);
    this.colocarExtremidades(0);
  }

  destroy() {
    // el contenedor se lleva por delante a las cinco piezas de dentro
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
