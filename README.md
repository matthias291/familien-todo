# Familien To-dos

Eine eigene To-do-App für die Familie: Eingang, Heute, Geplant, Bereiche, Projekte,
Zuweisen an Familienmitglieder, Erinnerungen, Wiederholungen und Schnellsuche.
Sie läuft als Web-App auf dem Startbildschirm und speichert die Daten in Supabase (Frankfurt).

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Aussehen (HTML + CSS) und Anmeldebildschirm |
| `app.js` | Die ganze Logik der App |
| `config.js` | **Deine Einstellungen:** Supabase-Adresse, Schlüssel, Familienmitglieder |
| `sw.js`, `manifest.webmanifest`, `icons/` | Damit sie wie eine App auf dem Startbildschirm läuft |
| `vendor/supabase.js` | Supabase-Bibliothek (Version 2.119.2), lokal statt aus dem Netz geladen |
| `supabase/01_schema.sql` | Tabellen und Sicherheitsregeln |
| `supabase/02_haushalt_und_mitglieder.sql` | Haushalt anlegen, Konten zuordnen |

## Sicherheit

- **Row Level Security:** Die Datenbank liefert Einträge nur an angemeldete Mitglieder des eigenen Haushalts. Ohne Anmeldung: kein Zugriff.
- **Keine Selbst-Registrierung:** Konten legt nur der Admin in Supabase an.
- **Öffentlicher Code, private Daten:** In `config.js` steht nur der *publishable*-Schlüssel – der ist dafür gemacht, öffentlich zu sein. Der *secret*/*service_role*-Schlüssel gehört **nie** in dieses Repository.
- **Content-Security-Policy:** Die Seite lädt Skripte nur von sich selbst und spricht nur mit Supabase.
- **Keine Google-Fonts / Fremd-Server:** Systemschrift, alles lokal.
- **Private Dateien** (z. B. ein Import mit echten Aufgaben) nie hier hochladen.

## Einrichtung

1. **Datenbank:** Supabase → SQL Editor → Inhalt von `supabase/01_schema.sql` einfügen → *Run*.
2. **Registrierung abschalten:** Authentication → Sign In / Providers → *Allow new users to sign up* **aus**.
3. **Konten anlegen:** Authentication → Users → *Add user* → *Create new user* (E-Mail + Passwort, *Auto Confirm User* an).
4. **Zuordnen:** `supabase/02_haushalt_und_mitglieder.sql` mit den echten E-Mail-Adressen im SQL Editor ausführen.
5. **config.js:** Project URL und publishable key eintragen (Supabase → *Connect* bzw. Project Settings → API).
6. **GitHub Pages:** Repository → Settings → Pages → *Deploy from a branch* → `main` / `(root)` → Save.
7. **iPhone:** Adresse in **Safari** öffnen → Teilen → *Zum Home-Bildschirm*.

## Neues Familienmitglied

Konto anlegen (Schritt 3), dann im SQL Editor:

```sql
insert into public.members (household_id, user_id, person)
select (select id from public.households limit 1), id, 'marie'
from auth.users where email = 'marie@beispiel.de';
```
