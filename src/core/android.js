// Solo dentro de la app de Android (Capacitor). El boton ATRAS hace lo que
// ESC: cierra la pantalla abierta o abre la pausa. En el menu, sale.
export function engancharAndroid(game) {
  const app = window.Capacitor?.Plugins?.App;
  if (!app) return;
  const tecla = (tipo) => window.dispatchEvent(new KeyboardEvent(tipo, {
    key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true,
  }));
  app.addListener('backButton', () => {
    if (game.scene.isActive('MenuScene')) { app.exitApp(); return; }
    tecla('keydown');
    setTimeout(() => tecla('keyup'), 80);
  });
}
