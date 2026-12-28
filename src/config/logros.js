// LOGROS: metas pequeñas y grandes, con su premio.
const n = (o) => Object.keys(o || {}).length;
const misiones = (s) => n(s.flags.misiones);
const st = (s, k) => s.stats[k] || 0;
const tiene = (s, tipo) => s.propiedadesDe(tipo).length;
const l = (id, nombre, premio, cumple) => ({ id, nombre, premio, cumple });

export const LOGROS = [
  l('mision1', 'Ya eres de aquí', 100, (s) => misiones(s) >= 1),
  l('mision10', 'Te conocen en el barrio', 300, (s) => misiones(s) >= 10),
  l('mision30', 'Media ciudad te debe algo', 800, (s) => misiones(s) >= 30),
  l('mision60', 'Santa Perdida es tuya', 3000, (s) => misiones(s) >= 60),
  l('reparto1', 'Primer paquete', 50, (s) => st(s, 'deliveries') >= 1),
  l('reparto10', 'Mensajero de fiar', 200, (s) => st(s, 'deliveries') >= 10),
  l('reparto50', 'El rey del reparto', 800, (s) => st(s, 'deliveries') >= 50),
  l('gana10k', 'Diez mil en el bolsillo', 300, (s) => st(s, 'earned') >= 10000),
  l('gana50k', 'Dinero de verdad', 1000, (s) => st(s, 'earned') >= 50000),
  l('piso1', 'Techo propio', 200, (s) => tiene(s, 'piso') >= 1),
  l('piso4', 'Casero', 800, (s) => tiene(s, 'piso') >= 4),
  l('negocio1', 'Empresario', 300, (s) => tiene(s, 'negocio') >= 1),
  l('negocio4', 'Magnate', 1200, (s) => tiene(s, 'negocio') >= 4),
  l('salto1', 'Sin manos', 100, (s) => n(s.flags.saltos) >= 1),
  l('salto5', 'Piloto', 400, (s) => n(s.flags.saltos) >= 5),
  l('combo5', 'Al volante, un artista', 250, (s) => !!s.flags.comboMaximo),
  l('medalla5', 'Coleccionista', 200, (s) => n(s.medallasRecogidas) >= 5),
  l('medalla20', 'Ojo de halcón', 700, (s) => n(s.medallasRecogidas) >= 20),
  l('terri1', 'Este barrio es mío', 500, (s) => n(s.flags.territorios) >= 1),
  l('terri3', 'Toda la calle', 2000, (s) => n(s.flags.territorios) >= 3),
  l('km', 'Quema rueda', 300, (s) => st(s, 'metersDriven') >= 50000),
  l('chapa', 'Chapista de guardia', 150, (s) => st(s, 'crashes') >= 50),
  l('casino', 'La banca pierde', 250, (s) => st(s, 'ganadoCasino') >= 1000),
  l('robo', 'Dedos largos', 250, (s) => st(s, 'robos') >= 1),
  l('racha7', 'Fiel a la ciudad', 700, (s) => (s.flags.racha?.dias || 0) >= 7),
];
