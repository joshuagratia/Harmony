import { addDays, iso, m2t, pad, t2m } from './dates';
import type { Cat } from './types';

export interface Parsed {
  title: string;
  date: string;
  start: string;
  end: string;
  all: boolean;
  place: string;
  cat: Cat;
}

const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const SW = ['jumapili', 'jumatatu', 'jumanne', 'jumatano', 'alhamisi', 'ijumaa', 'jumamosi'];
const MON = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

export function guessCat(t: string): Cat {
  if (/reunion|rencontre|entretien|audience|conseil|point avec|briefing/.test(t)) return 'reunion';
  if (/remise|echeance|deadline|rendre|depot|date limite/.test(t)) return 'ech';
  if (/mission|voyage|vol |deplacement|aeroport/.test(t)) return 'depl';
  if (/bloc|travail de fond|redaction|rediger|concentration/.test(t)) return 'focus';
  if (/famille|anniversaire|eglise|culte|messe|sport|mariage|deuil|matanga|dejeuner|diner|dentiste|medecin/.test(t)) return 'perso';
  return 'travail';
}

/**
 * Comprend une phrase en français (et quelques mots de lingala et de swahili) :
 * « Réunion avec le DG jeudi 10 h à la Gombe », « lobi 9h culte », « Remise du rapport le 3 décembre à 16h30 ».
 */
export function parseQuick(raw: string, now: Date = new Date(), fallbackDate?: string, opts: { noPlace?: boolean } = {}): Parsed {
  const today = iso(now);
  let s = ' ' + raw.normalize('NFC').trim() + ' ';
  let t = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/’/g, "'");
  const cat = guessCat(t);
  const take = (re: RegExp) => {
    const m = re.exec(t);
    if (m) {
      const a = m.index, b = a + m[0].length, sp = ' '.repeat(b - a);
      t = t.slice(0, a) + sp + t.slice(b);
      s = s.slice(0, a) + sp + s.slice(b);
    }
    return m;
  };
  let date: Date | null = null, m: RegExpExecArray | null, start: string | null = null, end: string | null = null, all = false;
  if (take(/\bapres[- ]demain\b/)) date = addDays(now, 2);
  else if (take(/\b(aujourd'hui|lelo|leo)\b/)) date = now;
  else if (take(/\b(demain|lobi|kesho)\b/)) date = addDays(now, 1);
  if ((m = take(new RegExp('\\b(?:le )?(\\d{1,2})(?:er)? (' + MON.join('|') + ')(?: (\\d{4}))?\\b')))) {
    const y = m[3] ? +m[3] : now.getFullYear();
    let d = new Date(y, MON.indexOf(m[2]), +m[1]);
    if (!m[3] && iso(d) < today) d = new Date(y + 1, MON.indexOf(m[2]), +m[1]);
    date = d;
  } else if ((m = take(/\b(?:le )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : now.getFullYear();
    let d = new Date(y, +m[2] - 1, +m[1]);
    if (!m[3] && iso(d) < today) d = new Date(y + 1, +m[2] - 1, +m[1]);
    date = d;
  } else if (!date && (m = take(new RegExp('\\b(?:le |ce )?(' + DOW.join('|') + '|' + SW.join('|') + ')( prochain)?\\b')))) {
    let i = DOW.indexOf(m[1]);
    if (i < 0) i = SW.indexOf(m[1]);
    let dl = (i - now.getDay() + 7) % 7;
    if (m[2] && dl === 0) dl = 7;
    date = addDays(now, dl);
  }
  if ((m = take(/\b(?:de |a |des |vers )?(\d{1,2}) ?(?:h|:) ?(\d{2})?(?: ?(?:a|-|jusqu'a) ?(\d{1,2}) ?(?:h|:) ?(\d{2})?)?\b/))) {
    if (+m[1] < 24) {
      start = pad(+m[1]) + ':' + (m[2] || '00');
      if (m[3] && +m[3] < 24) end = pad(+m[3]) + ':' + (m[4] || '00');
    }
  } else if (take(/\b(a )?midi\b/)) start = '12:00';
  if (take(/\btoute la journee\b/)) all = true;
  if (start && !end) end = m2t(t2m(start) + 60);
  let place = '';
  const pm = /\s(a la |a l'|au |aux |chez |a )([a-z].*?)\s*$/.exec(t);
  if (!opts.noPlace && pm && pm[2].trim().length > 1) {
    const at = pm.index + 1 + pm[1].length;
    place = (pm[1] === 'a la ' ? 'la ' : pm[1] === "a l'" ? 'l’' : '') + s.slice(at).replace(/\s+/g, ' ').trim();
    s = s.slice(0, pm.index);
  }
  let title = s.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) title = title.replace(/\s+(le|la|de|du|à|a|ce|pour|et|,)$/i, '').replace(/^(le|de|à|a)\s+/i, '').trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);
  if (!start && !all && cat === 'depl') all = true;
  return {
    title: title || raw.trim(),
    date: iso(date || (fallbackDate ? new Date(fallbackDate + 'T12:00:00') : now)),
    start: start || '09:00',
    end: end || '10:00',
    all,
    place: place.charAt(0).toUpperCase() + place.slice(1),
    cat,
  };
}

/** Lignes commençant par « - », « * », « à faire » ou « action » → tâches. */
export function localTasks(txt: string) {
  return txt
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^([-*•]|à faire|a faire|action)/i.test(l))
    .map((l) => l.replace(/^([-*•]|à faire\s*:?|a faire\s*:?|action\s*:?)\s*/i, '').slice(0, 200))
    .filter(Boolean);
}
