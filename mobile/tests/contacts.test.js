// Tests des liens WhatsApp et des anniversaires.
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('./.build/whatsapp.js');
const A = require('./.build/agenda.js');
const { seedState } = require('./.build/seed.js');

test('numéros pour WhatsApp', () => {
  assert.equal(W.waNumber('0812 345 678'), '243812345678');
  assert.equal(W.waNumber('+243 99 123 4567'), '243991234567');
  assert.equal(W.waNumber('00243 81 234 5678'), '243812345678');
  assert.equal(W.waNumber('812345678'), '243812345678');
  assert.equal(W.waNumber('+33 6 12 34 56 78'), '33612345678');
  assert.equal(W.waNumber('12'), null);
  assert.equal(W.waLink('Bonjour à tous', '0812345678'), 'https://wa.me/243812345678?text=Bonjour%20%C3%A0%20tous');
  assert.equal(W.waLink('Salut'), 'https://wa.me/?text=Salut');
});

test('messages d’invitation et de rappel', () => {
  const m = W.eventMessage({ name: 'Paul Mbuyi' }, { title: 'Réunion de cabinet', when: 'jeudi 26 novembre à 10 h', place: 'Gombe' }, 'invite');
  assert.match(m, /^Bonjour Paul,/);
  assert.match(m, /Lieu : Gombe/);
  assert.match(W.eventMessage(null, { title: 'X', when: 'demain' }, 'rappel'), /petit rappel/);
});

test('anniversaires dans l’agenda', () => {
  const st = seedState(new Date(2026, 10, 26, 10));
  st.bdays = [{ cid: '1', name: 'Grâce Ilunga', md: '11-26', year: 1990, phone: '0812345678' }, { cid: '2', name: 'Né un 29 février', md: '02-29' }];
  const it = A.itemsOn(st, '2026-11-26', [], { unlocked: true });
  assert.ok(it.some((i) => i.kind === 'bday' && i.title === 'Anniversaire : Grâce Ilunga (36 ans)'));
  assert.equal(A.birthdaysOn(st.bdays, '2027-02-28').length, 1); // année non bissextile
  assert.equal(A.birthdaysOn(st.bdays, '2028-02-28').length, 0);
  assert.equal(A.birthdaysOn(st.bdays, '2028-02-29').length, 1);
  st.set.bdays = false;
  assert.ok(!A.itemsOn(st, '2026-11-26', [], { unlocked: true }).some((i) => i.kind === 'bday'));
});
