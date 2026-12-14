-- Zona Cubo online: contas, sessoes, salas e placar
-- Tudo passa por funcoes SECURITY DEFINER; as tabelas ficam fechadas para o cliente.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- contas
create table public.fl_players (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_lower text not null,
  pass_hash text not null,
  created_at timestamptz not null default now(),
  last_login timestamptz
);
create unique index fl_players_username_lower_key on public.fl_players (username_lower);

create table public.fl_sessions (
  token_hash text primary key,
  player_id uuid not null references public.fl_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index fl_sessions_player_idx on public.fl_sessions (player_id);

create table public.fl_login_attempts (
  username_lower text not null,
  at timestamptz not null default now()
);
create index fl_login_attempts_idx on public.fl_login_attempts (username_lower, at);

-- ---------------------------------------------------------------- salas
create table public.fl_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  mode text not null default 'surv' check (mode in ('surv', 'time', 'zone')),
  host_id uuid not null references public.fl_players(id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'closed')),
  max_players int not null default 8,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz
);

create table public.fl_room_members (
  room_id uuid not null references public.fl_rooms(id) on delete cascade,
  player_id uuid not null references public.fl_players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (room_id, player_id)
);

create table public.fl_matches (
  id bigserial primary key,
  player_id uuid references public.fl_players(id) on delete set null,
  room_code text,
  mode text not null,
  score int not null default 0,
  wave int not null default 0,
  duration_s int not null default 0,
  created_at timestamptz not null default now()
);
create index fl_matches_score_idx on public.fl_matches (mode, score desc);
create index fl_matches_player_idx on public.fl_matches (player_id, created_at desc);

-- ---------------------------------------------------------------- seguranca
alter table public.fl_players enable row level security;
alter table public.fl_sessions enable row level security;
alter table public.fl_login_attempts enable row level security;
alter table public.fl_rooms enable row level security;
alter table public.fl_room_members enable row level security;
alter table public.fl_matches enable row level security;

revoke all on table public.fl_players from anon, authenticated;
revoke all on table public.fl_sessions from anon, authenticated;
revoke all on table public.fl_login_attempts from anon, authenticated;
revoke all on table public.fl_rooms from anon, authenticated;
revoke all on table public.fl_room_members from anon, authenticated;
revoke all on table public.fl_matches from anon, authenticated;
revoke all on sequence public.fl_matches_id_seq from anon, authenticated;

-- ---------------------------------------------------------------- helpers
create or replace function public.fl_hash_token(p_token text)
returns text
language sql
immutable
set search_path = public, extensions, pg_temp
as $$ select encode(digest(p_token, 'sha256'), 'hex') $$;

create or replace function public.fl_new_session(p_player uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  delete from fl_sessions where expires_at < now();
  insert into fl_sessions (token_hash, player_id) values (fl_hash_token(v_token), p_player);
  return v_token;
end $$;

create or replace function public.fl_player_json(p_id uuid, p_username text)
returns jsonb
language sql
immutable
as $$ select jsonb_build_object('id', p_id, 'username', p_username) $$;

-- ---------------------------------------------------------------- conta
create or replace function public.fl_register(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_username, ''));
  v_lower text := lower(btrim(coalesce(p_username, '')));
  v_id uuid;
begin
  if v_name !~ '^[A-Za-z0-9_]{3,16}$' then
    return jsonb_build_object('ok', false, 'error', 'Use de 3 a 16 caracteres: letras, numeros ou _ (sem espacos).');
  end if;
  if length(coalesce(p_password, '')) < 6 or length(p_password) > 72 then
    return jsonb_build_object('ok', false, 'error', 'A senha precisa ter entre 6 e 72 caracteres.');
  end if;
  if exists (select 1 from fl_players where username_lower = v_lower) then
    return jsonb_build_object('ok', false, 'error', 'Esse nome de jogador ja esta em uso.');
  end if;

  insert into fl_players (username, username_lower, pass_hash)
  values (v_name, v_lower, crypt(p_password, gen_salt('bf', 10)))
  returning id into v_id;

  return jsonb_build_object(
    'ok', true,
    'token', fl_new_session(v_id),
    'player', fl_player_json(v_id, v_name)
  );
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'Esse nome de jogador ja esta em uso.');
end $$;

