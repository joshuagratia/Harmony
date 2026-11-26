// Tests des tâches (Todoist), des pages à blocs (Notion) et du fil de la journée (Structured).
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('./.build/tasks.js');
const B = require('./.build/blocks.js');
const { dayPlan, firstGap } = require('./.build/day.js');
const { seedState } = require('./.build/seed.js');

const mardi = new Date(2026, 10, 24, 9, 0);
const lists = [{ id: 'inbox', name: 'Boîte de réception' }, { id: 'cabinet', name: 'Cabinet' }];

test('saisie rapide d’une tâche', () => {
  let p = T.parseTask('Appeler le protocole demain 10h !1 #Cabinet pendant 45 min', lists, mardi);
  assert.deepEqual(p, { text: 'Appeler le protocole', prio: 1, list: 'cabinet', due: '2026-11-25', time: '10:00', dur: 45 });
  p = T.parseTask('Revue de presse chaque jour 7h30', lists, mardi);
  assert.deepEqual([p.text, p.rep, p.due, p.time], ['Revue de presse', 'd', '2026-11-24', '07:30']);
  p = T.parseTask('Écrire à la DG #Projets', lists, mardi);
  assert.equal(p.text, 'Écrire à la DG');
  assert.equal(p.newList, 'Projets');
  assert.equal(p.due, undefined);
});

test('tâches répétées', () => {
  assert.equal(T.nextDue('d', '2026-11-24', '2026-11-24'), '2026-11-25');
  assert.equal(T.nextDue('wd', '2026-11-27', '2026-11-27'), '2026-11-30'); // vendredi → lundi
  assert.equal(T.nextDue('w', '2026-11-10', '2026-11-24'), '2026-11-24');
  assert.equal(T.nextDue('m', '2026-01-31', '2026-01-31'), '2026-02-28');
  const st = seedState(mardi);
  const sport = st.tasks.find((t) => t.rep === 'd');
  T.completeTask(st, sport.id, '2026-11-24');
  assert.equal(sport.due, '2026-11-25');
  assert.ok(!sport.done);
});

test('vues Aujourd’hui, À venir, tableau', () => {
  const st = seedState(mardi);
  const v = T.todayTasks(st, '2026-11-24');
  assert.equal(v.late.length, 1);
  assert.equal(v.today[0].prio, 1);
  const u = T.upcomingTasks(st, '2026-11-24');
  assert.ok(u.groups.length >= 1 && u.none.length === 1);
  const t = st.tasks[0];
  T.setStatus(st, t.id, 'doing', '2026-11-24');
  assert.equal(T.statusOf(t), 'doing');
  T.setStatus(st, t.id, 'done', '2026-11-24');
  assert.equal(T.statusOf(t), 'done');
});

test('pages à blocs', () => {
  const body = '# Titre\n- [ ] A\n- [x] B\n- puce\n1. un\n> cite\n---\nTexte avec **gras** et [[Autre page]]';
  const k = B.parseBlocks(body).map((b) => b.kind);
  assert.deepEqual(k, ['h1', 'check', 'check', 'bullet', 'num', 'quote', 'hr', 'p']);
  assert.equal(B.toggleLine(body, 1).split('\n')[1], '- [x] A');
  assert.deepEqual(B.spans('Texte avec **gras** et [[Autre page]]').map((s) => s.bold ? 'B' : s.link ? 'L' : 'T'), ['T', 'B', 'T', 'L']);
  assert.deepEqual(B.checkStats(body), { total: 2, done: 1 });
  assert.ok(B.TEMPLATES.find((t) => t.id === 'alerte').body('').includes('Recommandations'));
});

test('fil de la journée avec temps libres', () => {
  const st = seedState(mardi);
  const p = dayPlan(st, [], '2026-11-24', false);
  const kinds = p.rows.filter((r) => r.type === 'step').map((r) => r.step.kind);
  assert.ok(kinds.includes('task') && kinds.includes('ev'));
  assert.ok(p.rows.some((r) => r.type === 'gap'));
  const steps = p.rows.filter((r) => r.type === 'step').map((r) => r.step);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].a >= steps[i - 1].a);
  assert.ok(p.toPlace.length >= 2); // en retard + sans heure
  const g = firstGap(steps, 60, 9 * 60);
  assert.ok(g !== null && !steps.some((s) => s.a < g + 60 && s.b > g));
});
