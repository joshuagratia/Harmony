// Tests de la logique de l'agenda (sans téléphone) : npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./.build/dates.js');
const { parseQuick, localTasks } = require('./.build/parse.js');
const A = require('./.build/agenda.js');
const { seedState } = require('./.build/seed.js');

const mardi = new Date(2026, 10, 24, 14, 0); // mardi 24 novembre 2026, 14 h

test('analyse des phrases en français, lingala et swahili', () => {
  let p = parseQuick('Réunion avec le DG jeudi 10h à la Gombe', mardi);
  assert.deepEqual([p.title, p.date, p.start, p.end, p.place, p.cat], ['Réunion avec le DG', '2026-11-26', '10:00', '11:00', 'La Gombe', 'reunion']);
  p = parseQuick('lobi 9h culte', mardi);
  assert.deepEqual([p.title, p.date, p.start, p.cat], ['Culte', '2026-11-25', '09:00', 'perso']);
  p = parseQuick('kesho saa 8h30 mkutano', mardi);
  assert.equal(p.date, '2026-11-25');
  assert.equal(p.start, '08:30');
  p = parseQuick('Remise du rapport le 3 décembre à 16h30', mardi);
  assert.deepEqual([p.date, p.start, p.cat], ['2026-12-03', '16:30', 'ech']);
  p = parseQuick('Mission Goma lundi prochain', mardi);
  assert.deepEqual([p.date, p.all, p.cat], ['2026-11-30', true, 'depl']);
  p = parseQuick('rdv dentiste 15/01 à 11h', mardi);
  assert.equal(p.date, '2027-01-15');
  p = parseQuick('Bloc rédaction vendredi 8h-11h', mardi);
  assert.deepEqual([p.start, p.end, p.cat], ['08:00', '11:00', 'focus']);
});

test('tâches repérées dans des notes', () => {
  assert.deepEqual(localTasks('Bonjour\n- appeler Paul\nà faire : envoyer la note\nrien'), ['appeler Paul', 'envoyer la note']);
});

test('répétitions et exceptions', () => {
  const e = { id: 'a', title: 'Cabinet', date: '2026-11-23', start: '08:30', end: '09:30', cat: 'reunion', cal: 'perso', rep: 'w', skip: ['2026-11-30'] };
  assert.equal(D.occursOn(e, '2026-11-23'), true);
  assert.equal(D.occursOn(e, '2026-11-30'), false);
  assert.equal(D.occursOn(e, '2026-12-07'), true);
  assert.equal(D.occursOn(e, '2026-12-08'), false);
  const m = { ...e, rep: 'm', skip: [] };
  assert.equal(D.occursOn(m, '2027-01-23'), true);
});

test('fuseaux de Kinshasa et Lubumbashi', () => {
  const e = { id: 'b', title: 'Audience', date: '2026-11-27', start: '10:00', end: '11:00', zone: 'lub', cat: 'reunion', cal: 'perso' };
  assert.equal(D.shownStart(e, 'kin'), '09:00');
  assert.equal(D.shownStart(e, 'lub'), '10:00');
  assert.equal(D.instantOf('2026-11-27', '10:00', 'lub').toISOString(), '2026-11-27T08:00:00.000Z');
  assert.equal(D.instantOf('2026-11-27', '10:00', 'kin').toISOString(), '2026-11-27T09:00:00.000Z');
});

test('heure de départ avec embouteillages', () => {
  const e = { id: 'c', title: 'x', date: '2026-11-24', start: '08:30', end: '09:30', travel: 25, cat: 'reunion', cal: 'perso' };
  assert.equal(D.departure(e, 'kin', 30), '07:35');
  assert.equal(D.departure({ ...e, start: '11:00' }, 'kin', 30), '10:35');
});

test('jours fériés de la RDC', () => {
  assert.equal(D.holidayOf('2026-06-30'), 'Indépendance');
  assert.equal(D.holidayOf('2026-08-02'), 'Génocide congolais (Genocost)');
  assert.equal(D.holidayOf('2026-06-29'), null);
});

test('recherche de créneau libre et planification', () => {
  const st = seedState(mardi);
  st.events = [{ id: 'x', title: 'Occupé', date: '2026-11-25', start: '08:00', end: '12:00', cat: 'travail', cal: 'perso' }];
  const slot = D.findFreeSlot(120, new Date(2026, 10, 25, 7, 0), null, (d) => A.busyOn(st, d, []), (d) => A.blockedDay(st, d, []));
  assert.deepEqual(slot, ['2026-11-25', 720, 840]);
  const s = A.freeSlots(st, [], 60, new Date(2026, 10, 25, 7, 0), 3);
  assert.equal(s.length, 3);
  assert.ok(s.every(([d, a]) => !(d === '2026-11-25' && a < 720)));
});

test('occurrence détachée et décalage', () => {
  const st = seedState(mardi);
  const cab = st.events.find((e) => e.rep === 'w');
  A.shiftEvent(st, cab.id, '2026-11-30', 60);
  assert.ok(cab.skip.includes('2026-11-30'));
  const copy = st.events.find((e) => e.date === '2026-11-30' && e.title === 'Réunion de cabinet');
  assert.equal(copy.start, '09:30');
  assert.equal(copy.rep, undefined);
});

test('briefing et export iCalendar', () => {
  const st = seedState(mardi);
  const b = A.briefing(st, [], false, mardi);
  assert.match(b, /Nous sommes mardi 24 novembre/);
  const ics = A.toICS(st);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /RRULE:FREQ=WEEKLY/);
});

test('les éléments confidentiels restent masqués', () => {
  const st = seedState(mardi);
  st.events.push({ id: 'z', title: 'Secret', date: '2026-11-24', start: '18:00', end: '19:00', cat: 'reunion', cal: 'perso', conf: true });
  const it = A.itemsOn(st, '2026-11-24', [], { unlocked: false }).find((i) => i.id === 'z');
  assert.equal(it.title, 'Rendez-vous confidentiel');
  assert.ok(!A.contextLines(st, [], false, mardi).includes('Secret'));
  assert.ok(!A.toICS(st).includes('Secret'));
});
