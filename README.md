# Zona Cubo Online

Versão online do jogo **Zona Cubo** (Fogo Livre): contas com nome e senha, salas
com código de 5 caracteres e arena compartilhada em tempo real.

**Jogar:** https://zona-cubo-online.vercel.app

- **Jogo:** Three.js (o mesmo `index.html` do repositório original, agora em módulos).
- **Contas e salas:** Supabase (Postgres + Realtime).
- **Site:** Vite (3 páginas) publicado na Vercel.
- **Equipes:** Contra-terrorista claro ou Terrorista tático escuro, escolhidos no menu Personagem.
- **Mapa:** cidade industrial low-poly com ruas, casas, galpão, muros, contêineres e caixas.
- **Soldado 3D:** o modelo procedural enviado em `soldado-3d.html` foi integrado em `src/soldado.js`; jogadores remotos recebem as animações de andar, correr, atirar, agachar e pular junto com a posição.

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
  quem está na sala; Broadcast leva o início da partida e as posições, equipe
  e estado de animação dos jogadores (10 vezes por segundo).
- **Placar:** ao terminar a partida o resultado vai para `fl_matches` por
  `fl_submit_score` e aparece no ranking do lobby.

O mapa e os personagens são construídos com geometrias low-poly dentro do
Three.js, sem depender de imagens para colisão. A equipe escolhida fica salva
no aparelho e é enviada junto com a posição para que os outros jogadores vejam
o uniforme correspondente. O modo de equipes visual está pronto; a regra de
pontuação ainda é a mesma sobrevivência/tempo/zona da versão anterior.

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

O projeto na Vercel é o **zona-cubo-online** (`prj_wbx1Q71W8DeLmj12l6kJ8bEmijDn`,
time `marinhodeividlopes-1505`) e está no ar em https://zona-cubo-online.vercel.app

Como a conta da Vercel ainda não tem a integração do GitHub conectada, o deploy
não é automático por push. O build da Vercel baixa o tarball desta branch `main`
e roda `npm install && npm run build` (saída `dist/`), então para publicar
alterações basta fazer push aqui e pedir um novo deploy.

## Tela na horizontal

O site foi feito para rodar sempre na horizontal. No celular, ao tocar na tela o
jogo entra em tela cheia e trava a orientação (`screen.orientation.lock`); se o
aparelho estiver em pé, aparece um aviso de "gire o celular" que bloqueia o uso
até girar. Quem salvar o site na tela inicial recebe o atalho já em tela cheia e
na horizontal, porque o `manifest.webmanifest` declara `"orientation": "landscape"`.

Também há um botão **Tela cheia** no início, no lobby e dentro da partida. Ele
remove a barra de URL quando o navegador permite; tocar novamente no mesmo botão
sai desse modo. Por segurança, os navegadores só aceitam essa mudança depois de
um toque ou clique do jogador.

## Controles

- **PC:** WASD para andar, mouse para olhar/atirar, R recarrega, Espaço pula,
  C agacha, Shift corre.
- **Celular:** gire para a horizontal; joystick à esquerda, olhar à direita,
  botão laranja atira.

## Limites desta versão

Cada jogador enfrenta as próprias ondas de inimigos, mas todos dividem a mesma
arena, veem os outros se movendo/atirando e disputam o placar ao vivo.
