// Controle de orientação e tela cheia do Zona Cubo.

const coarse =
  window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const CSS = `
#gir{position:fixed;inset:0;z-index:9999;display:none;flex-direction:column;align-items:center;
  justify-content:center;gap:16px;text-align:center;padding:24px;box-sizing:border-box;
  background:radial-gradient(circle at 50% 38%,#20374a,#0b141b 72%);color:#eaf2f7;
  font-family:'Chakra Petch',Inter,system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}
#gir.on{display:flex}
#gir .ph{width:62px;height:104px;border:3px solid #ffb36b;border-radius:12px;position:relative;
  animation:girar 2.4s ease-in-out infinite;box-shadow:0 0 30px #ff6b3540}
#gir .ph::after{content:"";position:absolute;left:50%;bottom:7px;width:18px;height:3px;margin-left:-9px;
  border-radius:2px;background:#ffb36b}
@keyframes girar{0%,25%{transform:rotate(0)}65%,100%{transform:rotate(-90deg)}}
#gir h2{margin:0;font-size:23px;letter-spacing:.02em;text-transform:uppercase}
#gir p{margin:0;max-width:340px;line-height:1.45;color:#9fb6c6;
  font:400 14.5px Inter,system-ui,sans-serif}
#gir button{font:700 15px 'Chakra Petch',system-ui;padding:13px 24px;border:0;border-radius:10px;
  background:linear-gradient(135deg,#ffa24d,#ff4f1d);color:#fff;box-shadow:0 10px 26px #ff5a1f45}
#gir button:active{transform:translateY(1px)}
#gir .portrait-test{background:#26394a;border:1px solid #ffffff33;font-size:13px}
#gir small{color:#7f97a6;font:400 12px Inter,system-ui,sans-serif;max-width:300px;min-height:16px}
.fullscreen-btn{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
.fullscreen-btn .fs-icon{font-size:17px;line-height:1}
#game-fs{position:fixed;right:14px;top:56px;z-index:7;padding:9px 13px;border:1px solid #ffffff40;border-radius:9px;
  background:#14202bd9;color:#fff;font:700 13px Inter,system-ui,sans-serif;box-shadow:0 5px 18px #0006}
#game-fs:hover{background:#ff6b35}
@media (max-width:520px){#game-fs{right:10px;top:52px;font-size:12px;padding:8px 10px}}
`;

let overlay = null;
let note = null;
let portraitTest = false;

export function portrait() {
  return window.innerHeight > window.innerWidth;
}

export function isFullscreen() {
  return !!document.fullscreenElement;
}

/** Entra ou sai do modo tela cheia. A chamada precisa partir de um toque/clique. */
export async function toggleFullscreen() {
  try {
    if (isFullscreen()) {
      await document.exitFullscreen?.();
      return false;
    }
    const root = document.documentElement;
    if (!root.requestFullscreen) return false;
    await root.requestFullscreen({ navigationUI: 'hide' });
    return true;
  } catch (e) {
    return isFullscreen();
  }
}

export function fullscreenLabel() {
  return isFullscreen() ? 'Sair da tela cheia' : 'Tela cheia';
}

/** Instala um botão que remove/recoloca a barra do navegador. */
export function setupFullscreenButton(button) {
  if (!button) return;
  button.classList.add('fullscreen-btn');
  const update = () => {
    button.innerHTML = `<span class="fs-icon">${isFullscreen() ? '⛶' : '⛶'}</span>${fullscreenLabel()}`;
    button.setAttribute('aria-label', fullscreenLabel());
    button.setAttribute('title', fullscreenLabel());
  };
  button.addEventListener('click', async () => {
    await toggleFullscreen();
    update();
  });
  document.addEventListener('fullscreenchange', update);
  update();
}

/** Pede tela cheia e trava a orientação. Só funciona a partir de um toque. */
export async function lockLandscape() {
  if (!coarse) return false;
  try {
    if (!isFullscreen() && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch (e) {
    /* alguns navegadores recusam tela cheia: seguimos para a trava */
  }
  try {
    const o = window.screen && window.screen.orientation;
    if (o && o.lock) {
      await o.lock('landscape');
      return true;
    }
  } catch (e) {
    /* iOS/Safari não suporta; o aviso de girar o celular resolve */
  }
  return false;
}

function refresh() {
  if (!overlay) return;
  overlay.classList.toggle('on', coarse && portrait() && !portraitTest);
}

function build() {
  if (overlay) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  overlay = document.createElement('div');
  overlay.id = 'gir';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Gire o celular para a horizontal');
  overlay.innerHTML =
    '<div class="ph"></div>' +
    '<h2>Gire o celular</h2>' +
    '<p>O Zona Cubo é jogado com a tela na horizontal. Vire o aparelho para continuar.</p>' +
    '<button type="button">Jogar na horizontal</button>' +
    '<button type="button" class="portrait-test">Testar mesmo assim em retrato</button>' +
    '<small></small>';
  document.body.append(overlay);
  note = overlay.querySelector('small');

  overlay.querySelector('.portrait-test').addEventListener('click', () => {
    portraitTest = true;
    note.textContent = 'Modo de teste em retrato ativado.';
    refresh();
  });

  overlay.querySelector('button:not(.portrait-test)').addEventListener('click', async () => {
    note.textContent = 'Pedindo tela cheia...';
    const ok = await lockLandscape();
    setTimeout(refresh, 250);
    note.textContent = ok
      ? ''
      : 'Seu navegador não deixa travar a tela. Gire o aparelho para jogar.';
  });
}

/** Instala o aviso de rotação e, opcionalmente, pede tela cheia no primeiro toque. */
export function installRotationGate({ autoLock = false } = {}) {
  build();
  refresh();

  window.addEventListener('resize', refresh);
  window.addEventListener('orientationchange', () => setTimeout(refresh, 250));
  document.addEventListener('fullscreenchange', () => setTimeout(refresh, 150));

  if (autoLock) {
    const first = () => {
      document.removeEventListener('pointerdown', first, true);
      lockLandscape().then(() => setTimeout(refresh, 300));
    };
    document.addEventListener('pointerdown', first, true);
  }

  return { refresh, lockLandscape };
}
