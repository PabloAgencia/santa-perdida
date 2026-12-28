import { ARMAS, COMBATE, ORDEN_ARMAS, HABILIDAD, factorCadencia, factorDispersion } from '../config/weapons.js';
import { ENTRENAR } from '../config/balance.js';
import { GameState } from '../core/GameState.js';
import { EventBus, EVT } from '../core/EventBus.js';
import { Audio } from '../core/Audio.js';

// Pelear y disparar en vista cenital.
//
// Aqui NO se apunta con el raton. Se FIJA al enemigo mas cercano que tengas
// por delante y le disparas a el; con una tecla cambias de objetivo. Es como
// lo resolvio Chinatown Wars, que es el unico GTA con esta misma camara, y es
// lo unico que funciona: apuntar a mano desde arriba es un sufrimiento.

export class CombatSystem {
  constructor(scene) {
    this.scene = scene;
    this.objetivo = null;
    this.espera = 0;          // tiempo hasta poder volver a atacar
    this.ultimoDisparo = 0;

    // el aro que marca a quien tienes fijado
    this.marca = scene.add.image(0, 0, 'ring')
      .setDisplaySize(34, 34).setTint(0xd9584a).setAlpha(0.9)
      .setVisible(false).setDepth(9000);
    this.barraFondo = scene.add.image(0, 0, 'px')
      .setDisplaySize(30, 4).setTint(0x1b1f25).setVisible(false).setDepth(9001);
    this.barraVida = scene.add.image(0, 0, 'px')
      .setDisplaySize(30, 4).setTint(0xd9584a).setVisible(false).setDepth(9002);

    this.destellos = [];

    // EL COMBO A PUÑOS (y bate, cuchillo...), pedido por Pablo: encadenar
    // golpes sin fallar ni dejar pasar mas de VENTANA_COMBO segundos entre
    // uno y el siguiente sube el contador, se ve en pantalla y pega un poco
    // mas fuerte cuanto mas alto va. Se corta solo (`update`) si se tarda
    // demasiado en pegar otra vez.
    this.combo = 0;
    this.comboTimer = 0;
    // LA SERIE: derecha, izquierda y remate. Va con cada pulsacion seguida,
    // des o no des (el x2, x3 de arriba solo cuenta los que dan).
    this.serie = 0;
    this.serieTimer = 0;
  }

  get arma() {
    return ARMAS[GameState.armaActual] || ARMAS.puno;
  }

  // ---------- a quien le doy ----------

  // Todo lo que puede recibir un golpe: gente de la calle y agentes a pie.
  candidatos() {
    const lista = [];
    for (const p of this.scene.npcs.people) {
      if (!p.down && !p.enCoche) lista.push({ ente: p, tipo: 'persona' });
    }
    for (const u of this.scene.police.units) {
      for (const o of u.officers) {
        if (!o.down) lista.push({ ente: o, tipo: 'policia' });
      }
    }
    return lista;
  }