create or replace function public.fl_login(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_lower text := lower(btrim(coalesce(p_username, '')));
  v_player fl_players;
  v_fails int;
begin
  delete from fl_login_attempts where at < now() - interval '15 minutes';

  select count(*) into v_fails
  from fl_login_attempts
  where username_lower = v_lower and at > now() - interval '5 minutes';

  if v_fails >= 8 then
    return jsonb_build_object('ok', false, 'error', 'Muitas tentativas. Espere alguns minutos e tente de novo.');
  end if;

  select * into v_player from fl_players where username_lower = v_lower;

  if v_player.id is null or crypt(coalesce(p_password, ''), v_player.pass_hash) <> v_player.pass_hash then
    insert into fl_login_attempts (username_lower) values (v_lower);
    return jsonb_build_object('ok', false, 'error', 'Nome ou senha incorretos.');
  end if;

  delete from fl_login_attempts where username_lower = v_lower;
  update fl_players set last_login = now() where id = v_player.id;

  return jsonb_build_object(
    'ok', true,
    'token', fl_new_session(v_player.id),
    'player', fl_player_json(v_player.id, v_player.username)
  );
end $$;

create or replace function public.fl_me(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_room jsonb;
begin
  select p.* into v_player
  from fl_sessions s
  join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada. Entre de novo.');
  end if;

  select jsonb_build_object('code', r.code, 'mode', r.mode, 'status', r.status)
    into v_room
  from fl_rooms r
  join fl_room_members m on m.room_id = r.id
  where m.player_id = v_player.id and r.status <> 'closed'
  order by m.joined_at desc
  limit 1;

  return jsonb_build_object(
    'ok', true,
    'player', fl_player_json(v_player.id, v_player.username),
    'room', v_room
  );
end $$;

create or replace function public.fl_logout(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
begin
  select p.* into v_player
  from fl_sessions s
  join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, ''));

  if v_player.id is not null then
    delete from fl_room_members where player_id = v_player.id;
    update fl_rooms set status = 'closed', updated_at = now()
      where host_id = v_player.id and status <> 'closed';
  end if;

  delete from fl_sessions where token_hash = fl_hash_token(coalesce(p_token, ''));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- salas
create or replace function public.fl_room_json(p_room fl_rooms)
returns jsonb
language sql
stable
set search_path = public, extensions, pg_temp
as $$
  select jsonb_build_object(
    'id', p_room.id,
    'code', p_room.code,
    'mode', p_room.mode,
    'host_id', p_room.host_id,
    'status', p_room.status,
    'max_players', p_room.max_players,
    'created_at', p_room.created_at
  )
$$;

create or replace function public.fl_room_members_json(p_room uuid)
returns jsonb
language sql
stable
set search_path = public, extensions, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'joined_at', m.joined_at,
      'is_host', (p.id = r.host_id)
    ) order by m.joined_at), '[]'::jsonb)
  from fl_room_members m
  join fl_players p on p.id = m.player_id
  join fl_rooms r on r.id = m.room_id
  where m.room_id = p_room
$$;

create or replace function public.fl_room_code()
returns text
language plpgsql
volatile
as $$
declare
  v_chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i int;
begin
  loop
    v_code := '';
    for v_i in 1..5 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from fl_rooms where code = v_code);
  end loop;
  return v_code;
end $$;

