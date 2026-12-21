-- Update 2: several moods at once, date and study plans, and the focus timer.

-- Up to 5 moods at once (the old single `mood` stays for older app versions).
alter table profiles add column if not exists moods text[] not null default '{}';
update profiles set moods = array[mood] where coalesce(mood, '') <> '' and moods = '{}';
alter table profiles add constraint moods_max_5 check (cardinality(moods) <= 5);

-- While the focus timer runs, the partner sees "focusing until 15:40".
alter table profiles add column if not exists focus_until timestamptz;
alter table profiles add column if not exists focus_label text not null default '';

-- Shared calendar: dates (with ideas) and study sessions to do together.
create table plans (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade, -- who added it
  kind text not null default 'date' check (kind in ('date', 'study')),
  day date not null,
  start_time time,
  end_time time,
  title text not null,
  notes text not null default '',
  joined boolean not null default false, -- the other one said "I'm in"
  created_at timestamptz default now()
);
create index on plans (couple_id, day);

-- Finished focus timers, for the history.
create table focus_sessions (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  started_at timestamptz not null,
  minutes int not null check (minutes > 0),
  label text not null default '',
  pure boolean not null default false, -- ran to the end without stopping
  created_at timestamptz default now()
);
create index on focus_sessions (couple_id, started_at);

alter table plans enable row level security;
alter table focus_sessions enable row level security;

create policy "read ours" on plans for select using (couple_id = my_couple());
create policy "write mine" on plans for insert with check (couple_id = my_couple() and user_id = auth.uid());
-- Plans are shared: either of you can change, join or cancel them.
create policy "edit ours" on plans for update using (couple_id = my_couple()) with check (couple_id = my_couple());
create policy "delete ours" on plans for delete using (couple_id = my_couple());

create policy "read ours" on focus_sessions for select using (couple_id = my_couple());
create policy "write mine" on focus_sessions for insert with check (couple_id = my_couple() and user_id = auth.uid());
create policy "delete mine" on focus_sessions for delete using (user_id = auth.uid());

grant select, insert, update, delete on plans to authenticated;
grant select, insert, delete on focus_sessions to authenticated;

alter publication supabase_realtime add table plans, focus_sessions;
