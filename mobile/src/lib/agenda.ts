import {
  CATS, ZONES, addDays, departure, findFreeSlot, fmtLong, hfr, holidayOf, iso, occursOn, parseISO, shownEnd, shownStart, t2m,
} from './dates';
import { BILL_CATS, billDatesBetween, billGroups, dueLabel, fmtMoney } from './bills';
import type { Birthday, Cat, DevEv, Ev, State } from './types';

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** Anniversaires du jour (le 29 février est fêté le 28 les années non bissextiles). */
export function birthdaysOn(list: Birthday[], d: string) {
  const md = d.slice(5);
  return list.filter((b) => b.md === md || (b.md === '02-29' && md === '02-28' && !leap(+d.slice(0, 4))));
}

export interface Item {
  key: string;
  kind: 'ev' | 'dev' | 'hol' | 'bill' | 'bday';
  id: string;
  date: string; // date de l'occurrence
  title: string;
  all: boolean;
  start?: string; // heure affichée (fuseau de l'utilisateur)
  end?: string;
  place?: string;
  tone: Cat | 'hol' | 'ext';
  meta: string;
  prop?: boolean;
  focus?: boolean;
  locked?: boolean;
  depart?: string | null;
}

export interface ViewOpts {
  unlocked: boolean;
  noHol?: boolean;
  query?: string;
}

/** Tous les éléments d'une journée : nos événements, ceux du téléphone et le jour férié. */
export function itemsOn(st: State, d: string, dev: DevEv[], o: ViewOpts): Item[] {
  const vis = new Set(st.cals.filter((c) => c.on).map((c) => c.id));
  const q = (o.query || '').trim().toLowerCase();
  const z = st.set.zone;
  const out: Item[] = [];
  for (const e of st.events) {
    if (!vis.has(e.cal || 'perso') || !occursOn(e, d)) continue;
    const locked = !!e.conf && !o.unlocked;
    const title = locked ? 'Rendez-vous confidentiel' : e.title;
    if (q && (locked || !(e.title + ' ' + (e.place || '') + ' ' + (e.notes || '')).toLowerCase().includes(q))) continue;
    out.push({
      key: e.id + d,
      kind: 'ev',
      id: e.id,
      date: d,
      title,
      all: !!e.all,
      start: e.all ? undefined : shownStart(e, z),
      end: e.all ? undefined : shownEnd(e, z),
      place: locked ? undefined : e.place,
      tone: e.cat,
      meta: locked ? 'Confidentiel' : metaOf(st, e),
      prop: e.stat === 'prop',
      focus: e.cat === 'focus',
      locked,
      depart: departure(e, z, st.set.rush),
    });
  }
  for (const b of st.bills) {
    if (!billDatesBetween(b, d, d).length) continue;
    if (q && !(b.name + ' ' + (b.payee || '')).toLowerCase().includes(q)) continue;
    out.push({
      key: 'bill' + b.id + d, kind: 'bill', id: b.id, date: d, title: 'À payer : ' + b.name, all: true, tone: 'ech',
      meta: [fmtMoney(b.amount, b.cur), b.method, b.payee].filter(Boolean).join(' · ') || BILL_CATS[b.cat],
    });
  }
  for (const x of dev) {
    if (x.date !== d) continue;
    if (q && !(x.title + ' ' + (x.place || '')).toLowerCase().includes(q)) continue;
    out.push({ key: x.id, kind: 'dev', id: x.devId, date: d, title: x.title, all: !!x.all, start: x.start, end: x.end, place: x.place, tone: 'ext', meta: x.calTitle });
  }
  out.sort((a, b) => (b.all ? 1 : 0) - (a.all ? 1 : 0) || t2m(a.start) - t2m(b.start));
  if (st.set.bdays && !o.noHol) {
    for (const b of birthdaysOn(st.bdays || [], d)) {
      if (q && !b.name.toLowerCase().includes(q)) continue;
      const age = b.year ? +d.slice(0, 4) - b.year : null;
      out.unshift({ key: 'bday' + b.cid + d, kind: 'bday', id: b.cid, date: d, title: `Anniversaire : ${b.name}${age && age > 0 && age < 130 ? ` (${age} ans)` : ''}`, all: true, tone: 'perso', meta: b.phone ? 'Toucher pour lui écrire sur WhatsApp' : 'Contact du téléphone' });
    }
  }
  const h = st.set.hol && !o.noHol && !q ? holidayOf(d) : null;
  if (h) out.unshift({ key: 'hol' + d, kind: 'hol', id: 'hol' + d, date: d, title: h, all: true, tone: 'hol', meta: 'Jour férié' });
  return out;
}

