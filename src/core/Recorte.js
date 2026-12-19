// SOLO SE DIBUJA LO QUE SE VE. Phaser pinta todos los objetos de la ciudad aunque
// esten a tres barrios: 874 dibujadas por cuadro con una treintena en pantalla, y en
// el movil eso era bajar a 30 fps. Aqui se saltan los que caen fuera de la camara.
//
// Se usa `cameraFilter` y no `visible`: `visible` lo manejan los sistemas del juego
// (farola rota, marcador apagado...) y no hay que pisarselo.
const MARGEN = 260;        // de sobra para lo que se mueve entre un repaso y otro
const CADA = 8;            // cuadros entre repasos
const TIPOS = new Set(['Image', 'Sprite', 'Text', 'Arc', 'Rectangle', 'Ellipse', 'Triangle', 'Star', 'Polygon', 'TileSprite', 'BitmapText']);

export function montarRecorte(scene) {
  const cam = scene.cameras.main;
  const bit = cam.id;
  let n = 0;
  let cx = Infinity;
  let cy = Infinity;

  const repasa = (lista, x0, y0, x1, y1) => {
    for (let i = 0; i < lista.length; i++) {
      const o = lista[i];
      if (o.type === 'Layer') {
        if (o.visible) repasa(o.list, x0, y0, x1, y1);
        continue;
      }
      if (!o.visible || !TIPOS.has(o.type) || o.scrollFactorX !== 1 || o.scrollFactorY !== 1) continue;
      // el punto de apoyo puede estar en cualquier sitio y estar girado: se cuenta el tamaño entero
      const r = Math.abs(o.displayWidth) + Math.abs(o.displayHeight);
      if (o.x + r < x0 || o.x - r > x1 || o.y + r < y0 || o.y - r > y1) o.cameraFilter |= bit;
      else o.cameraFilter &= ~bit;
    }
  };

  scene.events.on('postupdate', () => {
    const w = cam.width / cam.zoom;
    const h = cam.height / cam.zoom;
    const x = cam.scrollX + cam.width / 2;
    const y = cam.scrollY + cam.height / 2;
    // salto de camara (reaparecer, entrar en un sitio): se repasa en el acto
    if (++n % CADA && Math.abs(x - cx) + Math.abs(y - cy) < MARGEN / 2) return;
    cx = x;
    cy = y;
    repasa(scene.children.list, x - w / 2 - MARGEN, y - h / 2 - MARGEN, x + w / 2 + MARGEN, y + h / 2 + MARGEN);
  });
}
