{
/* ============================================================
   Familien To-dos – Aufbau der App:
   1) DATEN – drei Listen:
      todos    {id, text, notes, done, created, when, remind, repeat, area, project, who}
      areas    {id, name, created}            z. B. "Familie"
      projects {id, name, area, created, done, doneAt}  z. B. "Renovierung Wohnzimmer"
      Eine Aufgabe liegt entweder in einem Bereich (area) ODER in
      einem Projekt (project) – oder nirgends (dann im Eingang).
      Ein Projekt kann in einem Bereich liegen (area) oder für sich.
   2) ANSICHTEN: Eingang, Heute, Geplant, Erledigt, je Bereich, je Projekt
   3) ANZEIGE:  render() baut alles aus den Daten neu auf
   4) AKTIONEN: anlegen, abhaken, verschieben, löschen -> speichern
   ============================================================ */

const data = { todos: [], areas: [], projects: [] };
let view = 'today';        // 'today' | 'area:ID' | 'project:ID' | 'person:ID' …

/* ---------- Familie ----------
   Hier stehen die Personen, denen man Aufgaben zuweisen kann.
   Name oder Farbe ändern? Einfach hier anpassen. */
const people = (window.APP_CONFIG && window.APP_CONFIG.people) || [];   // steht in config.js
const person = id => people.find(p => p.id === id);
// farbiger Kreis mit Anfangsbuchstabe
const badge = p => `<span class="who" style="background:${p.color}" title="${esc(p.name)}">${esc(p.name[0])}</span>`;
const $ = id => document.getElementById(id);
// Text sicher in HTML einsetzen
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Datums-Helfer ---------- */
function iso(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const today = () => iso(new Date());
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return iso(d); };
function nice(s) {
  if (s === today()) return 'Heute';
  if (s === tomorrow()) return 'Morgen';
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}

/* ---------- Nachschlage-Helfer ---------- */
const area = id => data.areas.find(a => a.id === id);
const project = id => data.projects.find(p => p.id === id);
const byCreated = (a, b) => a.created - b.created;
// Fortschritt eines Projekts in Prozent
function progress(pid) {
  const all = data.todos.filter(t => t.project === pid);
  const done = all.filter(t => t.done).length;
  return { open: all.length - done, pct: all.length ? Math.round(done / all.length * 100) : 0 };
}
// Wo liegt eine Aufgabe? (für die kleine graue Zeile)
function placeName(t) {
  if (t.project) return project(t.project)?.name || '';
  if (t.area) return area(t.area)?.name || '';
  return '';
}

/* ---------- Erinnerungen ----------
   remind = Uhrzeit "HH:MM". Zusammen mit dem Datum (when) ergibt das
   den Zeitpunkt. Ist er erreicht und die Aufgabe offen, ist sie "fällig". */
const bell = '<svg class="bell" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/></svg>';
const dueAt = t => t.when && t.remind ? new Date(t.when + 'T' + t.remind) : null;
const isDue = t => !t.done && !!dueAt(t) && dueAt(t) <= new Date();
const hhmm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
// "Später": Erinnerung auf in einer Stunde verschieben
function snooze(id) {
  const d = new Date(); d.setHours(d.getHours() + 1);
  update(id, { when: iso(d), remind: hhmm(d) });
}

/* ---------- Wiederkehrende Aufgaben ----------
   repeat = { unit, every, anchor }
     unit:   'day' | 'weekday' (Mo–Fr) | 'week' | 'month' | 'year'
     every:  alle wie viele Einheiten (1 = jede, 2 = jede zweite …)
     anchor: Tag im Monat (1–31), damit "am 31." nicht wandert
   Beim Abhaken wird die erledigte Aufgabe behalten und eine neue
   mit dem nächsten Datum angelegt. Zurück-Abhaken macht das rückgängig. */
const repIcon = '<svg class="rep" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 11a8 8 0 0 1 14-5l2 2M20 13a8 8 0 0 1-14 5l-2-2M20 4v4h-4M4 20v-4h4"/></svg>';
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

// einen Schritt weiter (verändert d)
function stepDate(d, r) {
  if (r.unit === 'day') d.setDate(d.getDate() + r.every);
  else if (r.unit === 'week') d.setDate(d.getDate() + 7 * r.every);
  else if (r.unit === 'weekday') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
  else {
    const months = r.unit === 'year' ? 12 * r.every : r.every;
    const y = d.getFullYear(), m = d.getMonth() + months;
    const last = new Date(y, m + 1, 0).getDate();          // letzter Tag im Zielmonat
    d.setFullYear(y, m, Math.min(r.anchor || d.getDate(), last));
  }
}
// nächstes Datum: mindestens ein Schritt nach dem alten Datum
// und auf jeden Fall nach heute (falls man verspätet abhakt)
function nextDate(t) {
  const d = parseDay(t.when || today());
  do stepDate(d, t.repeat); while (iso(d) <= today());
  return iso(d);
}
function repeatLabel(r, when) {
  if (!r) return '';
  const n = r.every;
  if (r.unit === 'weekday') return 'Werktags';
  if (r.unit === 'day') return n === 1 ? 'Täglich' : `Alle ${n} Tage`;
  if (r.unit === 'week') return (n === 1 ? 'Wöchentlich' : `Alle ${n} Wochen`) + (when ? ` (${WD[parseDay(when).getDay()]})` : '');
  if (r.unit === 'month') return (n === 1 ? 'Monatlich' : `Alle ${n} Monate`) + (r.anchor ? ` (am ${r.anchor}.)` : '');
  if (r.unit === 'year') return n === 1 ? 'Jährlich' : `Alle ${n} Jahre`;
  return '';
}

// Auswahlfelder für Wiederholung (für "Neue Aufgabe" und "Bearbeiten")
const presets = {
  daily: { unit: 'day', every: 1 }, weekdays: { unit: 'weekday', every: 1 },
  weekly: { unit: 'week', every: 1 }, biweekly: { unit: 'week', every: 2 },
  monthly: { unit: 'month', every: 1 }, yearly: { unit: 'year', every: 1 }
};
function repeatFields(p) {
  return `<label for="${p}Rep">Wiederholen</label>
    <select id="${p}Rep">
      <option value="">Nie</option><option value="daily">Täglich</option><option value="weekdays">Werktags (Mo–Fr)</option>
      <option value="weekly">Wöchentlich</option><option value="biweekly">Alle 2 Wochen</option>
      <option value="monthly">Monatlich</option><option value="yearly">Jährlich</option><option value="custom">Benutzerdefiniert …</option>
    </select>
    <div class="repRow" id="${p}RepRow" hidden>Alle <input id="${p}RepN" type="number" min="1" max="99" value="3" aria-label="Anzahl">
      <select id="${p}RepU" aria-label="Einheit"><option value="day">Tage</option><option value="week">Wochen</option><option value="month">Monate</option><option value="year">Jahre</option></select></div>`;
}
function wireRepeat(p, r) {
  const key = r ? Object.keys(presets).find(k => presets[k].unit === r.unit && presets[k].every === r.every) || 'custom' : '';
  $(p + 'Rep').value = key;
  if (key === 'custom') { $(p + 'RepN').value = r.every; $(p + 'RepU').value = r.unit; }
  const show = () => { $(p + 'RepRow').hidden = $(p + 'Rep').value !== 'custom'; };
  $(p + 'Rep').onchange = show; show();
}
function readRepeat(p, when) {
  const v = $(p + 'Rep').value;
  if (!v) return null;
  const r = v === 'custom'
    ? { unit: $(p + 'RepU').value, every: Math.max(1, Math.min(99, parseInt($(p + 'RepN').value) || 1)) }
    : { ...presets[v] };
  r.anchor = parseDay(when).getDate();
  return r;
}

/* ---------- Suche ---------- */
let query = '';
const norm = s => String(s ?? '').toLocaleLowerCase('de');
const matches = s => !!query && norm(s).includes(norm(query));
// Text sicher einsetzen und den Suchbegriff mit <mark> hervorheben
function highlight(s) {
  if (!query || view !== 'search') return esc(s);
  const i = norm(s).indexOf(norm(query));
  if (i < 0) return esc(s);
  return esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + query.length)) + '</mark>' + esc(s.slice(i + query.length));
}

