// COMO SE VEN los controles del movil (ver Tactil.js). `--u` es la unidad:
// un 1% del lado corto del telefono, con tope para que en una tableta los
// botones no crezcan sin fin (el pulgar es el mismo).

export const CSS_TACTIL = `
#tactil { position: fixed; inset: 0; z-index: 20; pointer-events: none; touch-action: none;
  --izq: env(safe-area-inset-left, 0px); --der: env(safe-area-inset-right, 0px); --aba: env(safe-area-inset-bottom, 0px);
  font-family: Bungee, Anton, Impact, sans-serif; -webkit-user-select: none; user-select: none;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
#tactil * { touch-action: none; }
#tactil .zona { position: absolute; left: 0; bottom: 0; width: 46%; height: 62%; pointer-events: auto; }
#tactil .base { position: absolute; width: calc(34*var(--u)); height: calc(34*var(--u)); margin: calc(-17*var(--u)) 0 0 calc(-17*var(--u));
  border-radius: 50%; background: rgba(5,6,10,.30); border: 2px solid rgba(242,239,230,.45); }
#tactil .base.corre { border-color: #e8b54a; box-shadow: 0 0 0 3px rgba(232,181,74,.35); }
#tactil .pomo { position: absolute; left: 50%; top: 50%; width: 44%; height: 44%; margin: -22% 0 0 -22%;
  border-radius: 50%; background: rgba(242,239,230,.55); border: 2px solid rgba(5,6,10,.5); }
#tactil .volante { position: absolute; width: calc(50*var(--u)); height: calc(25*var(--u)); margin: calc(-12.5*var(--u)) 0 0 calc(-25*var(--u)); display: flex; gap: calc(2*var(--u)); }
#tactil .volante i { flex: 1; border-radius: calc(5*var(--u)); background: rgba(5,6,10,.42); border: 2px solid rgba(242,239,230,.45); display: grid; place-items: center; }
#tactil .volante i.on { background: rgba(232,181,74,.6); border-color: #e8b54a; }
#tactil .volante svg { width: calc(10*var(--u)); fill: #f2efe6; }
#tactil button { position: absolute; pointer-events: auto; padding: 0; margin: 0; color: #f2efe6; font: inherit;
  background: rgba(5,6,10,.46); border: 2px solid rgba(242,239,230,.45); border-radius: 50%;
  display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1;
  text-shadow: 0 0 3px #05060a, 0 1px 2px #05060a; outline: none; }
#tactil button span { font-size: max(10px, calc(3.3*var(--u))); letter-spacing: .02em; white-space: nowrap; }
#tactil button img { width: 56%; height: 56%; object-fit: contain; }
#tactil button svg { width: 42%; fill: currentColor; }
#tactil button.gas { background: rgba(60,120,64,.5); }
#tactil button.freno { background: rgba(140,44,38,.5); }
#tactil button.vivo { border-color: #e8b54a; color: #ffd98a; box-shadow: 0 0 0 3px rgba(232,181,74,.28); }
#tactil button.on { background: rgba(232,181,74,.62); border-color: #ffe3a0; color: #fff; }
#tactil .s-a { width: calc(25*var(--u)); height: calc(25*var(--u)); right: calc(5*var(--u) + var(--der)); bottom: calc(7*var(--u) + var(--aba)); }
#tactil .s-a span { font-size: max(11px, calc(3.9*var(--u))); }
#tactil .s-b { width: calc(19*var(--u)); height: calc(19*var(--u)); right: calc(34*var(--u) + var(--der)); bottom: calc(5*var(--u) + var(--aba)); }
#tactil .s-c { width: calc(16*var(--u)); height: calc(16*var(--u)); right: calc(29*var(--u) + var(--der)); bottom: calc(28*var(--u) + var(--aba)); }
#tactil .s-d { width: calc(16*var(--u)); height: calc(16*var(--u)); right: calc(8*var(--u) + var(--der)); bottom: calc(36*var(--u) + var(--aba)); }
#tactil .s-e { width: calc(16*var(--u)); height: calc(16*var(--u)); right: calc(56*var(--u) + var(--der)); bottom: calc(6*var(--u) + var(--aba)); }
#tactil .s-izq { width: calc(19*var(--u)); height: calc(19*var(--u)); left: calc(24*var(--u) + var(--izq)); bottom: calc(40*var(--u) + var(--aba)); }
#tactil .s-pulgar { width: calc(25*var(--u)); height: calc(25*var(--u)); left: calc(7*var(--u) + var(--izq)); bottom: calc(7*var(--u) + var(--aba)); }
#tactil .fila, #tactil .arriba, #tactil .lado { position: absolute; display: flex; gap: calc(2.4*var(--u)); pointer-events: none; }
#tactil .fila { left: 0; right: 0; bottom: calc(3*var(--u) + var(--aba)); justify-content: center; }
#tactil .arriba { right: calc(2*var(--u) + var(--der)); top: calc(2*var(--u) + env(safe-area-inset-top, 0px)); flex-direction: column; align-items: flex-end; }
#tactil .lado { right: calc(2*var(--u) + var(--der)); top: 24%; bottom: 4%; flex-direction: column; align-items: stretch; justify-content: center; }
#tactil .fila button, #tactil .arriba button, #tactil .lado button, #tactil .menu button { position: static; border-radius: calc(2.4*var(--u)); min-width: 48px; height: max(44px, calc(12*var(--u))); padding: 0 calc(4*var(--u)); background: rgba(13,16,20,.86); }
#tactil .fila button span, #tactil .lado button span, #tactil .menu button span { font-size: max(13px, calc(4.6*var(--u))); }
#tactil .arriba button span { font-size: max(12px, calc(4.2*var(--u))); }
#tactil .fila button svg, #tactil .lado button svg { width: calc(5.5*var(--u)); }
#tactil .fila button.vivo, #tactil .lado button.vivo { background: #e8b54a; color: #16191d; text-shadow: none; }
#tactil .fila button.on, #tactil .lado button.on, #tactil .arriba button.on { background: #ffe3a0; color: #16191d; text-shadow: none; }
#tactil .arriba.franja { flex-direction: row; top: calc(1.5*var(--u) + env(safe-area-inset-top, 0px)); }
#tactil .arriba.corrido:has(.cuadrado) { flex-direction: row; right: var(--corrido); }
#tactil .arriba button.cuadrado { width: max(44px, calc(12*var(--u))); padding: 0; background: rgba(5,6,10,.5); }
#tactil .arriba button.cuadrado span { font-size: max(16px, calc(5.4*var(--u))); }
#tactil .menu { position: absolute; z-index: 5; inset: 0; pointer-events: auto; background: rgba(5,6,10,.66); display: none; place-content: center; grid-template-columns: repeat(2, minmax(34vw, auto)); gap: calc(3*var(--u)); }
#tactil .menu.abierto { display: grid; }
#tactil .menu button { height: max(48px, calc(15*var(--u))); }
#girar { position: fixed; inset: 0; z-index: 40; background: #07080a; color: #e8b54a; display: none;
  place-content: center; justify-items: center; gap: 46px; text-align: center; padding: 0 24px;
  font-family: Bungee, Anton, Impact, sans-serif; font-size: 30px; }
#girar.si { display: grid; }
#girar i { width: 64px; height: 112px; border: 5px solid #e8b54a; border-radius: 12px; animation: girar 2.2s ease-in-out infinite; }
@keyframes girar { 0%, 25% { transform: rotate(0); } 60%, 100% { transform: rotate(-90deg); } }
`;
