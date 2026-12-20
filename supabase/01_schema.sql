-- =====================================================================
-- Familien To-dos – Datenbank (einmalig im Supabase "SQL Editor" ausführen)
--
-- Sicherheit:
--  * Row Level Security (RLS) ist auf allen Tabellen AN.
--  * Nur angemeldete Mitglieder eines Haushalts sehen und ändern
--    dessen Einträge. Ohne Anmeldung (anon) gibt es gar keinen Zugriff.
--  * Mitglieder kann nur der Admin (du, hier im SQL Editor) eintragen –
--    niemand kann sich selbst in einen Haushalt schreiben.
-- =====================================================================

-- Haushalte (z. B. "Familie Kennerknecht")
create table if not exists public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- Wer gehört zu welchem Haushalt
create table if not exists public.members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  person       text,                       -- passende id aus config.js, z. B. 'matthias'
  created_at   timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Alle Aufgaben, Bereiche und Projekte
create table if not exists public.items (
  id           text primary key check (length(id) between 1 and 64),
  household_id uuid not null references public.households(id) on delete cascade,
  kind         text not null check (kind in ('todos', 'areas', 'projects')),
  data         jsonb not null default '{}'::jsonb check (pg_column_size(data) < 20000),
  updated_at   timestamptz not null default now()
);
create index if not exists items_household_idx on public.items (household_id);

-- Hilfsfunktion: Ist die angemeldete Person Mitglied dieses Haushalts?
-- (security definer, damit die Prüfung nicht selbst an RLS hängen bleibt)
create or replace function public.is_member(h uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = h and m.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;

-- Row Level Security einschalten
alter table public.households enable row level security;
alter table public.members    enable row level security;
alter table public.items      enable row level security;

-- Ohne Anmeldung: keinerlei Rechte (doppelt abgesichert zusätzlich zu RLS)
revoke all on public.households, public.members, public.items from anon;

-- Angemeldete dürfen die Tabellen grundsätzlich benutzen – WAS sie sehen,
-- entscheiden die Regeln (Policies) darunter. Nötig, weil neuere
-- Supabase-Projekte neuen Tabellen keine Rechte mehr automatisch geben.
grant usage on schema public to authenticated;
grant select on public.households, public.members to authenticated;
grant select, insert, update, delete on public.items to authenticated;

-- Regeln (Policies)
drop policy if exists "eigene Mitgliedschaft lesen" on public.members;
create policy "eigene Mitgliedschaft lesen" on public.members
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "eigenen Haushalt lesen" on public.households;
create policy "eigenen Haushalt lesen" on public.households
  for select to authenticated
  using (public.is_member(id));

drop policy if exists "Einträge lesen" on public.items;
create policy "Einträge lesen" on public.items
  for select to authenticated
  using (public.is_member(household_id));

drop policy if exists "Einträge anlegen" on public.items;
create policy "Einträge anlegen" on public.items
  for insert to authenticated
  with check (public.is_member(household_id));

drop policy if exists "Einträge ändern" on public.items;
create policy "Einträge ändern" on public.items
  for update to authenticated
  using (public.is_member(household_id))
  with check (public.is_member(household_id));

drop policy if exists "Einträge löschen" on public.items;
create policy "Einträge löschen" on public.items
  for delete to authenticated
  using (public.is_member(household_id));

-- Live-Updates (andere sehen Änderungen sofort)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'items'
  ) then
    alter publication supabase_realtime add table public.items;
  end if;
end $$;