/* ---------- 2) ANSICHTEN ---------- */
const icons = {
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="#2f6fed" stroke-width="2"><path d="M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6z"/></svg>',
  today: '<svg viewBox="0 0 24 24" fill="#e8a400"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"/></svg>',
  upcoming: '<svg viewBox="0 0 24 24" fill="none" stroke="#d6413b" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  done: '<svg viewBox="0 0 24 24" fill="none" stroke="#2fa45a" stroke-width="2.5"><path d="M5 12.5l4.5 4.5L19 7"/></svg>'
};
const fixed = {
  inbox:    { name: 'Eingang',  sub: 'Noch nicht einsortiert und ohne Datum', show: t => !t.done && !t.when && !t.area && !t.project },
  today:    { name: 'Heute',    sub: 'Was heute dran ist – und Überfälliges',  show: t => !t.done && t.when && t.when <= today() },
  upcoming: { name: 'Geplant',  sub: 'Alles mit Datum ab morgen',             show: t => !t.done && t.when && t.when > today() },
  done:     { name: 'Erledigt', sub: 'Abgehakte Aufgaben',                    show: t => t.done }
};
const ring = p => `<span class="ring" style="--p:${p}%"></span>`;

/* ---------- 3) ANZEIGE ---------- */
function render() {
  // Gibt es Bereich/Projekt der aktuellen Ansicht nicht mehr? -> zurück zu Heute
  const [type, id] = view.split(':');
  if ((type === 'area' && !area(id)) || (type === 'project' && !project(id)) || (type === 'person' && !person(id)) || (type === 'search' && !query)) view = 'today';
  renderNav();
  renderMain();
  renderDue();
}

function renderNav() {
  const count = f => data.todos.filter(f).length || '';
  let h = Object.entries(fixed).map(([k, v]) =>
    navItem(k, icons[k], v.name, k === 'done' ? '' : count(v.show), '', k === 'today' && data.todos.some(isDue))).join('');

  h += `<div class="sec">Bereiche<button data-new="area" aria-label="Neuer Bereich">+</button></div>`;
  for (const a of [...data.areas].sort(byCreated)) {
    h += navItem('area:' + a.id, '<span class="dot"></span>', a.name, count(t => !t.done && t.area === a.id));
    for (const p of data.projects.filter(p => p.area === a.id && !p.done).sort(byCreated))
      h += navItem('project:' + p.id, ring(progress(p.id).pct), p.name, progress(p.id).open || '', 'sub');
  }
  if (!data.areas.length) h += `<p style="margin:4px 10px;color:var(--muted);font-size:14px">Noch keine Bereiche</p>`;

  h += `<div class="sec">Projekte<button data-new="project" aria-label="Neues Projekt">+</button></div>`;
  const loose = data.projects.filter(p => (!p.area || !area(p.area)) && !p.done).sort(byCreated);
  for (const p of loose) h += navItem('project:' + p.id, ring(progress(p.id).pct), p.name, progress(p.id).open || '');
  if (!loose.length) h += `<p style="margin:4px 10px;color:var(--muted);font-size:14px">Projekte ohne Bereich</p>`;

  h += `<div class="sec">Familie</div>`;
  for (const p of people) h += navItem('person:' + p.id, badge(p), p.name, count(t => !t.done && t.who === p.id));
  $('navList').innerHTML = h;
}
function navItem(key, icon, name, n, cls = '', alarm = false) {
  return `<button class="item ${cls} ${key === view ? 'on' : ''}" data-v="${esc(key)}">${icon}<span class="label">${esc(name)}</span><span class="n${alarm ? ' alarm' : ''}">${n}</span></button>`;
}

