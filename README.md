# Zona Cubo Online

Versão online do jogo **Zona Cubo** (Fogo Livre): contas com nome e senha, salas
com código de 5 caracteres e arena compartilhada em tempo real.

- **Jogo:** Three.js (o mesmo `index.html` do repositório original, agora em módulos).
- **Contas e salas:** Supabase (Postgres + Realtime).
- **Site:** Vite (3 páginas) publicado na Vercel.

## Páginas

| Rota | O que faz |
| --- | --- |
| `/` | Apresentação + login/cadastro (nome e senha, sem e-mail). |
| `/lobby.html` | Criar sala, entrar com código, ranking por modo e quem está online. |
| `/game.html?sala=CODIGO` | O jogo, com lobby da sala, placar ao vivo e jogadores sincronizados. |

## Como o online funciona

- **Login:** `fl_register` / `fl_login` criam um jogador com senha em bcrypt
  (`pgcrypto`) e devolvem um token de sessão. O token é guardado no
  `localStorage` e validado a cada chamada por `fl_me`.
- **Salas:** `fl_create_room` gera um código único de 5 caracteres; `fl_join_room`
  coloca o jogador na sala (até 8). O anfitrião inicia com `fl_start_room`.
- **Tempo real:** cada sala é um canal do Supabase Realtime. Presence mostra
  quem está na sala; Broadcast leva o início da partida e as posições dos
  jogadores (10 vezes por segundo).
- **Placar:** ao terminar a partida o resultado vai para `fl_matches` por
  `fl_submit_score` e aparece no ranking do lobby.

As tabelas têm RLS ligada e nenhum acesso direto para `anon`/`authenticated`:
tudo passa pelas funções `SECURITY DEFINER` em `supabase/migrations/001_online.sql`.

## Rodando localmente

```bash
npm install
npm run dev          # http://localhost:5173
```

A URL e a chave pública do Supabase ficam em `src/config.js` (ou nas variáveis
`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`). A chave `anon` é pública por
design; quem protege os dados são as funções RPC.

## Banco de dados

1. Crie um projeto no Supabase.
2. Rode `supabase/migrations/001_online.sql` no SQL Editor.
3. Confirme que o Realtime está habilitado para o projeto (padrão).

## Deploy

```bash
npm run build        # gera dist/
```

Na Vercel, o projeto usa o preset **Vite** (build `npm run build`, saída `dist`).
Cada push na branch `main` gera um novo deploy de produção.

## Controles

- **PC:** WASD para andar, mouse para olhar/atirar, R recarrega, Espaço pula,
  C agacha, Shift corre.
- **Celular:** gire para a horizontal; joystick à esquerda, olhar à direita,
  botão laranja atira.

## Limites desta versão

Cada jogador enfrenta as próprias ondas de inimigos, mas todos dividem a mesma
arena, veem os outros se movendo/atirando e disputam o placar ao vivo.
