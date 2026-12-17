// Las armas. Cada una tiene SU sitio: si dos sirven para lo mismo, sobra una.
//
//   puños      lo que llevas siempre, para el barullo de cerca
//   bate       pega el triple que el puño, pero hay que pegarse
//   pistola    la de andar por casa: media distancia y muchas balas
//   escopeta   de cerca no perdona, de lejos no hace nada
//   rifle      la de las broncas gordas: rapida, larga y de cargador grande
//   sniper     de una calle a otra, un tiro cada dos segundos y a la primera
//
// alcance      hasta donde llega (px). La calle mide 160 px de ancho y la
//              pantalla, unos 1.100: mas de eso es disparar a ciegas.
// dano         por golpe o disparo
// cadencia     segundos entre golpe y golpe
// dispersion   cuanto se desvia (grados); la punteria del personaje la baja
// cargador     balas por disparo (la escopeta suelta varias a la vez)
// cuerpo       true = hay que estar pegado, no gasta municion
// dosManos     como se agarra. Solo sirve para la POSE de los brazos:
//              con dos manos los dos se juntan al frente; con una sola,
//              el otro brazo se queda al costado.
// sonido       que muestra de audio suena al disparar

export const ARMAS = {
  puno: {
    clave: 'puno',
    nombre: 'Los puños',
    cuerpo: true,
    alcance: 26,
    dano: 11,
    cadencia: 0.34,
    dispersion: 0,
    precio: 0,
    municionMax: 0,
    sonido: 'golpe',
  },
  // EL PUÑO AMERICANO: el escalon que faltaba entre los puños y el bate.
  // Pega casi el doble que a mano limpia y casi igual de rapido, pero hay que
  // estar igual de pegado. Es lo primero que encuentras por la calle, asi que
  // le da sentido a rebuscar por los callejones antes de tener un hierro.
  americano: {
    dosManos: false,
    clave: 'americano',
    nombre: 'Puño americano',
    cuerpo: true,
    alcance: 28,
    dano: 19,
    cadencia: 0.38,
    dispersion: 0,
    precio: 60,
    municionMax: 0,
    sonido: 'golpe',
  },
  // EL CUCHILLO: mas rapido que el americano y a la vez algo mas de daño,
  // pero se paga con menos alcance (hay que estar pegado del todo). Es el
  // ultimo escalon a mano antes del bate, para quien prefiera golpear mas
  // seguido en vez de golpear mas fuerte.
  cuchillo: {
    dosManos: false,
    clave: 'cuchillo',
    nombre: 'Cuchillo',
    cuerpo: true,
    alcance: 24,
    dano: 21,
    cadencia: 0.24,
    dispersion: 0,
    precio: 90,
    municionMax: 0,
    sonido: 'golpe',
  },
  bate: {
    dosManos: true,
    clave: 'bate',
    nombre: 'Bate',
    cuerpo: true,
    alcance: 34,
    dano: 26,
    cadencia: 0.55,
    dispersion: 0,
    precio: 120,
    municionMax: 0,
    sonido: 'golpe',
  },
  pistola: {
    dosManos: false,
    clave: 'pistola',
    nombre: 'Pistola',
    cuerpo: false,
    alcance: 300,
    dano: 24,
    cadencia: 0.3,
    dispersion: 3.5,
    balasPorDisparo: 1,
    precio: 900,
    municionMax: 120,
    municionPorCompra: 20,
    precioMunicion: 30,
    sonido: 'pistola',
    ruido: 620,          // a que distancia lo oyen (y se asustan)
  },
  escopeta: {
    dosManos: true,
    clave: 'escopeta',
    nombre: 'Escopeta',
    cuerpo: false,
    alcance: 165,
    dano: 18,            // por perdigon; de cerca entran casi todos
    cadencia: 0.95,
    dispersion: 11,
    balasPorDisparo: 5,
    precio: 2400,
    municionMax: 40,
    municionPorCompra: 10,
    precioMunicion: 60,
    sonido: 'escopeta',
    ruido: 800,
  },
  // El subfusil: rafaga cerrada y cadencia altisima, pero a media distancia
  // y sin apenas puntaria. Es el escalon entre la escopeta (solo de cerca) y
  // el rifle (preciso y de largo alcance): de cerca es una sierra, de lejos
  // no da ni una. El sonido reusa la muestra del rifle, que suena parecido.
  subfusil: {
    dosManos: true,
    clave: 'subfusil',
    nombre: 'Subfusil',
    cuerpo: false,
    alcance: 380,
    dano: 15,
    cadencia: 0.09,
    dispersion: 8,
    balasPorDisparo: 1,
    precio: 3200,
    municionMax: 280,
    municionPorCompra: 40,
    precioMunicion: 65,
    sonido: 'rifle',
    ruido: 850,
  },
  // El rifle: la de las broncas gordas. Llega el doble que la pistola, va
  // casi al doble de rapido y el cargador es grande, pero moverse la
  // descoloca mucho mas y las balas cuestan un dineral.
  rifle: {
    dosManos: true,
    clave: 'rifle',
    nombre: 'Rifle de asalto',
    cuerpo: false,
    alcance: 560,
    dano: 22,
    cadencia: 0.14,
    dispersion: 5.5,
    balasPorDisparo: 1,
    precio: 4200,
    municionMax: 210,
    municionPorCompra: 30,
    precioMunicion: 95,
    sonido: 'rifle',
    ruido: 900,
  },
  // El sniper: de una punta de la calle a la otra, sin desvio ninguno, pero
  // dos segundos entre tiro y tiro. De cerca es un ladrillo.
  sniper: {
    dosManos: true,
    clave: 'sniper',
    nombre: 'Rifle de mira',
    cuerpo: false,
    alcance: 1100,
    dano: 95,
    cadencia: 1.9,
    dispersion: 0.6,
    balasPorDisparo: 1,
    precio: 9000,
    municionMax: 30,
    municionPorCompra: 5,
    precioMunicion: 220,
    sonido: 'sniper',
    ruido: 1300,
  },
};

