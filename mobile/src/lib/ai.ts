import type { Cat, State } from './types';
import { isDate, isTime, m2t, t2m } from './dates';

/**
 * L'assistant passe par un petit serveur (dossier server-ia) qui garde la clé de l'API Claude.
 * Sans serveur configuré, l'application fonctionne entièrement, avec l'analyse locale des phrases.
 */
export const aiReady = (st: State) => !!st.set.aiUrl.trim();

async function call<T>(st: State, body: Record<string, unknown>): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(st.set.aiUrl.replace(/\/+$/, '') + '/v1/agenda', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-app-key': st.set.aiKey },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(r.status === 429 ? 'Trop de demandes : réessayez dans un instant.' : `Erreur du serveur (${r.status}).`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const CATS: Cat[] = ['travail', 'reunion', 'perso', 'depl', 'ech', 'focus'];

export async function aiParse(st: State, text: string, today: string, weekday: string) {
  const r = await call<{ title?: unknown; date?: unknown; start?: unknown; end?: unknown; allDay?: unknown; place?: unknown; category?: unknown }>(st, {
    task: 'parse', text, today, weekday, zone: st.set.zone,
  });
  if (typeof r.title !== 'string' || typeof r.date !== 'string' || !isDate(r.date)) throw new Error('format');
  const start = typeof r.start === 'string' && isTime(r.start) ? r.start : '09:00';
  const end = typeof r.end === 'string' && isTime(r.end) ? r.end : m2t(t2m(start) + 60);
  return {
    title: r.title.slice(0, 120),
    date: r.date,
    start,
    end,
    all: r.allDay === true,
    place: typeof r.place === 'string' ? r.place.slice(0, 120) : '',
    cat: CATS.includes(r.category as Cat) ? (r.category as Cat) : 'travail',
  };
}

export async function aiTasks(st: State, text: string, meeting: boolean) {
  const r = await call<{ resume?: unknown; taches?: unknown }>(st, { task: 'resume', text, meeting });
  return {
    resume: typeof r.resume === 'string' ? r.resume.trim() : '',
    taches: Array.isArray(r.taches) ? r.taches.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 200)) : [],
  };
}

export type AiAction =
  | { type: 'creer'; title: string; date: string; start?: string; end?: string; allDay?: boolean; place?: string; category?: string }
  | { type: 'deplacer'; id: string; occ: string; date: string; start: string; end: string }
  | { type: 'supprimer'; id: string; occ: string }
  | { type: 'tache'; text: string };

export async function aiAssistant(st: State, question: string, context: string, now: Date, today: string, weekday: string) {
  const r = await call<{ reponse?: unknown; actions?: unknown }>(st, {
    task: 'assistant',
    question,
    context,
    tasks: st.tasks.filter((t) => !t.done).map((t) => t.text),
    today,
    weekday,
    now: m2t(now.getHours() * 60 + now.getMinutes()),
    zone: st.set.zone,
  });
  const ids = new Set(st.events.map((e) => e.id));
  const ok = (a: any): a is AiAction =>
    !!a &&
    ((a.type === 'creer' && typeof a.title === 'string' && isDate(a.date) && (a.allDay === true || (isTime(a.start) && isTime(a.end)))) ||
      (a.type === 'deplacer' && ids.has(a.id) && isDate(a.occ) && isDate(a.date) && isTime(a.start) && isTime(a.end)) ||
      (a.type === 'supprimer' && ids.has(a.id) && isDate(a.occ)) ||
      (a.type === 'tache' && typeof a.text === 'string' && !!a.text.trim()));
  return {
    reponse: typeof r.reponse === 'string' ? r.reponse : 'Voici ce que je propose.',
    actions: (Array.isArray(r.actions) ? r.actions : []).filter(ok).slice(0, 10) as AiAction[],
  };
}
