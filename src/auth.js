import './site.css';
import { fetchSession, saveSession, rpc, signOut } from './supabase.js';
import { Presenca } from './room.js';
import { $, avatarStyle, initials, busy } from './ui.js';
import { installRotationGate, setupFullscreenButton } from './rotacao.js';

installRotationGate();
setupFullscreenButton($('#fullscreen-btn'));

const params = new URLSearchParams(location.search);
const salaParam = (params.get('sala') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const rawNext = params.get('next') || '';
const nextUrl = rawNext.startsWith('/') ? rawNext : '/lobby.html';

let mode = 'login';

const formWrap = $('#auth-form-wrap');
const loggedWrap = $('#auth-logged');
const title = $('#auth-title');
const sub = $('#auth-sub');
const msg = $('#auth-msg');
const btn = $('#auth-submit');
const confirmField = $('#confirm-field');
const inputUser = $('#u');
const inputPass = $('#p');
const inputPass2 = $('#p2');
const foot = $('#auth-foot');

function setMode(next) {
  mode = next;
  const isLogin = mode === 'login';
  document.querySelectorAll('.tabs button').forEach((b) => {
    b.classList.toggle('on', b.dataset.tab === mode);
  });
  title.textContent = isLogin ? 'Bem-vindo de volta' : 'Crie seu jogador';
  sub.textContent = isLogin
    ? 'Use o mesmo nome de jogador que você criou.'
    : 'Só o nome e a senha. Sem e-mail, sem confirmação.';
  btn.textContent = isLogin ? 'Entrar na arena' : 'Criar conta e jogar';
  confirmField.hidden = isLogin;
  inputPass.autocomplete = isLogin ? 'current-password' : 'new-password';
  foot.innerHTML = isLogin
    ? 'Ainda não tem conta? <a href="#" id="switch">Criar agora</a>'
    : 'Já tem conta? <a href="#" id="switch">Entrar</a>';
  foot.querySelector('#switch').addEventListener('click', (e) => {
    e.preventDefault();
    setMode(isLogin ? 'signup' : 'login');
    inputUser.focus();
  });
  msg.textContent = '';
  msg.classList.remove('ok');
}

function fail(text) {
  msg.textContent = text;
  msg.classList.remove('ok');
}

document.querySelectorAll('.tabs button').forEach((b) => {
  b.addEventListener('click', () => setMode(b.dataset.tab));
});
foot.querySelector('#switch')?.addEventListener('click', (e) => {
  e.preventDefault();
  setMode('signup');
});

inputUser.addEventListener('input', () => {
  inputUser.value = inputUser.value.replace(/[^A-Za-z0-9_]/g, '');
});

async function submit(e) {
  e.preventDefault();
  const username = inputUser.value.trim();
  const password = inputPass.value;

  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
    return fail('O nome precisa ter de 3 a 16 caracteres (letras, números ou _).');
  }
  if (password.length < 6) {
    return fail('A senha precisa ter pelo menos 6 caracteres.');
  }
  if (mode === 'signup' && password !== inputPass2.value) {
    return fail('As duas senhas não são iguais.');
  }

  busy(btn, true, mode === 'login' ? 'Entrando...' : 'Criando...');
  const res = await rpc(mode === 'login' ? 'fl_login' : 'fl_register', {
    p_username: username,
    p_password: password,
  });
  busy(btn, false);

  if (!res?.ok) {
    fail(res?.error || 'Não deu certo. Tente de novo.');
    return;
  }

  saveSession(res.token, res.player);
  msg.classList.add('ok');
  msg.textContent = 'Tudo certo! Abrindo o lobby...';
  const target = salaParam ? `/lobby.html?sala=${salaParam}` : nextUrl;
  location.href = target;
}

$('#form-auth').addEventListener('submit', submit);

// ---------------------------------------------------------------- sessao atual
let presence = null;

function showLogged(session) {
  formWrap.hidden = true;
  loggedWrap.hidden = false;
  $('#me-name').textContent = session.player.username;
  const av = $('#me-avatar');
  av.textContent = initials(session.player.username);
  av.setAttribute('style', avatarStyle(session.player.id));
  const cta = $('#top-cta');
  cta.textContent = 'Lobby';
  cta.href = '/lobby.html';

  presence = new Presenca('fl:lobby', session.player, (list) => {
    $('#live-n').textContent = `${list.length} online`;
  });
  presence.join();
}

$('#logout').addEventListener('click', async () => {
  await signOut();
  await presence?.leave();
  location.reload();
});

(async function init() {
  setMode('login');
  if (salaParam) {
    sub.textContent = `Entre para cair na sala ${salaParam}.`;
  }
  const session = await fetchSession();
  if (session) {
    showLogged(session);
    return;
  }
  inputUser.focus();
})();