  // El mas cercano DENTRO DEL CONO que tienes delante. Si no hay nadie
  // delante, vale cualquiera pero solo si lo tienes pegado: asi no disparas
  // a alguien que esta a tu espalda sin querer.
  buscarObjetivo(player) {
    const arma = this.arma;
    let mejor = null;
    let mejorDist = Infinity;

    for (const { ente } of this.candidatos()) {
      const dx = ente.x - player.x;
      const dy = ente.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > arma.alcance) continue;

      const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - player.angle));
      const delante = diff <= COMBATE.conoFijado;
      if (!delante && dist > COMBATE.alcanceCortoAlrededor) continue;

      // se prefiere a quien tienes justo delante
      const peso = dist * (delante ? 1 : 2.2);
      if (peso < mejorDist) {
        mejorDist = peso;
        mejor = ente;
      }
    }
    return mejor;
  }

  // pasar al siguiente, para cuando te rodean
  siguienteObjetivo(player) {
    const lista = this.candidatos()
      .map(({ ente }) => ente)
      .filter((e) => Phaser.Math.Distance.Between(e.x, e.y, player.x, player.y) <= this.arma.alcance)
      .sort((a, b) => Phaser.Math.Distance.Between(a.x, a.y, player.x, player.y)
        - Phaser.Math.Distance.Between(b.x, b.y, player.x, player.y));
    if (lista.length === 0) return null;
    const i = lista.indexOf(this.objetivo);
    this.objetivo = lista[(i + 1) % lista.length];
    return this.objetivo;
  }

  // ---------- atacar ----------

  // D2: DISPARAR DONDE HAGO CLIC. El autoapuntado sigue ahi (tecla F o clic
  // sobre alguien), pero un clic en cualquier otro sitio dispara hacia ese
  // punto: a un coche, a un cristal, a lo que haya en la linea. Un clic sobre
  // una persona la elige a ella; sobre nada, es un tiro al punto.
  objetivoDeClic(clic, arma, margen = 28) {
    if (!clic) return null;
    let mejor = null;
    let mejorDist = margen;
    for (const { ente } of this.candidatos()) {
      const d = Phaser.Math.Distance.Between(ente.x, ente.y, clic.x, clic.y);
      if (d < mejorDist) { mejorDist = d; mejor = ente; }
    }
    if (mejor) return mejor;
    // cuerpo a cuerpo no tiene "punto": se queda con el autoapuntado de siempre
    return arma.cuerpo ? null : { x: clic.x, y: clic.y, punto: true };
  }

  // la cadencia del arma ya con la habilidad que llevas con ELLA
  cadenciaDe(arma) {
    if (arma.cuerpo) return arma.cadencia;
    return arma.cadencia * factorCadencia(GameState.habilidad(arma.clave));
  }

  atacar(player, enMovimiento, clic = null) {
    if (this.espera > 0) {
      // PULSADO UN PELO ANTES DE TIEMPO: en cuerpo a cuerpo se guarda un
      // instante y sale en cuanto se puede. Aporreando el boton se perdian
      // golpes y la serie se quedaba a medias.
      if (this.arma.cuerpo) this.guardado = { clic, quedan: COMBATE.guardarGolpe };
      return false;
    }
    this.guardado = null;
    const arma = this.arma;

    if (!GameState.puedeDisparar()) {
      EventBus.emit(EVT.NOTIFY, { text: 'Sin munición', tone: 'danger' });
      this.espera = 0.4;
      return false;
    }

    this.espera = this.cadenciaDe(arma);
    const deClic = this.objetivoDeClic(clic, arma);
    const objetivo = deClic
      || (this.objetivo && !this.objetivo.down ? this.objetivo : this.buscarObjetivo(player));
    // el cuerpo mira hacia donde disparas
    if (deClic && !arma.cuerpo) player.angle = Math.atan2(deClic.y - player.y, deClic.x - player.x);

    if (arma.cuerpo) return this.golpear(player, objetivo, arma);
    return this.disparar(player, objetivo, arma, enMovimiento);
  }

  // DISPARAR DESDE EL COCHE.
  //
  // Solo con armas de UNA MANO: la otra va al volante. Con la escopeta o el
  // rifle no se puede, igual que en los GTA de la epoca, y eso le da sentido
  // a llevar pistola aunque tengas algo mejor en el maletero.
  //
  // El tiro sale DEL COCHE, no de ti, asi que el vehiculo hace de tirador: ya
  // tiene x, y y angle, que es todo lo que necesita el sistema. Y cuanto mas
  // rapido vas, peor apuntas: a tope de velocidad el desvio se triplica.
  dispararDesdeCoche(vehiculo, clic = null) {
    if (this.espera > 0) return false;
    const arma = this.arma;

    if (arma.cuerpo || arma.dosManos) {
      EventBus.emit(EVT.NOTIFY, {
        text: `${arma.nombre}: no se puede desde el coche`, tone: 'dim',
      });
      this.espera = 0.5;
      return false;
    }
    if (!GameState.puedeDisparar()) {
      EventBus.emit(EVT.NOTIFY, { text: 'Sin munición', tone: 'danger' });
      this.espera = 0.4;
      return false;
    }

    this.espera = this.cadenciaDe(arma) * 1.25;   // se dispara mas lento al volante
    // AL VOLANTE SE APUNTA TAMBIEN A COCHES, como en los GTA: primero el coche
    // de la mision (el que hay que destrozar) o los que te persiguen; antes el
    // autoapuntado solo buscaba personas y a un coche que huye no le dabas
    const objetivo = this.objetivoDeClic(clic, arma)
      || this.cocheObjetivo(vehiculo, arma)
      || (this.objetivo && !this.objetivo.down
        ? this.objetivo
        : this.buscarObjetivo(vehiculo));

    const marcha = Phaser.Math.Clamp(vehiculo.speed / vehiculo.stats.maxSpeed, 0, 1);
    return this.disparar(vehiculo, objetivo, arma, true, 1 + marcha * 2);
  }

  cocheObjetivo(vehiculo, arma) {
    const m = this.scene.missions;
    const lista = [];
    if (m && m.blanco && m.blanco.vehicle.hp > 0) lista.push(m.blanco.vehicle);
    const e = m && m.escena && m.escena.e;
    if (e) for (const q of e.persecutores) if (q.v.hp > 0) lista.push(q.v);
    let mejor = null;
    let mejorD = arma.alcance;
    for (const v of lista) {
      const d = Phaser.Math.Distance.Between(v.x, v.y, vehiculo.x, vehiculo.y);
      if (d < mejorD) { mejorD = d; mejor = v; }
    }
    return mejor;
  }

  golpear(player, objetivo, arma) {
    // cual toca de la serie. Con el bate o el cuchillo el arma va en la
    // derecha, asi que el segundo golpe repite mano en vez de cambiar.
    const paso = this.serie % 3;
    const remate = paso === 2;
    this.serie = remate ? 0 : this.serie + 1;
    this.serieTimer = COMBATE.ventanaCombo;
    const aDosPuños = arma.clave === 'puno' || arma.clave === 'americano';
    // el remate tarda mas en recogerse: si no, seria pegar fuerte gratis
    if (remate) this.espera *= COMBATE.remateEspera;

    // el brazo sale, pegues o falles: fallar tambien se ve
    if (player.golpe) player.golpe(paso === 1 && !aDosPuños ? 0 : paso);

    // el musculo se nota en los puños y en el bate, y el combo un poco mas:
    // cada golpe seguido sin fallar pega un 8% mas, hasta un tope de +32%
    // en el quinto golpe. Es lo que hace que encadenar valga la pena de
    // verdad, no solo se vea bonito.
    const bonusCombo = 1 + Math.min(this.combo, 4) * COMBATE.comboBonusPorGolpe;
    const extra = (GameState.atributo('musculo') / 100) * arma.dano * COMBATE.danoExtraPorMusculo;
    const dano = (arma.dano + extra) * bonusCombo * (remate ? COMBATE.remateDano : 1);

    if (objetivo && Phaser.Math.Distance.Between(objetivo.x, objetivo.y, player.x, player.y) <= arma.alcance) {
      this.aplicar(objetivo, dano, player, true);
      if (remate) this.empujar(objetivo, player, COMBATE.remateEmpuje);
      GameState.subirAtributo('musculo', ENTRENAR.musculoPorGolpe);
      if (!Audio.soltar('golpe', remate ? 0.4 : 0.26)) Audio.crash(remate ? 0.12 : 0.07);
      if (remate) this.scene.cameras.main.shake(90, 0.003);
      this.marcarGolpe(player);
      return true;
    }

    // SIN GENTE AL ALCANCE: por si hay un coche cerca. Pablo lo pidio para
    // que la barra de vida del vehiculo (Vehicle.js) tenga con que llenarse
    // sin tener que embestirlo siempre en marcha. La chapa aguanta mas que
    // una persona (COMBATE.danoAVehiculoPorGolpe).
    const vehiculo = this.vehiculoCerca(player, arma.alcance);
    if (vehiculo) {
      vehiculo.hp = Math.max(0, vehiculo.hp - dano * COMBATE.danoAVehiculoPorGolpe);
      // CityScene deja de actualizar del todo un coche aparcado en cuanto se
      // para (`v.speed < 2`, es carisimo hacerlo con toda la ciudad llena de
      // coches quietos): sin esto, la barra de vida que se pinta dentro de
      // `syncSprite()` se quedaba congelada en "entero" aunque el coche ya
      // estuviera hecho polvo a puñetazos.
      vehiculo.syncSprite();
      if (this.scene.traffic) this.scene.traffic.reaccionAGolpe(vehiculo, player);
      if (!Audio.soltar('golpe', 0.22)) Audio.crash(0.08);
      this.marcarGolpe(player);
      return true;
    }

    // FALLAR CORTA EL COMBO, igual que dejar pasar demasiado tiempo
    this.combo = 0;
    this.comboTimer = 0;
    Audio.notes([180], 0.05, 'triangle', 0.05);   // golpe al aire
    return false;
  }

  // Sube el contador, lo enseña un instante encima del jugador (mas grande
  // y mas caliente de color cuanto mas alto) y reinicia la cuenta atras
  // para el siguiente golpe.
  marcarGolpe(player) {
    this.combo++;
    this.comboTimer = COMBATE.ventanaCombo;
    if (this.combo < 2) return;   // el primer golpe no es "combo" todavia

    const COLORES = ['#e6e1d4', '#f2d06b', '#e8b54a', '#e8834a', '#d9584a'];
    const color = COLORES[Math.min(this.combo - 2, COLORES.length - 1)];
    const texto = this.scene.add.text(player.x, player.y - 30, `x${this.combo}`, {
      fontFamily: 'Bungee, Anton, Impact, sans-serif',
      stroke: '#05060a', strokeThickness: 4,
      fontSize: `${Math.min(18 + this.combo * 2, 34)}px`,
      color,
    }).setOrigin(0.5).setDepth(9500);
    this.scene.tweens.add({
      targets: texto, y: texto.y - 26, alpha: 0, scale: 1.3,
      duration: 500, ease: 'Sine.out',
      onComplete: () => texto.destroy(),
    });
  }

  // El coche desocupado mas cercano al alcance del arma, para poder
  // golpearlo a puños o a bate sin tener que subirte y embestirlo.
  vehiculoCerca(player, alcance) {
    let mejor = null;
    let mejorDist = alcance;
    for (const v of this.scene.vehicles) {
      if (v.occupied) continue;
      const d = Phaser.Math.Distance.Between(v.x, v.y, player.x, player.y);
      if (d < mejorDist) { mejorDist = d; mejor = v; }
    }
    return mejor;
  }

  // `torpeza` multiplica el desvio: 1 a pie, mas al disparar desde el coche
  // segun lo rapido que vayas
  disparar(player, objetivo, arma, enMovimiento, torpeza = 1) {
    GameState.gastarBala(arma.clave, 1);

    // la punteria del personaje y estarse quieto cierran el tiro
    const punteria = GameState.atributo('punteria') / 100;
    let dispersion = arma.dispersion * (1 - punteria * COMBATE.mejoraPorPunteria)
      * factorDispersion(GameState.habilidad(arma.clave));
    if (enMovimiento) dispersion *= COMBATE.penalizacionEnMovimiento;
    dispersion *= torpeza;

    const balas = arma.balasPorDisparo || 1;
    let algunoDentro = false;

    for (let i = 0; i < balas; i++) {
      const desvio = Phaser.Math.DegToRad((Math.random() - 0.5) * 2 * dispersion);
      const angulo = objetivo
        ? Math.atan2(objetivo.y - player.y, objetivo.x - player.x) + desvio
        : player.angle + desvio;

      const impacto = this.trazarBala(player, angulo, arma);
      if (impacto.ente) {
        // lo que hace falta saber al matar: con que y desde cuanto
        this.contextoTiro = {
          arma,
          dist: Math.hypot(impacto.ente.x - player.x, impacto.ente.y - player.y),
        };
        this.aplicar(impacto.ente, arma.dano, player, false);
        this.contextoTiro = null;
        algunoDentro = true;
      } else if (impacto.vehiculo) {
        // una bala si entra en la chapa de verdad, con el alcance real del
        // arma (ver COMBATE.danoVehiculoPorDisparo en config/weapons.js)
        impacto.vehiculo.hp = Math.max(0, impacto.vehiculo.hp - arma.dano * COMBATE.danoVehiculoPorDisparo);
        impacto.vehiculo.syncSprite();
        if (this.scene.traffic) this.scene.traffic.reaccionAGolpe(impacto.vehiculo, player);
        algunoDentro = true;
      } else if (this.scene.danos) {
        // una bala contra un surtidor de gasolinera lo hace estallar
        const surtidor = this.scene.danos.surtidorEn(impacto.x, impacto.y, 16);
        if (surtidor) this.scene.danos.reventarSurtidor(surtidor, player);
      }
      this.pintarDisparo(player, impacto.x, impacto.y);
    }

    if (algunoDentro) {
      GameState.subirAtributo('punteria', ENTRENAR.punteriaPorAcierto);
      const nivel = GameState.subirHabilidad(arma.clave, HABILIDAD.porAcierto);
      if (nivel !== null) {
        EventBus.emit(EVT.NOTIFY, {
          text: `${arma.nombre}: ya eres ${HABILIDAD.nombres[nivel]}. Dispara más junto y más rápido`,
          tone: 'money',
        });
      }
    }
    // cada arma con su disparo grabado; si no hay fichero, el ruido de antes
    if (!Audio.soltar(arma.sonido, arma.clave === 'sniper' ? 0.9 : 0.75)) {
      Audio.crash(arma.clave === 'escopeta' ? 0.5 : 0.3);
    }

    // Un tiro se oye y la gente sale corriendo. Pero la policia solo se
    // entera si queda alguien para contarlo: pegar un tiro en un callejon
    // vacio no deberia traerte una patrulla de la nada.
    this.scene.npcs.scare(player.x, player.y, arma.ruido || 500, 'tiroteo');
    this.scene.police.denunciar(player.x, player.y, 1);
    return true;
  }

  // La bala va en linea recta: se para en la primera pared o en el primero
  // al que le da. Nada de proyectiles con fisica, que aqui no hacen falta.
  trazarBala(player, angulo, arma) {
    const pasos = Math.ceil(arma.alcance / 8);
    const cos = Math.cos(angulo);
    const sin = Math.sin(angulo);
    const gente = this.candidatos();

    for (let i = 1; i <= pasos; i++) {
      const d = (i / pasos) * arma.alcance;
      const x = player.x + cos * d;
      const y = player.y + sin * d;

      if (this.scene.map.isSolidPoint(x, y)) return { x, y, ente: null };
      for (const { ente } of gente) {
        if (Math.hypot(ente.x - x, ente.y - y) < 11) return { x, y, ente };
      }
      // LOS COCHES TAMBIEN PARAN LA BALA. Antes solo la gente y las paredes
      // contaban: dispararle a un coche aparcado no hacia absolutamente
      // nada, ni siquiera sonaba a que la bala hubiera ido a algun sitio.
      for (const v of this.scene.vehicles) {
        // `player` es el propio vehiculo cuando se dispara desde dentro
        // (dispararDesdeCoche): que no se dispare a si mismo por delante
        if (v.occupied || v === player) continue;
        if (Math.hypot(v.x - x, v.y - y) < v.stats.width * 0.6) return { x, y, ente: null, vehiculo: v };
      }
    }
    return { x: player.x + cos * arma.alcance, y: player.y + sin * arma.alcance, ente: null };
  }

  // el remate le saca del sitio, sin meterle en una pared
  empujar(ente, player, px) {
    if (ente.down || !ente.sprite) return;
    const a = Math.atan2(ente.y - player.y, ente.x - player.x);
    const r = ente.radius || 8;
    for (let i = 0; i < px; i += 4) {
      const nx = ente.x + Math.cos(a) * 4;
      const ny = ente.y + Math.sin(a) * 4;
      if (this.scene.map.isSolidBox(nx, ny, r, r)) return;
      ente.x = nx;
      ente.y = ny;
    }
    // y tarda mas en devolvertela
    if (ente.attackCooldown !== undefined) ente.attackCooldown = Math.max(ente.attackCooldown, 1.1);
    if (ente.recarga !== undefined) ente.recarga = Math.max(ente.recarga, 1.1);
  }

  aplicar(ente, dano, player, deCerca) {
    const esPersona = typeof ente.recibirDano === 'function';
    if (!esPersona) return;

    const resultado = ente.recibirDano(
      dano, player.x, player.y, deCerca
    );
    if (resultado === 'muerto') {
      GameState.bumpStat('bajas', 1);
      this.soltarLoQueLlevaba(ente);
      this.destrozar(ente);
      // cargarse a alguien delante de testigos tiene su precio
      if (!ente.ladron) this.scene.police.denunciar(ente.x, ente.y, ente.esPolicia ? 3 : 1);

      // CARGARSE AGENTES ESCALA. `reportarCrimen` PONE un nivel minimo, no
      // suma: sin esto te quedabas clavado en 3 por muchos que te llevaras
      // por delante, y las estrellas 4, 5 y 6 no se alcanzaban jugando.
      // Cada agente a partir de ahi suma uno.
      if (ente.esPolicia && GameState.wanted >= 3) GameState.raiseWanted(1);
      if (ente.faction && this.scene.factions) this.scene.factions.onMemberHurt(ente.faction);
    }
    if (this.objetivo === ente && ente.down) this.objetivo = null;
  }

  // D4 y D5, al matar de un tiro (ver Ragdoll.js):
  //   escopeta de cerca   la cabeza revienta (7 de cada 10)
  //   cualquier tiro      a veces se pierde un brazo, y mas raro los dos
  // Los golpes y los atropellos nunca desmiembran.
  destrozar(ente) {
    const ctx = this.contextoTiro;
    if (!ctx || typeof ente.desmembrar !== 'function') return;
    if (ctx.arma.clave === 'escopeta' && ctx.dist <= 110 && Math.random() < 0.7) {
      ente.reventarCabeza();
      return;
    }
    if (Math.random() < 0.2) ente.desmembrar(Math.random() < 0.3);
  }

  // Los de banda y los agentes van armados: al caer, el hierro se queda en
  // el suelo. Asi se consigue la primera pistola sin pasar por una tienda.
  //
  // D3, COMO EN SAN ANDREAS: no todos sueltan algo.
  //   agente      su pistola, y a veces algo de calderilla
  //   de banda    hierro Y/O dinero, o nada (uno de cada cuatro no lleva nada)
  //   peaton      a veces una cartera con algo de dinero
  soltarLoQueLlevaba(ente) {
    const p = this.scene.pickups;
    if (!p) return;
    const dinero = (min, max) => Phaser.Math.Between(min, max);
    // los billetes caen un poco al lado, para no pisar el arma
    const alLado = () => ({ x: ente.x + Phaser.Math.Between(-12, 12), y: ente.y + Phaser.Math.Between(-12, 12) });

    if (ente.esPolicia) {
      p.soltarArma(ente.x, ente.y, 'pistola', 14);
      if (Math.random() < 0.3) { const q = alLado(); p.soltarDinero(q.x, q.y, dinero(10, 40)); }
    } else if (ente.faction) {
      const suerte = Math.random();
      if (suerte < 0.25) return;                       // nada de nada
      if (ente.armado && suerte < 0.75) {
        const clave = Math.random() < 0.25 ? 'escopeta' : 'pistola';
        p.soltarArma(ente.x, ente.y, clave, clave === 'escopeta' ? 6 : 10);
      }
      if (suerte >= 0.5 || !ente.armado) {
        const q = alLado();
        p.soltarDinero(q.x, q.y, dinero(30, 140));
      }
    } else if (ente.armado) {
      // solo suelta hierro el que lo llevaba: si te ha estado disparando, ahi queda
      const clave = Math.random() < 0.25 ? 'escopeta' : 'pistola';
      p.soltarArma(ente.x, ente.y, clave, clave === 'escopeta' ? 6 : 10);
    } else {
      if (Math.random() < 0.08) p.soltarArma(ente.x, ente.y, 'bate', 0);
      else if (Math.random() < 0.4) { const q = alLado(); p.soltarDinero(q.x, q.y, dinero(8, 45)); }
    }
  }

  // ¿queda alguien de pie por aqui que pueda avisar?
  hayTestigos(player, radio) {
    for (const p of this.scene.npcs.people) {
      if (p.down || p.enCoche) continue;
      if (Phaser.Math.Distance.Between(p.x, p.y, player.x, player.y) < radio) return true;
    }
    return this.scene.police.units.some(
      (u) => Phaser.Math.Distance.Between(u.vehicle.x, u.vehicle.y, player.x, player.y) < radio * 2
    );
  }

  // ---------- cuando disparan ELLOS ----------

  // Un agente o un pandillero le pega un tiro al jugador. Usa el mismo
  // trazado que el del jugador, asi que las paredes paran las balas igual
  // para todos: nada de que a ti te frenen y a ellos no.
  disparoDeNPC(origen, objetivo, dano, alcance, dispersionGrados, sonido = 'pistola') {
    const base = Math.atan2(objetivo.y - origen.y, objetivo.x - origen.x);
    const desvio = Phaser.Math.DegToRad((Math.random() - 0.5) * 2 * dispersionGrados);
    const angulo = base + desvio;

    const cos = Math.cos(angulo);
    const sin = Math.sin(angulo);
    const pasos = Math.ceil(alcance / 8);
    let fin = { x: origen.x + cos * alcance, y: origen.y + sin * alcance };
    let acierto = false;

    for (let i = 1; i <= pasos; i++) {
      const d = (i / pasos) * alcance;
      const x = origen.x + cos * d;
      const y = origen.y + sin * d;
      if (this.scene.map.isSolidPoint(x, y)) { fin = { x, y }; break; }
      if (Math.hypot(objetivo.x - x, objetivo.y - y) < 11) {
        fin = { x, y };
        acierto = true;
        break;
      }
    }

    this.pintarDisparo(origen, fin.x, fin.y);
    if (!Audio.soltar(sonido, 0.45)) Audio.crash(0.22);
    if (acierto) {
      // SI VAS EN UN COCHE, LA BALA LE DA AL COCHE, NO A TI. Si el coche
      // revienta, ya es otra historia (ver DanoVehiculos).
      const coche = this.scene.drivingVehicle;
      if (coche) {
        coche.hp = Math.max(0, coche.hp - dano * COMBATE.danoVehiculoPorDisparo * 1.5);
        coche.syncSprite();
      } else {
        GameState.damage(dano, 'disparo');
      }
      this.scene.cameras.main.shake(90, 0.003);
    }
    return acierto;
  }

  // ¿hay pared de por medio? sirve para que no disparen a ciegas
  veA(origen, objetivo, alcance) {
    const dist = Phaser.Math.Distance.Between(origen.x, origen.y, objetivo.x, objetivo.y);
    if (dist > alcance) return false;
    const pasos = Math.ceil(dist / 16);
    for (let i = 1; i < pasos; i++) {
      const t = i / pasos;
      const x = origen.x + (objetivo.x - origen.x) * t;
      const y = origen.y + (objetivo.y - origen.y) * t;
      if (this.scene.map.isSolidPoint(x, y)) return false;
    }
    return true;
  }

  // ---------- pintura ----------

  pintarDisparo(player, x, y) {
    const linea = this.scene.add.image(
      (player.x + x) / 2, (player.y + y) / 2, 'px'
    )
      .setDisplaySize(Math.hypot(x - player.x, y - player.y), 2)
      .setRotation(Math.atan2(y - player.y, x - player.x))
      .setTint(0xffe6a8)
      .setAlpha(0.85)
      .setDepth(8000);
    const chispa = this.scene.add.image(x, y, 'px')
      .setDisplaySize(5, 5).setTint(0xfff3d0).setDepth(8001);

    this.scene.tweens.add({
      targets: [linea, chispa], alpha: 0, duration: 110,
      onComplete: () => { linea.destroy(); chispa.destroy(); },
    });
  }

  // ---------- bucle ----------

  update(dt, player, aPie, vehiculo = null) {
    if (this.espera > 0) this.espera -= dt;
    if (this.guardado) {
      this.guardado.quedan -= dt;
      if (!aPie || player.down || this.guardado.quedan <= 0 || !this.arma.cuerpo) this.guardado = null;
      else if (this.espera <= 0) this.atacar(player, player.running, this.guardado.clic);
    }

    // se tarda demasiado en pegar otra vez: el combo se corta solo
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.serieTimer > 0) {
      this.serieTimer -= dt;
      if (this.serieTimer <= 0) this.serie = 0;
    }

    // DESDE EL COCHE TAMBIEN SE FIJA, pero solo con un arma de una mano, que
    // es lo unico con lo que se puede disparar al volante. Enseñar el
    // marcador sobre alguien al que no le puedes tirar solo confunde.
    const arma = this.arma;
    const alVolante = !aPie && vehiculo && !arma.cuerpo && !arma.dosManos;

    if (!aPie && !alVolante) {
      this.objetivo = null;
      this.ocultarMarca();
      return;
    }

    // quien apunta: tu a pie, el coche al volante. Los dos tienen x, y y
    // angle, que es todo lo que mira el sistema.
    const tirador = aPie ? player : vehiculo;

    // el objetivo se pierde si cae, se aleja o desaparece
    if (this.objetivo) {
      const fuera = this.objetivo.down ||
        Phaser.Math.Distance.Between(this.objetivo.x, this.objetivo.y, tirador.x, tirador.y) > this.arma.alcance * 1.15;
      if (fuera) this.objetivo = null;
    }
    if (!this.objetivo) this.objetivo = this.buscarObjetivo(tirador);

    if (!this.objetivo) {
      this.ocultarMarca();
      return;
    }

    const o = this.objetivo;
    const maxVida = o.vidaMax || 60;
    const ratio = Phaser.Math.Clamp((o.vida ?? maxVida) / maxVida, 0, 1);

    this.marca.setPosition(o.x, o.y).setVisible(true);
    this.barraFondo.setPosition(o.x, o.y - 20).setVisible(true);
    this.barraVida
      .setPosition(o.x - 15 + (30 * ratio) / 2, o.y - 20)
      .setDisplaySize(Math.max(1, 30 * ratio), 4)
      .setVisible(true);
  }

  ocultarMarca() {
    this.marca.setVisible(false);
    this.barraFondo.setVisible(false);
    this.barraVida.setVisible(false);
  }

  cambiarArma(paso) {
    const antes = GameState.armaActual;
    const ahora = GameState.cambiarArma(ORDEN_ARMAS, paso);
    if (ahora !== antes) {
      this.objetivo = null;
      EventBus.emit(EVT.NOTIFY, { text: ARMAS[ahora].nombre, tone: 'dim' });
    }
    return ahora;
  }
}