function renderMain() {
  const [type, id] = view.split(':');
  const list = $('list');
  list.innerHTML = '';
  $('projects').innerHTML = '';
  $('bar').hidden = true;
  $('editBtn').hidden = !id || type === 'person' || type === 'search';
  $('finishBtn').hidden = true;
  closeActs();
  $('clearDone').hidden = view !== 'done';

  let items, title, icon;
  if (type === 'area') {
    const a = area(id);
    title = a.name; icon = '<span class="dot"></span>';
    $('sub').textContent = 'Bereich';
    items = data.todos.filter(t => !t.done && t.area === id);
  } else if (type === 'project') {
    const p = project(id), pr = progress(id);
    title = p.name; icon = ring(pr.pct);
    const a = area(p.area);
    const state = p.done ? 'abgeschlossen am ' + new Date(p.doneAt).toLocaleDateString('de-DE') : pr.pct + ' % erledigt';
    $('sub').innerHTML = a ? `Projekt in <button data-go="area:${esc(a.id)}">${esc(a.name)}</button> · ${state}` : `Projekt · ${state}`;
    $('finishBtn').hidden = false;
    $('finishBtn').lastChild.textContent = p.done ? 'Wieder öffnen' : 'Projekt abschließen';
    // Alles abgehakt? Abschließen vorschlagen
    if (!p.done && pr.open === 0 && pr.pct === 100)
      $('projects').innerHTML = '<div class="allDone"><b>Alle Aufgaben erledigt. Projekt abschließen?</b><button data-finish>Abschließen</button></div>';
    $('bar').hidden = false;
    $('bar').firstChild.style.width = pr.pct + '%';
    items = data.todos.filter(t => !t.done && t.project === id);
  } else if (type === 'search') {
    // Suche: in Text, Notizen und Ort; erledigte Aufgaben zählen auch
    title = 'Suche'; icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
    items = data.todos.filter(t => matches(t.text) || matches(t.notes) || matches(placeName(t)));
    const places = [...data.areas.map(a => ({ key: 'area:' + a.id, name: a.name, icon: '<span class="dot"></span>' })),
                    ...data.projects.map(p => ({ key: 'project:' + p.id, name: p.name, icon: ring(progress(p.id).pct) }))]
                   .filter(x => matches(x.name));
    $('sub').textContent = `${items.length} ${items.length === 1 ? 'Aufgabe' : 'Aufgaben'} für „${query}“`;
    if (places.length)
      $('projects').innerHTML = '<h2>Bereiche & Projekte</h2><div class="cards">' +
        places.map(x => `<button class="card" data-go="${esc(x.key)}"><b>${x.icon}${highlight(x.name)}</b></button>`).join('') + '</div>';
  } else if (type === 'person') {
    const p = person(id);
    title = p.name; icon = badge(p);
    $('sub').textContent = 'Offene Aufgaben für ' + p.name;
    items = data.todos.filter(t => !t.done && t.who === id);
  } else {
    const v = fixed[view];
    title = v.name; icon = icons[view];
    $('sub').textContent = v.sub;
    items = data.todos.filter(v.show);
  }
  $('acts').hidden = $('editBtn').hidden && $('finishBtn').hidden;
  $('title').innerHTML = icon + '<span></span>';
  $('title').lastChild.textContent = title;

  items.sort((a, b) => (a.when || '9999').localeCompare(b.when || '9999') || (a.remind || '99').localeCompare(b.remind || '99') || a.created - b.created);
  const showPlace = type !== 'area' && type !== 'project';

  if (!items.length) list.innerHTML = type === 'project' && project(id).done
    ? '<p class="empty">Dieses Projekt ist abgeschlossen.</p>'
    : '<p class="empty">Hier ist gerade nichts.<br>Tippe unten rechts auf + für eine neue Aufgabe.</p>';
  else if (view === 'upcoming') {
    for (const d of [...new Set(items.map(t => t.when))])
      list.append(heading(nice(d)), makeList(items.filter(t => t.when === d), showPlace));
  } else if (view === 'today') {
    const due = items.filter(isDue);
    const late = items.filter(t => t.when < today() && !isDue(t)), now = items.filter(t => t.when === today() && !isDue(t));
    if (due.length) list.append(heading('Jetzt fällig', 'late'), makeList(due, showPlace));
    if (late.length) list.append(heading('Überfällig', 'late'), makeList(late, showPlace));
    if (now.length) list.append(heading('Heute', 'today'), makeList(now, showPlace));
  } else list.append(makeList(items, showPlace));

  // Projekt: Hinweis "alles erledigt" nach oben holen, erledigte Aufgaben darunter
  if (type === 'project') {
    const hint = $('projects').querySelector('.allDone');
    if (hint) { list.innerHTML = ''; list.append(hint); }
    const done = data.todos.filter(t => t.done && t.project === id);
    if (done.length) list.append(heading('Erledigt'), makeList(done, false));
  }

  // Erledigt: abgeschlossene Projekte als Karten
  if (view === 'done') {
    const closed = data.projects.filter(p => p.done).sort((a, b) => b.doneAt - a.doneAt);
    if (closed.length)
      $('projects').innerHTML = '<h2>Abgeschlossene Projekte</h2><div class="cards">' + closed.map(p =>
        `<button class="card closed" data-go="project:${esc(p.id)}"><b>${ring(100)}${esc(p.name)}</b><span>${esc(new Date(p.doneAt).toLocaleDateString('de-DE'))}</span></button>`).join('') + '</div>';
  }

  // Bereich: seine Projekte als Karten
  if (type === 'area') {
    const ps = data.projects.filter(p => p.area === id && !p.done).sort(byCreated);
    let h = '<h2>Projekte</h2><div class="cards">';
    for (const p of ps) {
      const pr = progress(p.id);
      h += `<button class="card" data-go="project:${esc(p.id)}"><b>${ring(pr.pct)}${esc(p.name)}</b><span>${pr.open} offen · ${pr.pct} %</span><div class="bar"><i style="width:${pr.pct}%"></i></div></button>`;
    }
    h += `<button class="card newp" data-new="project" data-area="${esc(id)}">+ Neues Projekt</button></div>`;
    $('projects').innerHTML = h;
  }
}

