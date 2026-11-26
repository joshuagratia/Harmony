import { addDays, dayNum, iso, parseISO } from './dates';
import type { Bill, BillCat, Currency, PayRep, State } from './types';

export const BILL_CATS: Record<BillCat, string> = {
  loyer: 'Loyer',
  elec: 'Électricité',
  eau: 'Eau',
  net: 'Internet et téléphone',
  ecole: 'Frais scolaires',
  sante: 'Santé et assurance',
  credit: 'Crédit et dette',
  abo: 'Abonnement',
  transport: 'Transport',
  autre: 'Autre',
};
export const PAY_REPS: [PayRep, string][] = [['', 'Une seule fois'], ['w', 'Chaque semaine'], ['m', 'Chaque mois'], ['q', 'Chaque trimestre'], ['y', 'Chaque année']];
export const CURRENCIES: [Currency, string][] = [['USD', 'USD'], ['CDF', 'Francs congolais'], ['EUR', 'Euros'], ['XAF', 'Francs CFA']];
export const METHODS = ['M-Pesa', 'Airtel Money', 'Orange Money', 'Banque', 'Carte', 'Espèces'];
export const REMINDS: [number, string][] = [[0, 'Le jour même'], [1, '1 jour avant'], [3, '3 jours avant'], [7, '1 semaine avant']];

const SYM: Record<Currency, string> = { USD: 'USD', CDF: 'FC', EUR: '€', XAF: 'FCFA' };
/** 350 USD, 120 000 FC, 45,50 €. */
export function fmtMoney(n: number | undefined, cur: Currency) {
  if (n == null || isNaN(n)) return '';
  const whole = Math.abs(n % 1) < 1e-9;
  const s = n.toFixed(whole ? 0 : 2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${s} ${SYM[cur]}`;
}

/** Même jour du mois, ramené au dernier jour si le mois est plus court (31 → 28 février). */
function addMonths(d: string, n: number, day: number) {
  const x = parseISO(d);
  const first = new Date(x.getFullYear(), x.getMonth() + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return iso(new Date(first.getFullYear(), first.getMonth(), Math.min(day, last)));
}

/** Échéance suivante d'une facture répétée. `anchor` garde le jour du mois voulu (ex. le 31). */
export function nextBillDue(rep: PayRep, due: string, anchor?: number) {
  const day = anchor ?? parseISO(due).getDate();
  if (rep === 'w') return iso(addDays(parseISO(due), 7));
  if (rep === 'm') return addMonths(due, 1, day);
  if (rep === 'q') return addMonths(due, 3, day);
  if (rep === 'y') return addMonths(due, 12, day);
  return due;
}

/** Échéances d'une facture entre deux dates (incluses), à partir de sa prochaine échéance. */
export function billDatesBetween(b: Bill, from: string, to: string, max = 60) {
  const out: string[] = [];
  if (b.closed) return out;
  const anchor = b.day ?? parseISO(b.due).getDate();
  let d = b.due;
  for (let i = 0; i < max && d <= to; i++) {
    if (d >= from) out.push(d);
    if (!b.rep) break;
    d = nextBillDue(b.rep, d, anchor);
  }
  return out;
}

export const daysUntil = (due: string, today: string) => dayNum(due) - dayNum(today);
export function dueLabel(due: string, today: string) {
  const n = daysUntil(due, today);
  if (n < 0) return n === -1 ? 'en retard d’un jour' : `en retard de ${-n} jours`;
  if (n === 0) return 'aujourd’hui';
  if (n === 1) return 'demain';
  return `dans ${n} jours`;
}

/** À payer : en retard, cette semaine, plus tard (prochaine échéance de chaque facture). */
export function billGroups(st: State, today: string) {
  const open = st.bills.filter((b) => !b.closed).sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  return {
    late: open.filter((b) => b.due < today),
    week: open.filter((b) => b.due >= today && daysUntil(b.due, today) <= 7),
    later: open.filter((b) => daysUntil(b.due, today) > 7),
  };
}

/** Marque l'échéance en cours comme payée et passe à la suivante (ou clôt un paiement unique). */
export function markPaid(st: State, id: string, today: string, amount?: number) {
  const b = st.bills.find((x) => x.id === id);
  if (!b || b.closed) return;
  b.history = [{ date: today, amount: amount ?? b.amount, period: b.due, ...(b.method ? { method: b.method } : {}) }, ...(b.history || [])].slice(0, 60);
  if (b.rep) {
    const anchor = b.day ?? parseISO(b.due).getDate();
    b.due = nextBillDue(b.rep, b.due, anchor);
  } else b.closed = true;
}

/** Annule le dernier paiement enregistré. */
export function undoPaid(st: State, id: string) {
  const b = st.bills.find((x) => x.id === id);
  if (!b || !b.history?.length) return;
  const [last, ...rest] = b.history;
  b.history = rest;
  b.due = last.period;
  b.closed = false;
}

export type Totals = Partial<Record<Currency, number>>;
const add = (t: Totals, cur: Currency, n?: number) => {
  if (n != null && !isNaN(n)) t[cur] = (t[cur] || 0) + n;
};
/** Totaux du mois, par devise (aucune conversion) : reste à payer et déjà payé. */
export function monthTotals(st: State, month: string /* AAAA-MM */) {
  const from = month + '-01';
  const last = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate();
  const to = `${month}-${String(last).padStart(2, '0')}`;
  const toPay: Totals = {}, paid: Totals = {};
  let nToPay = 0;
  for (const b of st.bills) {
    for (const d of billDatesBetween(b, from, to)) {
      void d;
      add(toPay, b.cur, b.amount);
      nToPay++;
    }
    for (const h of b.history || []) if (h.date >= from && h.date <= to) add(paid, b.cur, h.amount);
  }
  return { toPay, paid, nToPay };
}
export const fmtTotals = (t: Totals) =>
  (Object.keys(t) as Currency[]).map((c) => fmtMoney(t[c], c)).join(' + ') || '0';

/** Rappels : `remind` jours avant à 9 h, puis le jour même à 9 h. */
export function billReminderDays(b: Bill) {
  if (b.closed) return [];
  const out: { day: string; label: string }[] = [];
  const due = parseISO(b.due);
  if (b.remind > 0) out.push({ day: iso(addDays(due, -b.remind)), label: b.remind === 1 ? 'demain' : `dans ${b.remind} jours` });
  out.push({ day: b.due, label: 'aujourd’hui' });
  return out;
}