export function metaOf(st: State, e: Ev) {
  const p: string[] = [CATS[e.cat]];
  if (e.place) p.push(e.place);
  const cal = st.cals.find((c) => c.id === e.cal);
  if (cal) p.push(cal.name);
  if (!e.all && e.zone && e.zone !== st.set.zone && e.start) p.push(`${hfr(e.start)} heure de ${ZONES[e.zone].name}`);
  if (e.rep) p.push(e.rep === 'w' ? 'chaque semaine' : 'chaque mois');
  if (e.stat === 'prop') p.push('à valider');
  if (e.conf) p.push('confidentiel');
  return p.join(' · ');
}

/** Plages occupées d'une journée, en minutes, pour la recherche de créneaux. */
export function busyOn(st: State, d: string, dev: DevEv[]): [number, number][] {
  return itemsOn(st, d, dev, { unlocked: true, noHol: true })
    .filter((i) => !i.all)
    .map((i) => [t2m(i.start), Math.max(t2m(i.end), t2m(i.start) + 15)] as [number, number]);
}
export function blockedDay(st: State, d: string, dev: DevEv[]) {
  if (holidayOf(d)) return true;
  return itemsOn(st, d, dev, { unlocked: true, noHol: true }).some((i) => i.all && i.tone === 'depl');
}

export function freeSlots(st: State, dev: DevEv[], dur: number, from: Date, n = 8) {
  const out: [string, number, number][] = [];
  const extra: Record<string, [number, number][]> = {};
  for (let i = 0; i < n; i++) {
    const s = findFreeSlot(dur, from, null, (d) => [...busyOn(st, d, dev), ...(extra[d] || [])], (d) => blockedDay(st, d, dev));
    if (!s) break;
    out.push(s);
    (extra[s[0]] = extra[s[0]] || []).push([s[1], s[2]]);
  }
  return out;
}

/** Texte du briefing du jour (lu à voix haute si demandé). */
export function briefing(st: State, dev: DevEv[], unlocked: boolean, now = new Date()) {
  const d = iso(now), h = now.getHours();
  const L = [`${h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'}. Nous sommes ${fmtLong(now)}.`];
  const items = itemsOn(st, d, dev, { unlocked });
  const hol = items.find((i) => i.kind === 'hol');
  if (hol) L.push(`Jour férié : ${hol.title}.`);
  const list = items.filter((i) => i.kind !== 'hol');
  L.push(list.length ? `Vous avez ${list.length} élément${list.length > 1 ? 's' : ''} à l’agenda aujourd’hui :` : 'Votre journée est libre.');
  for (const i of list) {
    L.push(`- ${i.all ? 'Toute la journée' : hfr(i.start!)} : ${i.title}${i.place ? ', ' + i.place : ''}${i.prop ? ' (à valider)' : ''}${i.depart ? '. Partez à ' + hfr(i.depart) : ''}.`);
  }
  const ech: string[] = [];
  for (let k = 1; k <= 3; k++) {
    const s = iso(addDays(now, k));
    for (const i of itemsOn(st, s, dev, { unlocked, noHol: true })) if (i.tone === 'ech') ech.push(`${i.title}, ${fmtLong(parseISO(s)).split(' ')[0]}`);
  }
  if (ech.length) L.push('Échéances des trois prochains jours : ' + ech.join(' ; ') + '.');
  const fer: string[] = [];
  for (let k = 1; k <= 7; k++) {
    const s = iso(addDays(now, k)), x = holidayOf(s);
    if (x && st.set.hol) fer.push(`${x}, ${fmtLong(parseISO(s))}`);
  }
  if (fer.length) L.push('Jour férié à venir : ' + fer.join(' ; ') + '.');
  const bg = billGroups(st, d);
  const soon = [...bg.late, ...bg.week.filter((b) => b.due <= iso(addDays(now, 3)))];
  if (soon.length) L.push('Paiements : ' + soon.map((b) => `${b.name}${b.amount ? ' ' + fmtMoney(b.amount, b.cur) : ''}, ${dueLabel(b.due, d)}`).join(' ; ') + '.');
  const pins = st.notes.filter((n) => n.pin && (!n.conf || unlocked));
  if (pins.length) L.push('Notes épinglées : ' + pins.map((n) => n.title || 'Sans titre').join(' ; ') + '.');
  const open = st.tasks.filter((t) => !t.done);
  L.push(open.length ? `${open.length} tâche${open.length > 1 ? 's' : ''} à suivre, dont : ${open.slice(0, 3).map((t) => t.text).join(' ; ')}.` : 'Aucune tâche en attente.');
  return L.join('\n');
}

