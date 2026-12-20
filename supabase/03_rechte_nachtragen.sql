-- =====================================================================
-- Nachtrag: Tabellenrechte für angemeldete Nutzer
-- (Für Projekte, bei denen 01_schema.sql vor diesem Nachtrag lief.)
-- Danach zeigt die Kontrolle unten, wer welchem Haushalt zugeordnet ist.
-- =====================================================================
grant usage on schema public to authenticated;
grant select on public.households, public.members to authenticated;
grant select, insert, update, delete on public.items to authenticated;

-- Kontrolle: alle Konten und ihre Zuordnung (leere "person" = nicht zugeordnet)
select u.email, m.person, h.name as haushalt
from auth.users u
left join public.members m on m.user_id = u.id
left join public.households h on h.id = m.household_id
order by u.email;
