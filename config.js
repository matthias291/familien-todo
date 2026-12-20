/* ============================================================
   Einstellungen – diese Datei passt du selbst an.

   supabaseUrl / supabaseKey:
     Supabase → dein Projekt → "Connect" (oben) bzw. Project Settings → API.
     Nimm die Project URL und den "publishable" Schlüssel
     (bei älteren Projekten heißt er "anon public").
     Dieser Schlüssel ist dafür gedacht, öffentlich in einer App zu stehen.
     Den "secret"/"service_role"-Schlüssel NIEMALS hier eintragen!

   people:
     Wem man Aufgaben zuweisen kann. "id" nie ändern, Name/Farbe gern.
   ============================================================ */
window.APP_CONFIG = {
  supabaseUrl: 'https://sysbxgsfbxckkpbawqqh.supabase.co',
  supabaseKey: 'sb_publishable_LnZQ-O4ZbsFTkN2Mva6PLg_gDj3qYR2',

  people: [
    { id: 'matthias', name: 'Matthias', color: '#2f6fed' },
    { id: 'nadine',   name: 'Nadine',   color: '#c2417f' },
    { id: 'noah',     name: 'Noah',     color: '#2b9a52' },
    { id: 'marie',    name: 'Marie',    color: '#d98a00' }
  ]
};
