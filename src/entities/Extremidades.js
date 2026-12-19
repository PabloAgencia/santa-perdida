import { colorDelCuerpo, costadosDelCuerpo, makeExtremidad, aclarar } from '../world/extremidades.js';

// BRAZOS PARA CUALQUIERA: peatones, pandilleros y policias.
//
// El jugador lleva los suyos dentro de un CONTENEDOR (ver Player.js), que es
// lo comodo cuando el cuerpo son cinco piezas. Aqui NO se puede hacer igual:
// los peatones usan `sprite.setTint()` para el fogonazo rojo al recibir un
// tiro, y un contenedor de Phaser no tiene tinte. Convertirlos romperia eso.
//
// Asi que los brazos van sueltos por el mundo y se colocan a mano: se gira el
// hombro con el cuerpo y se suma a la posicion. Mas cuentas, cero cambios en
// como funcionaba el peaton.
//
// LAS TEXTURAS SE COMPARTEN POR TIPO. Veinte peatones del mismo `ped-3` usan
// el mismo brazo: generar uno por peaton seria crear y tirar sesenta texturas
// cada vez que la ciudad repuebla.

// cuanto recorre el brazo adelante y atras, en pixeles
const ANDANDO = 2.2;
const CORRIENDO = 3.4;
const GIRO_ADORNO = 0.12;

const COSTADOS = new Map();

export class Extremidades {
  // `base` es el prefijo de las texturas del cuerpo (ped-3, gang-roja,
  // officer, swat). De ahi se saca el color y lo ancho que es.
  constructor(scene, base, { piel = 0xd8b48c, ancho = 12 } = {}) {
    this.scene = scene;
    this.base = base;

    const clave = `brazo-${base}`;
    if (!scene.textures.exists(clave)) {
      const color = colorDelCuerpo(scene, `${base}-0`, 0x6b6257);
      makeExtremidad(scene, clave, {
        color: aclarar(color, 1.28), largo: 8, ancho: 4, piel,
      });
    }

    // los hombros van JUSTO POR FUERA de la silueta: por dentro el brazo
    // queda tapado por el cuerpo y no se ve nada (le paso al jugador)
    // leer los pixeles del cuerpo es caro y sale siempre lo mismo: una vez por tipo
    const ficha = `${base}|${ancho}`;
    if (!COSTADOS.has(ficha)) COSTADOS.set(ficha, costadosDelCuerpo(scene, `${base}-0`, ancho * 0.6));
    const costados = COSTADOS.get(ficha);
    this.hombroX = -2;
    this.arriba = costados.arriba + 0.6;
    this.abajo = costados.abajo + 0.6;

    this.izq = scene.add.image(0, 0, clave).setOrigin(0.2, 0.5);
    this.der = scene.add.image(0, 0, clave).setOrigin(0.2, 0.5);
  }

  // D1: EL BRACEO PERFECTO, para cualquiera que ande. Antes cada tipo de
  // personaje llevaba su propia cuenta del vaiven: el peaton lo apagaba con
  // una resta por FOTOGRAMA (dependia de los fps), el agente lo cortaba en
  // seco al pararse y los brazos se quedaban tiesos a media zancada. Ahora:
  //   - la AMPLITUD sube y baja suave (mismo ritmo a cualquier fps)
  //   - la FASE sigue su ciclo mientras la amplitud se apaga, asi el brazo
  //     vuelve al costado dando su ultimo balanceo, nunca congelado
  //   - la cadencia sale de la velocidad real: mas deprisa, mas braceo
  andar(x, y, angle, dt, velocidad, corriendo = false) {
    const objetivo = velocidad > 6 ? 1 : 0;
    this.amp = (this.amp || 0) + (objetivo - (this.amp || 0)) * (1 - Math.exp(-dt * 9));
    const ciclos = Math.max(velocidad / 42, this.amp > 0.02 ? 1.1 * this.amp : 0);
    this.fase = (this.fase || 0) + ciclos * dt;
    this.colocar(x, y, angle, Math.sin(this.fase * Math.PI * 2) * this.amp, corriendo);
  }

  // un puñetazo (los interiores): 0 derecha, 1 izquierda, 2 el remate
  golpe(tipo = 0) {
    this.golpeTipo = tipo;
    this.golpeT = tipo === 2 ? 0.26 : 0.16;
    this.golpeDura = this.golpeT;
  }

  // x, y, angle: donde y hacia donde mira el cuerpo
  // swing: -1 a 1, el vaiven del paso
  colocar(x, y, angle, swing, corriendo = false) {
    const d = swing * (corriendo ? CORRIENDO : ANDANDO);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // el hombro esta en coordenadas del cuerpo; hay que girarlo con el
    const poner = (brazo, lx, ly, giro) => {
      brazo.setPosition(x + cos * lx - sin * ly, y + sin * lx + cos * ly);
      brazo.setRotation(angle + giro);
      brazo.setDepth(y + 0.1);
    };
    if (this.golpeT > 0) {
      const k = Math.sin((this.golpeT / this.golpeDura) * Math.PI);
      const fuera = k * (this.golpeTipo === 2 ? 8.5 : 5.5);
      const der = this.golpeTipo !== 1;
      poner(this.izq, this.hombroX + (der ? -fuera * 0.5 : fuera), -this.arriba, der ? 0.1 : 0.2 * k);
      poner(this.der, this.hombroX + (der ? fuera : -fuera * 0.5), this.abajo, der ? -0.2 * k : -0.1);
      return;
    }
    poner(this.izq, this.hombroX + d, -this.arriba, swing * GIRO_ADORNO);
    poner(this.der, this.hombroX - d, this.abajo, -swing * GIRO_ADORNO);
  }

  setVisible(v) {
    this.izq.setVisible(v);
    this.der.setVisible(v);
  }

  destroy() {
    this.izq.destroy();
    this.der.destroy();
  }
}