function heading(text, cls = '') {
  const h = document.createElement('h2');
  h.textContent = text;
  h.className = cls;
  return h;
}

function makeList(items, showPlace) {
  const ul = document.createElement('ul');
  for (const t of items) {
    const li = document.createElement('li');
    if (t.done) li.className = 'done';
    if (isDue(t)) li.className = 'due';
    // graue Zeile unter dem Text: wohin sie gehört, und ob es eine Notiz gibt
    const info = [showPlace && placeName(t) ? highlight(placeName(t)) : '',
                  t.repeat ? repIcon + esc(repeatLabel(t.repeat, t.when)) : '',
                  t.notes ? 'Notiz' : ''].filter(Boolean).join(' · ');
    const cls = t.when === today() ? ' today' : t.when && t.when < today() && !t.done ? ' late' : '';
    li.innerHTML = `
      <button class="chk" aria-label="${t.done ? 'Als offen markieren' : 'Abhaken'}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><path d="M5 12.5l4.5 4.5L19 7"/></svg></button>
      <span class="t"><b>${highlight(t.text)}</b>${info ? `<small>${info}</small>` : ''}${isDue(t) ? '<button class="snooze" aria-label="Eine Stunde später erinnern">1 Std. später</button>' : ''}</span>
      ${person(t.who) ? badge(person(t.who)) : ''}
      <span class="dp"><span class="date${cls}">${t.remind ? bell : ''}${t.when ? esc(nice(t.when)) : '+ Datum'}${t.remind ? ' ' + esc(t.remind) : ''}</span><input type="date" value="${esc(t.when || '')}" aria-label="Datum ändern"></span>
      <button class="more" aria-label="Aufgabe bearbeiten">•••</button>`;
    li.querySelector('.chk').onclick = () => toggle(t.id);
    li.querySelector('input').onchange = e => {
      const v = e.target.value || null;
      // bei monatlicher/jährlicher Wiederholung den Stichtag mitziehen
      update(t.id, { when: v, ...(t.repeat && v ? { repeat: { ...t.repeat, anchor: parseDay(v).getDate() } } : {}) });
    };
    li.querySelector('.more').onclick = () => editTask(t.id);
    li.querySelector('.snooze')?.addEventListener('click', () => snooze(t.id));
    ul.append(li);
  }
  return ul;
}

/* ---------- 4) AKTIONEN ---------- */
function addTask(fields) {
  const t = { id: 't' + Date.now(), done: false, created: Date.now(), ...fields };
  data.todos.push(t);
  render();
  put('todos', t);
}
function toggle(id) {
  const t = data.todos.find(x => x.id === id);
  if (!t.done) {
    // Abhaken: bei Wiederholung die nächste Aufgabe anlegen
    if (t.repeat) {
      const next = { id: 't' + Date.now(), text: t.text, notes: t.notes || '', done: false, created: Date.now(),
                     when: nextDate(t), remind: t.remind || null, who: t.who || null,
                     area: t.area || null, project: t.project || null, repeat: t.repeat, nextId: null, repeatDone: null };
      data.todos.push(next);
      put('todos', next);
      Object.assign(t, { nextId: next.id, repeatDone: t.repeat, repeat: null });
    }
    t.done = true;
  } else {
    // Zurück-Abhaken: die automatisch angelegte nächste Aufgabe wieder entfernen
    if (t.repeatDone) {
      const next = data.todos.find(x => x.id === t.nextId);
      if (next && !next.done) { data.todos = data.todos.filter(x => x.id !== next.id); drop('todos', next.id); }
      Object.assign(t, { repeat: t.repeatDone, repeatDone: null, nextId: null });
    }
    t.done = false;
  }
  render();
  put('todos', t);
}
function update(id, changes) {
  const t = data.todos.find(x => x.id === id);
  Object.assign(t, changes);
  render();
  put('todos', t);
}
function removeTask(id) {
  data.todos = data.todos.filter(x => x.id !== id);
  render();
  drop('todos', id);
}

/* ---------- Dialoge ---------- */
// focus = false: Tastatur nicht sofort öffnen (sonst verdeckt sie am Handy die unteren Felder)
// sheet = true: Fenster oben statt mittig (Platz für die Tastatur darunter)
// gibt onSubmit false zurück, bleibt das Fenster offen
function openDialog(html, onSubmit, focus = true, sheet = false) {
  closeFabMenu();
  $('dlgBox').innerHTML = html;
  $('dlg').className = 'dlg open' + (sheet ? ' sheet' : '');
  $('dlg').scrollTop = 0;
  $('dlgBox').onsubmit = e => { e.preventDefault(); if (onSubmit() !== false) closeDialog(); };
  $('dlgBox').querySelector('[data-close]')?.addEventListener('click', closeDialog);
  if (focus) setTimeout(() => $('dlgBox').querySelector('input')?.focus(), 50);
}
function closeDialog() { $('dlg').className = 'dlg'; }

