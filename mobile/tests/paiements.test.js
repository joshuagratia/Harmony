// Tests des rappels de paiement : factures, loyers, frais.
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('./.build/bills.js');
const A = require('./.build/agenda.js');
const { seedState } = require('./.build/seed.js');

test('échéances répétées', () => {
  assert.equal(B.nextBillDue('m', '2026-01-31', 31), '2026-02-28');
  assert.equal(B.nextBillDue('m', '2026-02-28', 31), '2026-03-31'); // le jour voulu revient
  assert.equal(B.nextBillDue('q', '2026-11-15'), '2027-02-15');
  assert.equal(B.nextBillDue('y', '2026-11-26'), '2027-11-26');
  assert.equal(B.nextBillDue('w', '2026-11-26'), '2026-12-03');
  const b = { id: 'l', name: 'Loyer', cat: 'loyer', cur: 'USD', amount: 350, due: '2026-12-01', rep: 'm', remind: 3, history: [] };
  assert.deepEqual(B.billDatesBetween(b, '2026-12-01', '2027-02-28'), ['2026-12-01', '2027-01-01', '2027-02-01']);
});

test('payer, annuler, clore', () => {
  const st = seedState(new Date(2026, 10, 26, 10));
  const loyer = st.bills.find((b) => b.cat === 'loyer');
  const before = loyer.due;
  B.markPaid(st, loyer.id, '2026-11-26');
  assert.notEqual(loyer.due, before);
  assert.equal(loyer.history[0].amount, 350);
  B.undoPaid(st, loyer.id);
  assert.equal(loyer.due, before);
  st.bills.push({ id: 'u', name: 'Amende', cat: 'autre', cur: 'CDF', amount: 10000, due: '2026-11-27', rep: '', remind: 0, history: [] });
  B.markPaid(st, 'u', '2026-11-26');
  assert.ok(st.bills.find((b) => b.id === 'u').closed);
});

test('groupes, libellés, montants', () => {
  const st = seedState(new Date(2026, 10, 26, 10));
  const g = B.billGroups(st, '2026-11-26');
  assert.equal(g.late.length, 1); // l'eau, en retard d'un jour
  assert.equal(B.dueLabel('2026-11-25', '2026-11-26'), 'en retard d’un jour');
  assert.equal(B.dueLabel('2026-11-29', '2026-11-26'), 'dans 3 jours');
  assert.equal(B.fmtMoney(45000, 'CDF'), '45 000 FC');
  assert.equal(B.fmtMoney(39.5, 'USD'), '39,50 USD');
  const m = B.monthTotals(st, '2026-11');
  assert.ok(m.toPay.CDF >= 45000 && m.nToPay >= 2);
});

test('rappels et affichage dans l’agenda', () => {
  const b = { id: 'x', name: 'Internet', cat: 'net', cur: 'USD', amount: 39, due: '2026-12-05', rep: 'm', remind: 3, history: [] };
  assert.deepEqual(B.billReminderDays(b).map((r) => r.day), ['2026-12-02', '2026-12-05']);
  const st = seedState(new Date(2026, 10, 26, 10));
  st.bills = [b];
  const it = A.itemsOn(st, '2026-12-05', [], { unlocked: true });
  assert.ok(it.some((i) => i.kind === 'bill' && i.title === 'À payer : Internet'));
  assert.match(A.briefing({ ...st, bills: [{ ...b, due: '2026-11-27' }] }, [], true, new Date(2026, 10, 26, 8)), /Paiements : Internet/);
});
