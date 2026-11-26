import type { Cat, Ev, Zone } from './types';

export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const dayNum = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
export const t2m = (t?: string) => {
  const [h, m] = (t || '0:0').split(':').map(Number);
  return h * 60 + m;
};
export const m2t = (m: number) => {
  m = ((m % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
export const hfr = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${h} h${m ? ' ' + pad(m) : ''}`;
};
export const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const isDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(parseISO(s).getTime());
export const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
export const todayISO = () => iso(new Date());
export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_C = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
/** Formats français écrits à la main : Intl n'est pas complet sur tous les téléphones Android. */
export const fmtLong = (d: Date) => `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
export const fmtShort = (d: Date) => `${JOURS_C[d.getDay()]} ${d.getDate()} ${MOIS_C[d.getMonth()]}`;
export const fmtMonth = (d: Date) => `${MOIS[d.getMonth()]} ${d.getFullYear()}`;
export const fmtDayMonth = (d: Date) => `${d.getDate()} ${MOIS[d.getMonth()]}`;
export const dayName = (d: Date) => JOURS[d.getDay()];
export const dayShort = (d: Date) => JOURS_C[d.getDay()];

export const CATS: Record<Cat, string> = {
  travail: 'Travail',
  reunion: 'Réunion',
  perso: 'Personnel',
  depl: 'Déplacement',
  ech: 'Échéance',
  focus: 'Bloc protégé',
};
/** Nuances de gris, du noir au gris clair. */
export const CAT_TONE: Record<Cat | 'hol' | 'ext', string> = {
  ech: '#000000',
  reunion: '#1f1f1f',
  travail: '#3a3a3a',
  depl: '#5c5c5c',
  perso: '#808080',
  focus: '#a3a3a3',
  hol: '#bdbdbd',
  ext: '#6e6e6e',
};

export const ZONES: Record<Zone, { name: string; off: number; utc: string }> = {
  kin: { name: 'Kinshasa', off: 0, utc: '+01:00' },
  lub: { name: 'Lubumbashi', off: 60, utc: '+02:00' },
};

/** Jours fériés légaux, ordonnance n° 23/042 du 30 mars 2023. */
export const HOLIDAYS: [string, string][] = [
  ['01-01', 'Nouvel an'],
  ['01-04', 'Martyrs de l’indépendance'],
  ['01-16', 'Héros national L.-D. Kabila'],
  ['01-17', 'Héros national P.-E. Lumumba'],
  ['04-06', 'Journée du combat de Simon Kimbangu'],
  ['05-01', 'Fête du travail'],
  ['05-17', 'Libération'],
  ['06-30', 'Indépendance'],
  ['08-01', 'Fête des parents'],
  ['08-02', 'Génocide congolais (Genocost)'],
  ['12-25', 'Noël'],
];
export const holidayOf = (d: string) => HOLIDAYS.find((h) => h[0] === d.slice(5))?.[1] ?? null;

/** L'événement a-t-il lieu ce jour-là ? */
export function occursOn(e: Ev, d: string) {
  if (e.skip?.includes(d)) return false;
  if (e.date === d) return true;
  if (!e.rep || d < e.date) return false;
  if (e.rep === 'w') return (dayNum(d) - dayNum(e.date)) % 7 === 0;
  return d.slice(8) === e.date.slice(8);
}

/** Décalage d'affichage (minutes) entre le fuseau de l'événement et celui de l'utilisateur. */
export const zoneShift = (e: { zone?: Zone }, viewer: Zone) => ZONES[viewer].off - ZONES[e.zone || 'kin'].off;
export const shownStart = (e: Ev, viewer: Zone) => m2t(t2m(e.start) + zoneShift(e, viewer));
export const shownEnd = (e: Ev, viewer: Zone) => m2t(t2m(e.end || e.start) + zoneShift(e, viewer));

/** Instant réel (absolu) d'une occurrence, quel que soit le fuseau du téléphone. */
export function instantOf(date: string, time: string, zone: Zone = 'kin') {
  return new Date(`${date}T${time}:00${ZONES[zone].utc}`);
}

/** Heure de départ conseillée, avec la marge d'embouteillages aux heures de pointe. */
export function departure(e: Ev, viewer: Zone, rush: number) {
  if (e.all || !e.travel) return null;
  const s = t2m(shownStart(e, viewer));
  const peak = (s >= 390 && s <= 570) || (s >= 930 && s <= 1140);
  return m2t(s - e.travel - (peak ? rush : 0));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** Créneau libre (jours ouvrables, 8 h – 18 h) ; `busy(d)` donne les plages occupées [début, fin] en minutes. */
export function findFreeSlot(
  dur: number,
  from: Date,
  until: string | null,
  busy: (d: string) => [number, number][],
  blockedDay: (d: string) => boolean,
): [string, number, number] | null {
  const nowM = from.getHours() * 60 + from.getMinutes();
  const lim = until || iso(addDays(from, 21));
  for (let i = 0; i < 90; i++) {
    const dd = addDays(from, i);
    const s = iso(dd);
    if (s > lim) break;
    const w = dd.getDay();
    if (w === 0 || w === 6 || blockedDay(s)) continue;
    const b = [...busy(s)].sort((x, y) => x[0] - y[0]);
    let cur = i === 0 ? Math.max(480, Math.ceil((nowM + 15) / 30) * 30) : 480;
    for (const [a, z] of [...b, [1080, 1080] as [number, number]]) {
      if (a - cur >= dur && cur + dur <= 1080) return [s, cur, cur + dur];
      cur = Math.max(cur, z);
      if (cur % 30) cur += 30 - (cur % 30);
    }
  }
  return null;
}