// El orden en que se cambia con TAB: de menos a mas, como se consiguen.
export const ORDEN_ARMAS = ['puno', 'americano', 'cuchillo', 'bate', 'pistola', 'escopeta', 'subfusil', 'rifle', 'sniper'];

// Cuanto aguanta cada uno antes de caer. El jugador tiene su propia vida.
export const VIDA = {
  peaton: 60,
  pandillero: 70,
  policia: 110,
};

export const COMBATE = {
  // cono por delante donde se busca objetivo, en radianes a cada lado
  conoFijado: Math.PI / 3,
  // si no hay nadie delante, se mira alrededor pero mas cerca
  alcanceCortoAlrededor: 90,
  // la punteria del personaje quita hasta este porcentaje de dispersion
  mejoraPorPunteria: 0.6,
  // moverse empeora la punteria
  penalizacionEnMovimiento: 1.8,
  // el musculo suma a los golpes de cerca
  danoExtraPorMusculo: 0.5,
  // la chapa aguanta mas que una persona: un puñetazo o un bate abollan,
  // no destrozan, un coche entero
  danoAVehiculoPorGolpe: 0.4,
  // una bala si que entra de verdad en la chapa y el cristal, mucho mas
  // que un golpe cuerpo a cuerpo (y con el alcance real del arma: un
  // rifle o un sniper pueden dar a un coche desde lejos, un puño no)
  danoVehiculoPorDisparo: 0.8,
  // EL COMBO A PUÑOS: cada golpe seguido sin fallar suma un 8% de daño,
  // hasta el quinto golpe (+32%); pasado este tiempo sin pegar otra vez,
  // se corta solo.
  comboBonusPorGolpe: 0.08,
  ventanaCombo: 1.1,
  // LA SERIE: derecha, izquierda y REMATE. El tercero seguido pega mas, echa
  // atras al otro y tarda un poco mas en recogerse.
  // un golpe pulsado antes de tiempo espera esto como mucho (segundos)
  guardarGolpe: 0.3,
  remateDano: 1.6,
  remateEmpuje: 16,
  remateEspera: 1.5,
};

// HABILIDAD POR ARMA. Cada arma de fuego tiene su propio nivel (0-100) que
// sube al acertar con ELLA y en el campo de tiro de la armeria. Al subir de
// nivel esa arma, y solo esa, dispara mas junta y mas rapido. La punteria
// general del personaje sigue ahi y se suma.
export const HABILIDAD = {
  porAcierto: 0.25,          // lo que sube al dar a alguien o a un coche
  nombres: ['Novato', 'Curtido', 'Experto'],
  // niveles en 34 y 67; a 100 tienes el maximo de las dos mejoras
  mejoraDispersion: 0.45,    // hasta un 45% menos de desvio
  mejoraCadencia: 0.2,       // hasta un 20% menos entre disparo y disparo
};

export function nivelHabilidad(valor) {
  return valor >= 67 ? 2 : valor >= 34 ? 1 : 0;
}

export function factorDispersion(valor) {
  return 1 - HABILIDAD.mejoraDispersion * (valor / 100);
}

export function factorCadencia(valor) {
  return 1 - HABILIDAD.mejoraCadencia * (valor / 100);
}