// Auswahlliste "Wohin?": Eingang, Bereiche mit ihren Projekten, lose Projekte
function placeOptions(keep) {   // keep: abgeschlossenes Projekt trotzdem zeigen (wenn die Aufgabe dort liegt)
  let opts = `<option value="">Eingang (nicht einsortiert)</option>`;
  for (const a of [...data.areas].sort(byCreated)) {
    opts += `<optgroup label="${esc(a.name)}"><option value="a:${esc(a.id)}">${esc(a.name)} (Bereich)</option>`;
    for (const p of data.projects.filter(p => p.area === a.id && (!p.done || p.id === keep))) opts += `<option value="p:${esc(p.id)}">${esc(p.name)}</option>`;
    opts += '</optgroup>';
  }
  const loose = data.projects.filter(p => (!p.area || !area(p.area)) && (!p.done || p.id === keep));
  if (loose.length) opts += `<optgroup label="Projekte">${loose.map(p => `<option value="p:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>`;
  return opts;
}
const whoOptions = () => `<option value="">Niemand</option>` + people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');

// Neue Aufgabe: öffnet sich über den Plus-Button.
// Wohin, Für wen und Wann sind passend zur aktuellen Ansicht vorbelegt.
function newTaskDialog() {
  const [type, id] = view.split(':');
  let when = view === 'today' ? 'today' : view === 'upcoming' ? 'tomorrow' : 'none';
  openDialog(`<h3>Neue Aufgabe</h3>
    <input id="ntText" class="big" placeholder="Was ist zu tun?" aria-label="Aufgabe" autocomplete="off">
    <label for="ntNotes">Notizen</label><textarea id="ntNotes" rows="2"></textarea>
    <label>Wann?</label>
    <div class="when" id="ntWhen">
      <button type="button" data-w="none">Ohne Datum</button>
      <button type="button" data-w="today">Heute</button>
      <button type="button" data-w="tomorrow">Morgen</button>
      <label data-w="pick" style="margin:0;font-weight:400;color:inherit">Datum: <input type="date" id="ntDate" aria-label="Datum wählen"></label>
    </div>
    <label for="ntTime">Erinnerung (Uhrzeit)</label><input id="ntTime" type="time">
    ${repeatFields('nt')}
    <label for="ntWho">Für wen?</label><select id="ntWho">${whoOptions()}</select>
    <label for="ntPlace">Wohin?</label><select id="ntPlace">${placeOptions()}</select>
    <div class="btns"><button type="button" data-close>Abbrechen</button><button class="ok">Sichern</button></div>`,
    () => {
      const text = $('ntText').value.trim();
      if (!text) { $('ntText').focus(); return false; }
      const place = $('ntPlace').value;
      const remind = $('ntTime').value || null;
      let date = when === 'today' ? today() : when === 'tomorrow' ? tomorrow() : when === 'pick' ? ($('ntDate').value || null) : null;
      if ((remind || $('ntRep').value) && !date) date = today();   // Uhrzeit/Wiederholung ohne Datum = ab heute
      addTask({
        repeat: readRepeat('nt', date), nextId: null, repeatDone: null,
        text,
        notes: $('ntNotes').value.trim(),
        when: date,
        remind,
        who: $('ntWho').value || null,
        area: place.startsWith('a:') ? place.slice(2) : null,
        project: place.startsWith('p:') ? place.slice(2) : null
      });
    }, true, true);

  $('ntPlace').value = type === 'area' ? 'a:' + id : type === 'project' ? 'p:' + id : '';
  $('ntWho').value = type === 'person' ? id : '';
  wireRepeat('nt', null);
  const mark = () => $('ntWhen').querySelectorAll('[data-w]').forEach(b => b.classList.toggle('on', b.dataset.w === when));
  $('ntWhen').onclick = e => { const b = e.target.closest('button[data-w]'); if (b) { when = b.dataset.w; mark(); } };
  $('ntDate').onchange = () => { when = $('ntDate').value ? 'pick' : 'none'; mark(); };
  mark();
}

// Roter Hinweis oben, wenn Erinnerungen fällig sind
function renderDue() {
  const due = data.todos.filter(isDue);
  const b = $('dueBanner');
  b.hidden = !due.length;
  document.title = (due.length ? `(${due.length}) ` : '') + 'Familien To-dos';
  if (!due.length) return;
  b.innerHTML = bell.replace('class="bell"', '') +
    `<div><b>${due.length === 1 ? '1 Erinnerung fällig' : due.length + ' Erinnerungen fällig'}</b><small></small></div>` +
    (view === 'today' ? '' : '<button data-go="today">Ansehen</button>');
  b.querySelector('small').textContent = due.map(t => t.text).join(' · ');
}

/* ---------- Plus-Button & Menü ---------- */
function openFabMenu() {
  $('fabMenu').classList.add('open'); $('fabShade').classList.add('open');
  $('fab').classList.add('open'); $('fab').setAttribute('aria-expanded', 'true');
}
function closeFabMenu() {
  $('fabMenu').classList.remove('open'); $('fabShade').classList.remove('open');
  $('fab').classList.remove('open'); $('fab').setAttribute('aria-expanded', 'false');
}
function confirmDialog(text, onYes, label = 'Löschen', title = 'Sicher?') {
  openDialog(`<h3>${esc(title)}</h3><p>${esc(text)}</p>
    <div class="btns"><button type="button" data-close>Abbrechen</button><button class="ok" ${label === 'Löschen' ? 'style="background:var(--late)"' : ''}>${esc(label)}</button></div>`, onYes);
}

/* ---------- Projekt abschließen ----------
   Ein abgeschlossenes Projekt verschwindet aus Seitenleiste und Bereich
   und steht unter "Erledigt". Offene Aufgaben werden dabei mit abgehakt. */