/** Lignes de contexte envoyées à l'assistant (les éléments confidentiels verrouillés restent masqués). */
export function contextLines(st: State, dev: DevEv[], unlocked: boolean, now = new Date()) {
  const L: string[] = [];
  for (let k = -7; k <= 30; k++) {
    const s = iso(addDays(now, k));
    for (const i of itemsOn(st, s, dev, { unlocked })) {
      const when = i.all ? 'journée' : `${i.start}-${i.end}`;
      if (i.kind === 'hol') L.push(`${s} | jour férié : ${i.title}`);
      else if (i.locked) L.push(`${s} | ${when} | occupé (confidentiel)`);
      else if (i.kind === 'dev') L.push(`${s} | ${when} | ${i.title} | calendrier ${i.meta} (lecture seule)`);
      else L.push(`${s} | ${when} | ${i.title} | id=${i.id}${st.events.find((e) => e.id === i.id)?.rep ? ' | récurrent' : ''}${i.place ? ' | ' + i.place : ''} | ${CATS[i.tone as Cat] ?? ''}`);
    }
  }
  return L.slice(0, 400).join('\n');
}

/** Export au format iCalendar (importable dans Google Agenda, Outlook, Apple Calendrier). */
export function toICS(st: State) {
  const esc = (x: string) => x.replace(/[\\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const TZ = { kin: 'Africa/Kinshasa', lub: 'Africa/Lubumbashi' } as const;
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Harmony//FR'];
  for (const e of st.events) {
    if (e.conf) continue;
    const d = e.date.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:${e.id}@harmonie`, 'SUMMARY:' + esc(e.title));
    if (e.all) L.push('DTSTART;VALUE=DATE:' + d);
    else {
      const tz = TZ[e.zone || 'kin'];
      L.push(`DTSTART;TZID=${tz}:${d}T${e.start!.replace(':', '')}00`, `DTEND;TZID=${tz}:${d}T${(e.end || e.start)!.replace(':', '')}00`);
    }
    if (e.place) L.push('LOCATION:' + esc(e.place));
    if (e.notes) L.push('DESCRIPTION:' + esc(e.notes));
    if (e.rep) L.push('RRULE:FREQ=' + (e.rep === 'w' ? 'WEEKLY' : 'MONTHLY'));
    for (const x of e.skip || []) L.push(e.all ? `EXDATE;VALUE=DATE:${x.replace(/-/g, '')}` : `EXDATE;TZID=${TZ[e.zone || 'kin']}:${x.replace(/-/g, '')}T${e.start!.replace(':', '')}00`);
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

/** Sépare une occurrence d'un événement répété : retourne la copie indépendante. */
export function detachOccurrence(st: State, id: string, occ: string): Ev | null {
  const raw = st.events.find((e) => e.id === id);
  if (!raw) return null;
  raw.skip = [...(raw.skip || []), occ];
  const { skip: _s, rep: _r, ...rest } = raw;
  const copy: Ev = { ...rest, id: Math.random().toString(36).slice(2, 10), date: occ };
  st.events.push(copy);
  return copy;
}

/** Décale une occurrence (minutes, jours). Les répétitions deviennent une exception. */
export function shiftEvent(st: State, id: string, occ: string, minutes: number, days = 0) {
  let e = st.events.find((x) => x.id === id);
  if (!e) return;
  if (e.rep) e = detachOccurrence(st, id, occ)!;
  if (days) e.date = iso(addDays(parseISO(e.date), days));
  if (!e.all && minutes) {
    const s = t2m(e.start) + minutes, en = t2m(e.end || e.start) + minutes;
    if (s >= 0 && en <= 1440) {
      e.start = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      e.end = `${String(Math.floor(en / 60)).padStart(2, '0')}:${String(en % 60).padStart(2, '0')}`;
    }
  }
}