create or replace function public.fl_create_room(p_token text, p_mode text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_mode text := coalesce(nullif(btrim(p_mode), ''), 'surv');
  v_room fl_rooms;
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada. Entre de novo.');
  end if;
  if v_mode not in ('surv', 'time', 'zone') then
    return jsonb_build_object('ok', false, 'error', 'Modo de jogo invalido.');
  end if;

  -- fecha salas antigas e sai das atuais
  delete from fl_room_members where player_id = v_player.id;
  update fl_rooms set status = 'closed', updated_at = now()
    where host_id = v_player.id and status <> 'closed';
  update fl_rooms r set status = 'closed'
    where r.status = 'lobby' and r.created_at < now() - interval '6 hours';

  insert into fl_rooms (code, mode, host_id)
  values (fl_room_code(), v_mode, v_player.id)
  returning * into v_room;

  insert into fl_room_members (room_id, player_id) values (v_room.id, v_player.id);

  return jsonb_build_object(
    'ok', true,
    'room', fl_room_json(v_room),
    'members', fl_room_members_json(v_room.id),
    'me', v_player.id
  );
end $$;

create or replace function public.fl_join_room(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_room fl_rooms;
  v_count int;
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada. Entre de novo.');
  end if;
  if v_code !~ '^[A-Z0-9]{4,6}$' then
    return jsonb_build_object('ok', false, 'error', 'O codigo tem 5 letras ou numeros.');
  end if;

  select * into v_room from fl_rooms where code = v_code and status <> 'closed';
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sala nao encontrada. Confira o codigo.');
  end if;

  -- limpa quem sumiu (sem heartbeat ha mais de 3 minutos)
  delete from fl_room_members m
    where m.room_id = v_room.id
      and m.player_id <> v_room.host_id
      and m.last_seen < now() - interval '3 minutes';

  select count(*) into v_count from fl_room_members where room_id = v_room.id;
  if not exists (select 1 from fl_room_members where room_id = v_room.id and player_id = v_player.id)
     and v_count >= v_room.max_players then
    return jsonb_build_object('ok', false, 'error', 'A sala esta cheia.');
  end if;

  delete from fl_room_members where player_id = v_player.id and room_id <> v_room.id;
  update fl_rooms set status = 'closed', updated_at = now()
    where host_id = v_player.id and status <> 'closed' and id <> v_room.id;

  insert into fl_room_members (room_id, player_id)
  values (v_room.id, v_player.id)
  on conflict (room_id, player_id) do update set last_seen = now();

  return jsonb_build_object(
    'ok', true,
    'room', fl_room_json(v_room),
    'members', fl_room_members_json(v_room.id),
    'me', v_player.id
  );
end $$;

create or replace function public.fl_room_state(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_room fl_rooms;
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada. Entre de novo.');
  end if;

  select * into v_room from fl_rooms where code = upper(btrim(coalesce(p_code, ''))) and status <> 'closed';
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sala nao encontrada ou encerrada.');
  end if;

  update fl_room_members set last_seen = now()
    where room_id = v_room.id and player_id = v_player.id;

  delete from fl_room_members m
    where m.room_id = v_room.id
      and m.player_id <> v_room.host_id
      and m.last_seen < now() - interval '3 minutes';

  return jsonb_build_object(
    'ok', true,
    'room', fl_room_json(v_room),
    'members', fl_room_members_json(v_room.id),
    'me', v_player.id,
    'is_member', exists (select 1 from fl_room_members where room_id = v_room.id and player_id = v_player.id)
  );
end $$;

create or replace function public.fl_start_room(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_room fl_rooms;
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada. Entre de novo.');
  end if;

  select * into v_room from fl_rooms where code = upper(btrim(coalesce(p_code, ''))) and status <> 'closed';
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sala nao encontrada.');
  end if;
  if v_room.host_id <> v_player.id then
    return jsonb_build_object('ok', false, 'error', 'So o anfitriao inicia a partida.');
  end if;

  update fl_rooms set status = 'playing', started_at = now(), updated_at = now() where id = v_room.id;
  return jsonb_build_object('ok', true, 'room', fl_room_json(v_room));
end $$;

create or replace function public.fl_leave_room(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_room fl_rooms;
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', true);
  end if;

  select * into v_room from fl_rooms where code = upper(btrim(coalesce(p_code, '')));
  if v_room.id is not null then
    delete from fl_room_members where room_id = v_room.id and player_id = v_player.id;
    if v_room.host_id = v_player.id then
      update fl_rooms set status = 'closed', updated_at = now() where id = v_room.id;
    end if;
  end if;

  delete from fl_room_members where player_id = v_player.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.fl_set_mode(p_token text, p_code text, p_mode text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_room fl_rooms;
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada. Entre de novo.');
  end if;

  select * into v_room from fl_rooms where code = upper(btrim(coalesce(p_code, ''))) and status <> 'closed';
  if v_room.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sala nao encontrada.');
  end if;
  if v_room.host_id <> v_player.id then
    return jsonb_build_object('ok', false, 'error', 'So o anfitriao muda o modo.');
  end if;
  if p_mode not in ('surv', 'time', 'zone') then
    return jsonb_build_object('ok', false, 'error', 'Modo invalido.');
  end if;

  update fl_rooms set mode = p_mode, updated_at = now() where id = v_room.id;
  return jsonb_build_object('ok', true, 'mode', p_mode);
end $$;

-- ---------------------------------------------------------------- placar
create or replace function public.fl_submit_score(
  p_token text, p_code text, p_mode text, p_score int, p_wave int, p_duration int
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_player fl_players;
  v_score int := greatest(0, least(coalesce(p_score, 0), 1000000));
  v_wave int := greatest(0, least(coalesce(p_wave, 0), 10000));
  v_duration int := greatest(0, least(coalesce(p_duration, 0), 86400));
begin
  select p.* into v_player
  from fl_sessions s join fl_players p on p.id = s.player_id
  where s.token_hash = fl_hash_token(coalesce(p_token, '')) and s.expires_at > now();

  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'Sessao expirada.');
  end if;
  if p_mode not in ('surv', 'time', 'zone') then
    return jsonb_build_object('ok', false, 'error', 'Modo invalido.');
  end if;

  insert into fl_matches (player_id, room_code, mode, score, wave, duration_s)
  values (v_player.id, nullif(upper(btrim(coalesce(p_code, ''))), ''), p_mode, v_score, v_wave, v_duration);

  return jsonb_build_object('ok', true);
end $$;

create or replace function public.fl_leaderboard(p_mode text default null, p_limit int default 10)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_limit int := greatest(1, least(coalesce(p_limit, 10), 50));
begin
  return coalesce((
    select jsonb_agg(row_to_json(t))
    from (
      select p.username,
             max(m.score) as score,
             max(m.wave) as wave,
             max(m.created_at) as last_played
      from fl_matches m
      join fl_players p on p.id = m.player_id
      where p_mode is null or m.mode = p_mode
      group by p.id, p.username
      order by max(m.score) desc, max(m.created_at) desc
      limit v_limit
    ) t
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- permissoes
grant execute on function public.fl_register(text, text) to anon, authenticated;
grant execute on function public.fl_login(text, text) to anon, authenticated;
grant execute on function public.fl_me(text) to anon, authenticated;
grant execute on function public.fl_logout(text) to anon, authenticated;
grant execute on function public.fl_create_room(text, text) to anon, authenticated;
grant execute on function public.fl_join_room(text, text) to anon, authenticated;
grant execute on function public.fl_room_state(text, text) to anon, authenticated;
grant execute on function public.fl_start_room(text, text) to anon, authenticated;
grant execute on function public.fl_leave_room(text, text) to anon, authenticated;
grant execute on function public.fl_set_mode(text, text, text) to anon, authenticated;
grant execute on function public.fl_submit_score(text, text, text, int, int, int) to anon, authenticated;
grant execute on function public.fl_leaderboard(text, int) to anon, authenticated;