function finishProject(id) {
  const p = project(id);
  const open = data.todos.filter(t => t.project === id && !t.done);
  const doIt = () => {
    open.forEach(t => { t.done = true; put('todos', t); });
    Object.assign(p, { done: true, doneAt: Date.now() });
    put('projects', p);
    render();
  };
  if (!open.length) return doIt();
  confirmDialog(`Noch ${open.length === 1 ? '1 offene Aufgabe' : open.length + ' offene Aufgaben'}. ${open.length === 1 ? 'Sie wird' : 'Sie werden'} beim Abschließen mit abgehakt.`,
    doIt, 'Abschließen', 'Projekt abschließen?');
}
function reopenProject(id) {
  const p = project(id);
  Object.assign(p, { done: false, doneAt: null });
  put('projects', p);
  render();
}

// Aufgabe bearbeiten: Text, Ort (Bereich/Projekt), Datum, löschen
function editTask(id) {
  const t = data.todos.find(x => x.id === id);
  const cur = t.project ? 'p:' + t.project : t.area ? 'a:' + t.area : '';
  openDialog(`<h3>Aufgabe</h3>
    <label for="dlgText">Text</label><input id="dlgText" value="${esc(t.text)}">
    <label for="dlgNotes">Notizen</label><textarea id="dlgNotes" rows="2">${esc(t.notes || '')}</textarea>
    <label for="dlgWho">Für wen?</label><select id="dlgWho">${whoOptions()}</select>
    <label for="dlgPlace">Wohin?</label><select id="dlgPlace">${placeOptions(t.project)}</select>
    <label for="dlgDate">Datum</label><input id="dlgDate" type="date" value="${esc(t.when || '')}">
    <label for="dlgTime">Erinnerung (Uhrzeit)</label><input id="dlgTime" type="time" value="${esc(t.remind || '')}">
    ${t.done ? '' : repeatFields('dlg')}
    <div class="btns"><button type="button" class="bad" id="dlgDel">Löschen</button><button type="button" data-close>Abbrechen</button><button class="ok">Speichern</button></div>`,
    () => {
      const place = $('dlgPlace').value;
      const remind = $('dlgTime').value || null;
      const wantsRepeat = !t.done && $('dlgRep').value;
      const date = $('dlgDate').value || (remind || wantsRepeat ? today() : null);
      update(id, {
        text: $('dlgText').value.trim() || t.text,
        notes: $('dlgNotes').value.trim(),
        when: date,
        ...(t.done ? {} : { repeat: readRepeat('dlg', date) }),
        remind,
        who: $('dlgWho').value || null,
        area: place.startsWith('a:') ? place.slice(2) : null,
        project: place.startsWith('p:') ? place.slice(2) : null
      });
    }, false);
  $('dlgPlace').value = cur;
  $('dlgWho').value = t.who || '';
  if (!t.done) wireRepeat('dlg', t.repeat);
  $('dlgDel').onclick = () => { closeDialog(); removeTask(id); };
}

// Bereich anlegen oder bearbeiten
function editArea(id) {
  const a = id ? area(id) : null;
  openDialog(`<h3>${a ? 'Bereich bearbeiten' : 'Neuer Bereich'}</h3>
    <label for="dlgName">Name</label><input id="dlgName" placeholder="z. B. Familie, Arbeit, Zuhause" value="${esc(a?.name || '')}">
    <div class="btns">${a ? '<button type="button" class="bad" id="dlgDel">Löschen</button>' : ''}<button type="button" data-close>Abbrechen</button><button class="ok">${a ? 'Speichern' : 'Anlegen'}</button></div>`,
    () => {
      const name = $('dlgName').value.trim();
      if (!name) return;
      const item = a ? { ...a, name } : { id: 'a' + Date.now(), name, created: Date.now() };
      if (a) Object.assign(a, item); else data.areas.push(item);
      put('areas', item);
      view = 'area:' + item.id;
      render();
    });
  if (a) $('dlgDel').onclick = () => confirmDialog(
    `Bereich „${a.name}“ löschen? Seine Aufgaben landen im Eingang, seine Projekte bleiben ohne Bereich erhalten.`,
    () => {
      data.todos.filter(t => t.area === id).forEach(t => { t.area = null; put('todos', t); });
      data.projects.filter(p => p.area === id).forEach(p => { p.area = null; put('projects', p); });
      data.areas = data.areas.filter(x => x.id !== id);
      drop('areas', id);
      view = 'inbox';
      render();
    });
}

// Projekt anlegen oder bearbeiten
function editProject(id, presetArea) {
  const p = id ? project(id) : null;
  const opts = `<option value="">Ohne Bereich</option>` +
    [...data.areas].sort(byCreated).map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  openDialog(`<h3>${p ? 'Projekt bearbeiten' : 'Neues Projekt'}</h3>
    <label for="dlgName">Name</label><input id="dlgName" placeholder="z. B. Renovierung Wohnzimmer" value="${esc(p?.name || '')}">
    <label for="dlgArea">Bereich</label><select id="dlgArea">${opts}</select>
    <div class="btns">${p ? '<button type="button" class="bad" id="dlgDel">Löschen</button>' : ''}<button type="button" data-close>Abbrechen</button><button class="ok">${p ? 'Speichern' : 'Anlegen'}</button></div>`,
    () => {
      const name = $('dlgName').value.trim();
      if (!name) return;
      const areaId = $('dlgArea').value || null;
      const item = p ? { ...p, name, area: areaId } : { id: 'p' + Date.now(), name, area: areaId, created: Date.now() };
      if (p) Object.assign(p, item); else data.projects.push(item);
      put('projects', item);
      view = 'project:' + item.id;
      render();
    });
  $('dlgArea').value = p?.area || presetArea || '';
  if (p) $('dlgDel').onclick = () => {
    const n = data.todos.filter(t => t.project === id).length;
    confirmDialog(`Projekt „${p.name}“ und seine ${n} Aufgaben löschen?`, () => {
      data.todos.filter(t => t.project === id).forEach(t => drop('todos', t.id));
      data.todos = data.todos.filter(t => t.project !== id);
      data.projects = data.projects.filter(x => x.id !== id);
      drop('projects', id);
      view = p.area && area(p.area) ? 'area:' + p.area : 'today';
      render();
    });
  };
}

