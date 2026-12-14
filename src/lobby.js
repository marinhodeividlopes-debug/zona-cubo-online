import './site.css';
import { fetchSession, rpc, signOut, goLogin } from './supabase.js';
import { Presenca } from './room.js';
import { $, $$, esc, avatarStyle, initials, busy, toast } from './ui.js';
import { MODES } from './config.js';
import { installRotationGate, setupFullscreenButton } from './rotacao.js';

installRotationGate();
setupFullscreenButton($('#fullscreen-btn'));

let session = null;
let presence = null;
let mode = 'surv';
let rankMode = 'surv';
let map = 'cidade';

function renderUser() {
  $('#me-name').textContent = session.player.username;
  const av = $('#me-avatar');
  av.textContent = initials(session.player.username);
  av.setAttribute('style', avatarStyle(session.player.id));
}

function setMode(next) {
  mode = next;
  $$('#modes .mode').forEach((el) => {
    const on = el.dataset.mode === mode;
    el.classList.toggle('on', on);
    el.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  try { localStorage.setItem('zc_mode', mode); } catch { /* ignora */ }
}

function renderRoom() {
  const room = session?.room;
  const card = $('#room-now');
  if (!room) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  $('#room-code').textContent = room.code;
  $('#room-mode').textContent = `Modo: ${MODES[room.mode]?.nome || room.mode}`;
  $('#room-status').textContent = room.status === 'playing' ? 'partida em andamento' : 'aguardando jogadores';
  $('#room-resume').href = `/game.html?sala=${room.code}`;
}

function renderOnline(list) {
  $('#live-n').textContent = `${list.length} online`;
  $('#online-n').textContent = `${list.length} jogador${list.length === 1 ? '' : 'es'} na tela`;
  const box = $('#online');
  if (!list.length) {
    box.innerHTML = '<p class="empty">Ninguém por aqui ainda.</p>';
    return;
  }
  const shown = list.slice(0, 10);
  box.innerHTML = shown
    .map((p) => `<span class="pill"><span class="d"></span>${esc(p.nome)}</span>`)
    .join('') + (list.length > shown.length ? `<span class="pill">+${list.length - shown.length}</span>` : '');
}

async function loadRank(next) {
  rankMode = next || rankMode;
  $$('#rank-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.mode === rankMode));
  const box = $('#rank');
  const res = await rpc('fl_leaderboard', { p_mode: rankMode, p_limit: 8 });
  const rows = Array.isArray(res) ? res : [];
  if (!rows.length) {
    box.innerHTML = `<p class="empty">Nenhuma partida de ${MODES[rankMode].nome.toLowerCase()} registrada ainda. Seja o primeiro.</p>`;
    return;
  }
  box.innerHTML = rows
    .map((r, i) => {
      const mine = r.username === session?.player.username;
      return `<div class="rank-row">
        <span class="pos ${i < 3 ? 'top' : ''}">${i + 1}</span>
        <span class="who">${esc(r.username)}${mine ? ' <span style="color:var(--orange-2)">· você</span>' : ''}</span>
        <span class="sc">${Number(r.score).toLocaleString('pt-BR')}</span>
      </div>`;
    })
    .join('');
}

async function createRoom() {
  const btn = $('#create');
  try { localStorage.setItem('zc_map', map); } catch { /* ignora */ }
  busy(btn, true, 'Criando sala...');
  const res = await rpc('fl_create_room', { p_token: session.token, p_mode: mode });
  busy(btn, false);
  if (!res?.ok) {
    toast(res?.error || 'Não foi possível criar a sala.', 'err');
    return;
  }
  location.href = `/game.html?sala=${res.room.code}`;
}

async function joinRoom(rawCode) {
  const code = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const msg = $('#join-msg');
  msg.textContent = '';
  if (code.length !== 5) {
    msg.textContent = 'Digite o código de 5 caracteres.';
    return;
  }
  const btn = $('#join');
  busy(btn, true, 'Entrando...');
  const res = await rpc('fl_join_room', { p_token: session.token, p_code: code });
  busy(btn, false);
  if (!res?.ok) {
    msg.textContent = res?.error || 'Sala não encontrada.';
    return;
  }
  location.href = `/game.html?sala=${res.room.code}`;
}

async function leaveRoom() {
  const code = session.room?.code;
  const res = await rpc('fl_leave_room', { p_token: session.token, p_code: code });
  if (!res?.ok) {
    toast(res?.error || 'Não deu para sair agora.', 'err');
    return;
  }
  session.room = null;
  renderRoom();
  toast('Sala fechada.');
}

function wire() {
  $$('#modes .mode').forEach((el) => {
    el.addEventListener('click', () => setMode(el.dataset.mode));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setMode(el.dataset.mode);
      }
    });
  });

  $$('#maps .mode').forEach((el) => {
    el.addEventListener('click', () => {
      map = el.dataset.map;
      $$('#maps .mode').forEach((item) => {
        const on = item.dataset.map === map;
        item.classList.toggle('on', on);
        item.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      try { localStorage.setItem('zc_map', map); } catch { /* ignora */ }
    });
  });

  $('#create').addEventListener('click', createRoom);
  $('#join').addEventListener('click', () => joinRoom($('#join-code').value));

  const codeInput = $('#join-code');
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  });
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinRoom(codeInput.value);
  });

  $$('#rank-tabs button').forEach((b) => b.addEventListener('click', () => loadRank(b.dataset.mode)));

  $('#room-leave').addEventListener('click', leaveRoom);

  $('#logout').addEventListener('click', async () => {
    await presence?.leave();
    await signOut();
    location.href = '/';
  });
}

async function deepLink() {
  const code = (new URLSearchParams(location.search).get('sala') || '').toUpperCase().slice(0, 5);
  if (!/^[A-Z0-9]{5}$/.test(code)) return;
  $('#join-code').value = code;
  $('#join-msg').textContent = `Entrando na sala ${code}...`;
  await joinRoom(code);
}

(async function init() {
  session = await fetchSession();
  if (!session) {
    goLogin(`/lobby.html${location.search}`);
    return;
  }
  try { mode = localStorage.getItem('zc_mode') || 'surv'; } catch { /* ignora */ }
  if (!MODES[mode]) mode = 'surv';
  try { map = localStorage.getItem('zc_map') || 'cidade'; } catch { /* ignora */ }
  if (!['cidade', 'patio'].includes(map)) map = 'cidade';

  renderUser();
  renderRoom();
  setMode(mode);
  $$('#maps .mode').forEach((el) => {
    const on = el.dataset.map === map;
    el.classList.toggle('on', on);
    el.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  wire();
  loadRank('surv');

  presence = new Presenca('fl:lobby', session.player, renderOnline);
  presence.join();

  deepLink();
})();
