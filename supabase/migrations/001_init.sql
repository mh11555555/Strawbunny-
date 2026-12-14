-- Strawbunny database. Run once in Supabase > SQL Editor.

create extension if not exists pgcrypto;

create table couples (
  id uuid primary key default gen_random_uuid(),
  invite_code text unique not null,
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  couple_id uuid references couples on delete set null,
  name text not null default '',
  role text not null check (role in ('her', 'him')),
  status text not null default 'free' check (status in ('free', 'busy', 'maybe')),
  status_note text default '',
  mood text default '',
  feelings text[] default '{}',
  share_cycle boolean default true,
  cycle_length int default 28,
  period_length int default 5,
  updated_at timestamptz default now()
);

-- Every other table carries couple_id so one rule protects it.
create table day_blocks (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  day date not null,
  start_time time not null,
  end_time time not null,
  kind text not null check (kind in ('busy', 'maybe', 'free')),
  note text default ''
);

create table attention (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  day date not null default current_date,
  time_label text not null,
  note text default '',
  acked boolean default false,
  created_at timestamptz default now()
);

create table period_starts (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  start_date date not null,
  unique (user_id, start_date)
);

create table checkins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  day date not null default current_date,
  transcript jsonb not null default '[]',
  created_at timestamptz default now()
);

create table aspects (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  checkin_id uuid not null references checkins on delete cascade,
  kind text not null,
  text text not null,
  answer text check (answer in ('yes', 'no')),
  reason text default '',
  answered_at timestamptz,
  created_at timestamptz default now()
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  scope text not null check (scope in ('day', 'month')),
  period date not null, -- the day, or the 1st of the month
  title text not null,
  done boolean default false,
  created_at timestamptz default now()
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  body text not null,
  created_at timestamptz default now()
);

create table push_subs (
  endpoint text primary key,
  user_id uuid not null references profiles on delete cascade,
  sub jsonb not null,
  created_at timestamptz default now()
);

-- Which couple am I in?
create or replace function my_couple() returns uuid
language sql stable security definer set search_path = public as $$
  select couple_id from profiles where id = auth.uid()
$$;

alter table couples enable row level security;
alter table profiles enable row level security;
alter table day_blocks enable row level security;
alter table attention enable row level security;
alter table period_starts enable row level security;
alter table checkins enable row level security;
alter table aspects enable row level security;
alter table goals enable row level security;
alter table messages enable row level security;
alter table push_subs enable row level security;

create policy "see my couple" on couples for select using (id = my_couple());

create policy "see us" on profiles for select using (id = auth.uid() or couple_id = my_couple());
create policy "edit me" on profiles for update using (id = auth.uid()) with check (id = auth.uid() and couple_id is not distinct from my_couple());

-- Shared tables: both can read; you can only write rows as yourself.
do $$
declare t text;
begin
  foreach t in array array['day_blocks','attention','period_starts','checkins','goals','messages'] loop
    execute format('create policy "read ours" on %I for select using (couple_id = my_couple())', t);
    execute format('create policy "write mine" on %I for insert with check (couple_id = my_couple() and user_id = auth.uid())', t);
    execute format('create policy "update mine" on %I for update using (user_id = auth.uid())', t);
    execute format('create policy "delete mine" on %I for delete using (user_id = auth.uid())', t);
  end loop;
end $$;

-- Attention: the partner may mark it as seen.
create policy "ack attention" on attention for update using (couple_id = my_couple());

-- Aspects: written by the check-in function; either partner may answer.
create policy "read aspects" on aspects for select using (couple_id = my_couple());
create policy "answer aspects" on aspects for update using (couple_id = my_couple());

create policy "my push" on push_subs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Hide cycle details from the partner when she turns sharing off.
create or replace function can_see_cycle(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = auth.uid() or coalesce((select share_cycle from profiles where id = owner), false)
$$;
drop policy "read ours" on period_starts;
create policy "read ours" on period_starts for select using (couple_id = my_couple() and can_see_cycle(user_id));

-- Pairing
create or replace function create_couple(p_name text, p_role text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c uuid; code text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  code := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6));
  insert into couples (invite_code) values (code) returning id into c;
  insert into profiles (id, couple_id, name, role) values (auth.uid(), c, p_name, p_role)
    on conflict (id) do update set couple_id = c, name = p_name, role = p_role;
  return code;
end $$;

create or replace function join_couple(p_code text, p_name text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into c from couples where invite_code = upper(trim(p_code));
  if c is null then raise exception 'That code does not exist'; end if;
  if (select count(*) from profiles where couple_id = c and id <> auth.uid()) >= 2 then
    raise exception 'This couple is already full';
  end if;
  insert into profiles (id, couple_id, name, role) values (auth.uid(), c, p_name, p_role)
    on conflict (id) do update set couple_id = c, name = p_name, role = p_role;
end $$;

-- Let signed-in people use the tables (the rules above still decide which rows).
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert on profiles, couples, aspects from authenticated;
grant execute on function create_couple(text, text), join_couple(text, text, text), my_couple(), can_see_cycle(uuid) to authenticated;

-- Live updates
alter publication supabase_realtime add table profiles, day_blocks, attention, period_starts, checkins, aspects, goals, messages;