/* ---------- Speichern: Supabase ----------
   Alle Einträge liegen in EINER Tabelle "items":
     id, household_id (euer Haushalt), kind ('todos'|'areas'|'projects'), data (alle Felder)
   Wer was sehen darf, regelt die Datenbank selbst (Row Level Security):
   nur angemeldete Mitglieder des Haushalts.

   Änderungen gehen zuerst in eine Warteschlange (queue) und werden dann
   gesendet. Ist man offline, bleiben sie dort und werden später nachgeholt. */
const CFG = window.APP_CONFIG || {};
let sb = null;                 // Supabase-Verbindung
let householdId = null;        // euer Haushalt
const K = { cache: 'ft.cache', queue: 'ft.queue', hh: 'ft.household' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
let queue = store.get(K.queue) || [];
const defaults = {
  todos: { notes: '', repeat: null, nextId: null, repeatDone: null, remind: null, when: null, area: null, project: null, who: null, done: false },
  areas: {},
  projects: { area: null, done: false, doneAt: null }
};

function setStatus(text) { $('status').textContent = text; }
function saveCache() { store.set(K.cache, data); }

function put(coll, item) {
  const { id, ...fields } = item;
  queue.push({ op: 'upsert', id, kind: coll, data: fields });
  store.set(K.queue, queue);
  saveCache();
  flush();
}
function drop(coll, id) {
  queue.push({ op: 'delete', id });
  store.set(K.queue, queue);
  saveCache();
  flush();
}

// Warteschlange der Reihe nach an Supabase senden
let flushing = false, retryTimer = null;
async function flush() {
  if (flushing || !sb || !householdId) return;
  flushing = true;
  try {
    while (queue.length) {
      const j = queue[0];
      const res = j.op === 'upsert'
        ? await sb.from('items').upsert({ id: j.id, household_id: householdId, kind: j.kind, data: j.data, updated_at: new Date().toISOString() })
        : await sb.from('items').delete().eq('id', j.id);
      if (res.error) throw res.error;
      queue.shift();
      store.set(K.queue, queue);
    }
    setStatus('Gespeichert');
  } catch (e) {
    setStatus(navigator.onLine === false ? 'Offline – Änderungen werden später gespeichert' : 'Speichern gerade nicht möglich – neuer Versuch läuft');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(flush, 15000);
  } finally {
    flushing = false;
  }
}
addEventListener('online', flush);

// Eine Zeile aus der Datenbank in die App-Daten übernehmen
function applyRow(r) {
  if (!defaults[r.kind]) return;
  const item = { id: r.id, ...defaults[r.kind], ...(r.data || {}) };
  for (const c of Object.keys(defaults)) if (c !== r.kind) data[c] = data[c].filter(x => x.id !== r.id);
  const list = data[r.kind], i = list.findIndex(x => x.id === r.id);
  if (i < 0) list.push(item); else list[i] = item;
}
function removeRow(id) {
  for (const c of Object.keys(defaults)) data[c] = data[c].filter(x => x.id !== id);
}
// noch nicht gesendete eigene Änderungen wieder obendrauf legen
function applyQueue() {
  for (const j of queue) j.op === 'upsert' ? applyRow({ id: j.id, kind: j.kind, data: j.data }) : removeRow(j.id);
}

// Alles vom Server laden (beim Start und beim Zurückkehren zur App)
async function loadAll() {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data: page, error } = await sb.from('items').select('id,kind,data').eq('household_id', householdId).range(from, from + 999);
    if (error) throw error;
    rows.push(...page);
    if (page.length < 1000) break;
  }
  data.todos = []; data.areas = []; data.projects = [];
  rows.forEach(applyRow);
  applyQueue();
  saveCache();
  render();
}

// Live-Updates: Änderungen von anderen Familienmitgliedern sofort anzeigen
function subscribe() {
  sb.channel('items-' + householdId)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'items', filter: 'household_id=eq.' + householdId }, p => { applyRow(p.new); saveCache(); render(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'items', filter: 'household_id=eq.' + householdId }, p => { applyRow(p.new); saveCache(); render(); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'items' }, p => { if (p.old && p.old.id) { removeRow(p.old.id); saveCache(); render(); } })
    .subscribe();
}

