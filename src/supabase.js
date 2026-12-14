import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  realtime: { params: { eventsPerSecond: 30 } },
});

const TOKEN_KEY = 'zc.token';
const PLAYER_KEY = 'zc.player';

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}

export function getCachedPlayer() {
  try { return JSON.parse(localStorage.getItem(PLAYER_KEY) || 'null'); } catch { return null; }
}

export function saveSession(token, player) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(PLAYER_KEY, JSON.stringify(player));
  } catch { /* modo privado */ }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PLAYER_KEY);
  } catch { /* ignora */ }
}

/** Chama uma funcao RPC e normaliza o retorno. */
export async function rpc(name, args = {}) {
  try {
    const { data, error } = await sb.rpc(name, args);
    if (error) {
      console.error('[rpc]', name, error);
      return { ok: false, error: 'O servidor não respondeu. Tente de novo em instantes.', network: true };
    }
    return data;
  } catch (err) {
    console.error('[rpc]', name, err);
    return { ok: false, error: 'Sem conexão com o servidor. Verifique sua internet.', network: true };
  }
}

/** Valida o token salvo e devolve jogador + sala atual (ou null). */
export async function fetchSession() {
  const token = getToken();
  if (!token) return null;
  const res = await rpc('fl_me', { p_token: token });
  if (!res || res.network) {
    const cached = getCachedPlayer();
    return cached ? { token, player: cached, room: null, offline: true } : null;
  }
  if (!res.ok) {
    clearSession();
    return null;
  }
  saveSession(token, res.player);
  return { token, player: res.player, room: res.room || null };
}

export async function signOut() {
  const token = getToken();
  if (token) await rpc('fl_logout', { p_token: token });
  clearSession();
}

/** Redireciona para o login guardando o destino. */
export function goLogin(next) {
  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  location.replace(`/${q}`);
}
