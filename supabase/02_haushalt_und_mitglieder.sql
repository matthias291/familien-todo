-- =====================================================================
-- Familien To-dos – Haushalt anlegen und Mitglieder eintragen
-- Im Supabase "SQL Editor" ausführen, NACHDEM die Konten unter
-- Authentication → Users angelegt wurden.
-- E-Mail-Adressen unten anpassen. Zeilen für Personen ohne Konto
-- einfach löschen oder später ausführen.
-- =====================================================================

-- 1) Haushalt anlegen (nur einmal ausführen!)
insert into public.households (name)
select 'Familie Kennerknecht'
where not exists (select 1 from public.households);

-- 2) Mitglieder eintragen: E-Mail -> Person aus config.js
insert into public.members (household_id, user_id, person)
select (select id from public.households order by created_at limit 1), u.id, v.person
from (values
  ('MATTHIAS@BEISPIEL.DE', 'matthias'),
  ('NADINE@BEISPIEL.DE',   'nadine'),
  ('NOAH@BEISPIEL.DE',     'noah'),
  ('MARIE@BEISPIEL.DE',    'marie')
) as v(email, person)
join auth.users u on lower(u.email) = lower(v.email)
on conflict do nothing;

-- 3) Kontrolle: wer ist eingetragen?
select u.email, m.person from public.members m join auth.users u on u.id = m.user_id;