/* ---------- Bedienelemente verbinden ---------- */
function go(key) {
  view = key;
  if (key !== 'search') { query = ''; $('q').value = ''; }
  render();
  $('nav').classList.remove('open');
  $('shade').classList.remove('open');
  window.scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const v = e.target.closest('[data-v]'), g = e.target.closest('[data-go]'), n = e.target.closest('[data-new]');
  if (v) go(v.dataset.v);
  else if (g) go(g.dataset.go);
  else if (n) n.dataset.new === 'area' ? editArea() : editProject(null, n.dataset.area);
});
// •••-Menü oben rechts
function closeActs() { $('actMenu').classList.remove('open'); $('actBtn').setAttribute('aria-expanded', 'false'); }
$('actBtn').onclick = e => {
  e.stopPropagation();
  const open = !$('actMenu').classList.contains('open');
  $('actMenu').classList.toggle('open', open);
  $('actBtn').setAttribute('aria-expanded', String(open));
};
document.addEventListener('click', e => { if (!e.target.closest('#acts')) closeActs(); });
$('finishBtn').onclick = () => {
  closeActs();
  const id = view.split(':')[1];
  project(id).done ? reopenProject(id) : finishProject(id);
};
document.addEventListener('click', e => { if (e.target.closest('[data-finish]')) finishProject(view.split(':')[1]); });
$('editBtn').onclick = () => {
  closeActs();
  const [type, id] = view.split(':');
  type === 'area' ? editArea(id) : editProject(id);
};
// Schnellsuche: Ergebnisse erscheinen beim Tippen
$('q').addEventListener('input', () => {
  query = $('q').value.trim();
  view = query ? 'search' : 'today';
  render();
});
// Enter/Suchen am Handy: Menü schließen, damit man die Treffer sieht
$('searchForm').addEventListener('submit', e => {
  e.preventDefault();
  $('q').blur();
  $('nav').classList.remove('open'); $('shade').classList.remove('open');
});
$('searchBtn').onclick = () => { $('nav').classList.add('open'); $('shade').classList.add('open'); setTimeout(() => $('q').focus(), 50); };
$('menu').onclick = () => { $('nav').classList.add('open'); $('shade').classList.add('open'); };
$('shade').onclick = () => { $('nav').classList.remove('open'); $('shade').classList.remove('open'); };
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) closeDialog(); });
addEventListener('keydown', e => { if (e.key === 'Escape') { closeDialog(); closeFabMenu(); } });

// Plus-Button: Menü auf/zu; Menüpunkte öffnen das passende Fenster
$('fab').onclick = () => $('fabMenu').classList.contains('open') ? closeFabMenu() : openFabMenu();
$('fabShade').onclick = closeFabMenu;
$('fabMenu').onclick = e => {
  const b = e.target.closest('[data-make]');
  if (!b) return;
  const [type, id] = view.split(':');
  if (b.dataset.make === 'task') newTaskDialog();
  if (b.dataset.make === 'project') editProject(null, type === 'area' ? id : null);
  if (b.dataset.make === 'area') editArea();
};
$('clearDone').addEventListener('click', () => confirmDialog('Alle erledigten Aufgaben endgültig löschen?', () => {
  data.todos.filter(t => t.done).forEach(t => drop('todos', t.id));
  data.todos = data.todos.filter(t => !t.done);
  render();
}));

/* ---------- Fällige Erinnerungen prüfen ----------
   Alle 20 Sekunden und beim Zurückkehren zur App neu zeichnen,
   aber nur, wenn sich etwas geändert hat. */
let lastDue = '';
function checkDue() {
  const key = data.todos.filter(isDue).map(t => t.id).join() + '|' + today();
  if (key !== lastDue) { lastDue = key; render(); }
}
setInterval(checkDue, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDue(); });

/* ---------- Anmeldung & Start ---------- */
function showLogin(msg) {
  document.body.classList.add('locked');
  $('loginMsg').textContent = msg || '';
  $('loginBtn').disabled = false;
}
function showApp() { document.body.classList.remove('locked'); }

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginBtn').disabled = true;
  $('loginMsg').textContent = 'Anmelden …';
  const { data: res, error } = await sb.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPw').value });
  $('loginPw').value = '';
  if (error) return showLogin(error.status === 400 ? 'E-Mail oder Passwort stimmt nicht.' : 'Anmelden gerade nicht möglich. Bist du online?');
  boot(res.user);
});

$('logout').addEventListener('click', () => {
  const pending = queue.length;
  confirmDialog(pending
    ? `Es gibt noch ${pending} nicht gespeicherte Änderungen. Beim Abmelden gehen sie verloren.`
    : 'Abmelden? Die Aufgaben werden von diesem Gerät entfernt, bleiben aber in der Datenbank.', async () => {
    await sb.auth.signOut();
    for (const k of Object.values(K)) store.del(k);
    queue = []; householdId = null;
    data.todos = []; data.areas = []; data.projects = [];
    render();
    showLogin('Abgemeldet.');
  }, 'Abmelden', 'Abmelden');
});

async function boot(user) {
  // 1) Haushalt herausfinden (offline: letzten bekannten nehmen)
  const { data: m, error } = await sb.from('members').select('household_id').eq('user_id', user.id).maybeSingle();
  if (m) { householdId = m.household_id; store.set(K.hh, householdId); }
  else if (error) householdId = store.get(K.hh);
  if (!householdId) return showLogin(error
    ? 'Die Datenbank verweigert den Zugriff (' + (error.message || error.code || 'unbekannter Fehler') + '). Ist 01_schema.sql vollständig ausgeführt?'
    : 'Dein Konto ist noch keinem Haushalt zugeordnet. Bitte Matthias fragen.');

  // 2) sofort aus dem Zwischenspeicher anzeigen, dann frisch laden
  const cached = store.get(K.cache);
  if (cached) Object.assign(data, cached);
  showApp();
  render();
  try { await loadAll(); setStatus(queue.length ? 'Speichere …' : 'Gespeichert'); }
  catch (e) { setStatus('Offline – zeige gespeicherten Stand'); }
  subscribe();
  flush();
}

// beim Zurückkehren zur App: neu laden und Fälligkeiten prüfen
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && householdId) loadAll().catch(() => {}).then(flush);
});

(async function start() {
  if (!window.supabase || !CFG.supabaseUrl || CFG.supabaseUrl.includes('DEIN-PROJEKT')) {
    return showLogin('Die App ist noch nicht eingerichtet: In config.js fehlen Supabase-Adresse und Schlüssel.');
  }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ft.auth' }
  });
  const { data: { session } } = await sb.auth.getSession();
  if (session) boot(session.user); else showLogin();
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') showLogin(); });
})();

// Offline-Fähigkeit und "Zum Home-Bildschirm"
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
