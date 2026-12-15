import { sb } from './supabase.js';

/**
 * Canal de uma sala. Usa Realtime Presence (quem esta na sala) e Broadcast
 * (inicio da partida, posicoes dos jogadores, placar).
 */
export class Sala {
  constructor({ code, me, handlers = {} }) {
    this.code = code;
    this.me = me;
    this.handlers = handlers;
    this.ch = null;
    this.status = 'off';
  }

  get channelName() {
    return `fl:sala:${this.code}`;
  }

  async connect() {
    const ch = sb.channel(this.channelName, {
      config: {
        presence: { key: this.me.id },
        broadcast: { self: false, ack: false },
      },
    });
    this.ch = ch;

    ch
      .on('presence', { event: 'sync' }, () => this.emitPresence())
      .on('presence', { event: 'join' }, () => this.emitPresence())
      .on('presence', { event: 'leave' }, () => this.emitPresence())
      .on('broadcast', { event: 'inicio' }, ({ payload }) => this.handlers.onStart?.(payload || {}))
      .on('broadcast', { event: 'pos' }, ({ payload }) => this.handlers.onPos?.(payload || {}))
      .on('broadcast', { event: 'acerto' }, ({ payload }) => this.handlers.onHit?.(payload || {}))
      .on('broadcast', { event: 'kill' }, ({ payload }) => this.handlers.onKill?.(payload || {}))
      .on('broadcast', { event: 'fim' }, ({ payload }) => this.handlers.onEnd?.(payload || {}))
      .on('broadcast', { event: 'modo' }, ({ payload }) => this.handlers.onMode?.(payload || {}))
      .on('broadcast', { event: 'recado' }, ({ payload }) => this.handlers.onNote?.(payload || {}));

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Tempo esgotado ao entrar na sala')), 15000);
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          try {
            await ch.track({ nome: this.me.username, desde: Date.now() });
          } catch (err) {
            console.warn('[sala] track', err);
          }
          this.status = 'on';
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timer);
          this.status = 'err';
          reject(new Error(status));
        } else if (status === 'CLOSED') {
          this.status = 'closed';
        }
      });
    });

    this.emitPresence();
  }

  presence() {
    if (!this.ch) return [];
    const state = this.ch.presenceState() || {};
    const list = [];
    for (const key of Object.keys(state)) {
      const metas = state[key] || [];
      const meta = metas[metas.length - 1] || {};
      list.push({ id: key, nome: meta.nome || 'Jogador', desde: meta.desde || 0 });
    }
    return list.sort((a, b) => a.desde - b.desde);
  }

  emitPresence() {
    this.handlers.onPresence?.(this.presence());
  }

  send(event, payload) {
    if (!this.ch || this.status !== 'on') return;
    try {
      this.ch.send({ type: 'broadcast', event, payload });
    } catch (err) {
      console.warn('[sala] send', event, err);
    }
  }

  async leave() {
    this.status = 'off';
    if (!this.ch) return;
    const ch = this.ch;
    this.ch = null;
    try { await ch.untrack(); } catch { /* ignora */ }
    try { await sb.removeChannel(ch); } catch { /* ignora */ }
  }
}

/** Presenca simples (usada no lobby para mostrar quem esta online). */
export class Presenca {
  constructor(name, me, onChange) {
    this.name = name;
    this.me = me;
    this.onChange = onChange;
    this.ch = null;
  }

  async join() {
    const ch = sb.channel(this.name, {
      config: { presence: { key: this.me.id } },
    });
    this.ch = ch;
    ch.on('presence', { event: 'sync' }, () => this.emit())
      .on('presence', { event: 'join' }, () => this.emit())
      .on('presence', { event: 'leave' }, () => this.emit());
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 8000);
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          try { await ch.track({ nome: this.me.username }); } catch { /* ignora */ }
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    this.emit();
  }

  list() {
    if (!this.ch) return [];
    const state = this.ch.presenceState() || {};
    const out = [];
    for (const key of Object.keys(state)) {
      const metas = state[key] || [];
      const meta = metas[metas.length - 1] || {};
      out.push({ id: key, nome: meta.nome || 'Jogador' });
    }
    return out;
  }

  emit() {
    this.onChange?.(this.list());
  }

  async leave() {
    if (!this.ch) return;
    const ch = this.ch;
    this.ch = null;
    try { await ch.untrack(); } catch { /* ignora */ }
    try { await sb.removeChannel(ch); } catch { /* ignora */ }
  }
}
