// Los dibujos de la vegetacion, hechos por codigo una vez y reutilizados.
export function dibujosVerdes(scene) {
  const hacer = (clave, w, h, pintar) => {
    if (scene.textures.exists(clave)) return;
    const t = scene.textures.createCanvas(clave, w, h);
    pintar(t.getContext());
    t.refresh();
  };
  const circulo = (c, color, x, y, r) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const caja = (c, color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const sombra = 'rgba(5,6,10,0.38)';

  hacer('veg-arbol', 48, 50, (c) => {
    circulo(c, sombra, 28, 29, 19);
    circulo(c, '#27402a', 22, 22, 19);
    circulo(c, '#33533a', 17, 18, 12);
    circulo(c, '#4a6e42', 27, 15, 9);
    circulo(c, '#5c8250', 15, 14, 5);
  });
  hacer('veg-arbusto', 30, 28, (c) => {
    circulo(c, sombra, 17, 17, 10);
    circulo(c, '#2e4a2e', 11, 14, 9);
    circulo(c, '#3c5c36', 18, 11, 9);
    circulo(c, '#4d7042', 14, 9, 5);
  });
  hacer('veg-flores', 36, 30, (c) => {
    const flores = [['#e8b54a', 7, 9], ['#d9584a', 17, 6], ['#f2efe6', 27, 12], ['#b48ae0', 12, 21], ['#e8b54a', 24, 23], ['#f2efe6', 4, 19], ['#d9584a', 31, 20]];
    for (const [color, x, y] of flores) {
      circulo(c, '#3c5c36', x + 1, y + 2, 4);
      circulo(c, color, x, y, 2.6);
      circulo(c, '#5a3f22', x, y, 0.9);
    }
  });
  hacer('veg-roca', 28, 22, (c) => {
    circulo(c, sombra, 16, 14, 8);
    circulo(c, '#5d5a55', 11, 11, 8);
    circulo(c, '#77736b', 9, 9, 4.5);
    circulo(c, '#56534e', 20, 13, 5);
  });
  hacer('veg-mesa', 46, 46, (c) => {
    caja(c, sombra, 12, 12, 30, 30);
    caja(c, '#5a4634', 9, 2, 26, 7);
    caja(c, '#5a4634', 9, 33, 26, 7);
    caja(c, '#7a5f43', 6, 12, 32, 18);
    caja(c, '#8d7052', 6, 12, 32, 3);
    circulo(c, '#d9584a', 16, 21, 3);
    circulo(c, '#f2efe6', 28, 21, 3.5);
  });
  hacer('veg-piscina', 62, 46, (c) => {
    caja(c, '#8d8a80', 0, 0, 62, 46);
    caja(c, '#b9b5a8', 2, 2, 58, 42);
    caja(c, '#2a7fa8', 7, 7, 48, 32);
    caja(c, '#46a6c9', 7, 7, 48, 6);
    for (const [x, y] of [[14, 20], [30, 28], [40, 18]]) caja(c, 'rgba(255,255,255,0.45)', x, y, 10, 2);
  });
  hacer('veg-sombrilla', 52, 46, (c) => {
    caja(c, '#c9d8dc', 30, 24, 20, 12);
    circulo(c, sombra, 25, 26, 18);
    const colores = ['#d9584a', '#f2efe6'];
    for (let i = 0; i < 8; i++) {
      c.fillStyle = colores[i % 2];
      c.beginPath(); c.moveTo(20, 20); c.arc(20, 20, 18, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4); c.fill();
    }
    circulo(c, '#3a3f45', 20, 20, 2.5);
  });
}
