import { addDays, iso, parseISO, uid } from './dates';
import { parseQuick } from './parse';
import type { State, Task, TaskList, TaskRep } from './types';

export const PRIOS: Record<1 | 2 | 3 | 4, string> = { 1: 'Urgente', 2: 'Haute', 3: 'Moyenne', 4: 'Normale' };
export const REPS: [TaskRep, string][] = [['', 'Aucune'], ['d', 'Chaque jour'], ['wd', 'Jours ouvrables'], ['w', 'Chaque semaine'], ['m', 'Chaque mois']];
export const INBOX = 'inbox';

const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface ParsedTask {
  text: string;
  list?: string;
  newList?: string;
  prio?: 1 | 2 | 3 | 4;
  due?: string;
  time?: string;
  dur?: number;
  rep?: TaskRep;
}

/**
 * Saisie rapide d'une tâche, à la manière de Todoist :
 * « Appeler le protocole demain 10h !1 #Cabinet pendant 30 min », « Revue de presse chaque jour 7h30 ».
 */
export function parseTask(raw: string, lists: TaskList[], now = new Date()): ParsedTask {
  let s = ' ' + raw.trim() + ' ';
  const out: ParsedTask = { text: '' };
  const cut = (re: RegExp) => {
    const m = re.exec(s);
    if (m) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
    return m;
  };
  let m = cut(/\s!([1-4])(?=\s)/);
  if (m) out.prio = +m[1] as 1 | 2 | 3 | 4;
  else if (cut(/\s(urgent|urgente)(?=\s)/i)) out.prio = 1;
  m = cut(/\s#([\p{L}\d_-]+)(?=\s)/u);
  if (m) {
    const found = lists.find((l) => norm(l.name).replace(/\s+/g, '') === norm(m![1]));
    if (found) out.list = found.id;
    else out.newList = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  }
  if (cut(/\s(chaque jour|tous les jours|quotidien(ne)?|kila siku|mokolo na mokolo)(?=\s)/i)) out.rep = 'd';
  else if (cut(/\s(jours ouvrables|en semaine|du lundi au vendredi)(?=\s)/i)) out.rep = 'wd';
  else if (cut(/\s(chaque semaine|toutes les semaines|hebdomadaire)(?=\s)/i)) out.rep = 'w';
  else if (cut(/\s(chaque mois|tous les mois|mensuel(le)?)(?=\s)/i)) out.rep = 'm';
  m = cut(/\s(?:pendant|duree|durée)\s+(\d+)\s*(min|minutes|h|heures?)(?=\s)/i);
  if (m) out.dur = Math.min(600, +m[1] * (/^h/i.test(m[2]) ? 60 : 1));
  const t = norm(s);
  const hasDate = /\b(aujourd'hui|aujourd’hui|demain|apres[- ]demain|lelo|leo|lobi|kesho|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|jumatatu|jumanne|jumatano|alhamisi|ijumaa|jumamosi|jumapili|\d{1,2}\/\d{1,2}|\d{1,2}(er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))\b/.test(t);
  const hasTime = /\b\d{1,2} ?(h|:) ?\d{0,2}\b|\bmidi\b/.test(t);
  const p = parseQuick(s, now, undefined, { noPlace: true });
  out.text = p.title.slice(0, 200);
  if (hasDate || hasTime || out.rep) out.due = hasDate ? p.date : iso(now);
  if (hasTime) out.time = p.start;
  if (out.time && !out.dur) out.dur = 30;
  return out;
}

/** Prochaine échéance d'une tâche répétée, strictement après l'échéance actuelle et pas avant aujourd'hui. */
export function nextDue(rep: TaskRep, due: string, today: string) {
  let d = parseISO(due);
  const step = () => {
    if (rep === 'd') d = addDays(d, 1);
    else if (rep === 'wd') {
      do d = addDays(d, 1);
      while (d.getDay() === 0 || d.getDay() === 6);
    } else if (rep === 'w') d = addDays(d, 7);
    else {
      const day = parseISO(due).getDate();
      const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
      d = new Date(n.getFullYear(), n.getMonth(), Math.min(day, last));
    }
  };
  step();
  while (iso(d) < today) step();
  return iso(d);
}

/** Coche une tâche. Une tâche répétée passe à sa prochaine échéance, sous-tâches remises à zéro. */
export function completeTask(st: State, id: string, today: string) {
  const t = st.tasks.find((x) => x.id === id);
  if (!t) return;
  if (t.done) {
    t.done = false;
    delete t.doneAt;
    return;
  }
  if (t.rep) {
    t.due = nextDue(t.rep, t.due || today, today);
    t.doing = false;
    t.sub?.forEach((x) => (x.done = false));
    return;
  }
  t.done = true;
  t.doing = false;
  t.doneAt = Date.now();
}

export const prioOf = (t: Task) => t.prio || 4;
const byPrio = (a: Task, b: Task) => prioOf(a) - prioOf(b) || (a.time || '99').localeCompare(b.time || '99') || a.text.localeCompare(b.text);

/** Tâches d'aujourd'hui : en retard puis du jour, par priorité. */
export function todayTasks(st: State, today: string) {
  const open = st.tasks.filter((t) => !t.done && t.due && t.due <= today);
  return { late: open.filter((t) => t.due! < today).sort(byPrio), today: open.filter((t) => t.due === today).sort(byPrio) };
}

/** À venir, jour par jour, puis les tâches sans date. */
export function upcomingTasks(st: State, today: string, days = 14) {
  const groups: [string, Task[]][] = [];
  for (let i = 1; i <= days; i++) {
    const d = iso(addDays(parseISO(today), i));
    const l = st.tasks.filter((t) => !t.done && t.due === d).sort(byPrio);
    if (l.length) groups.push([d, l]);
  }
  const later = st.tasks.filter((t) => !t.done && t.due && t.due > iso(addDays(parseISO(today), days))).sort((a, b) => a.due!.localeCompare(b.due!));
  const none = st.tasks.filter((t) => !t.done && !t.due).sort(byPrio);
  return { groups, later, none };
}

export const tasksOfList = (st: State, list: string) =>
  st.tasks.filter((t) => (t.list || INBOX) === list).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || byPrio(a, b));

export type Status = 'todo' | 'doing' | 'done';
export const statusOf = (t: Task): Status => (t.done ? 'done' : t.doing ? 'doing' : 'todo');
export function setStatus(st: State, id: string, s: Status, today: string) {
  const t = st.tasks.find((x) => x.id === id);
  if (!t) return;
  if (s === 'done') {
    if (!t.done) completeTask(st, id, today);
    return;
  }
  t.done = false;
  delete t.doneAt;
  t.doing = s === 'doing';
}

export function addTaskFromText(st: State, raw: string, now = new Date(), defaults: Partial<Task> = {}) {
  const p = parseTask(raw, st.lists, now);
  if (!p.text) return null;
  let list = p.list ?? defaults.list;
  if (p.newList) {
    list = uid();
    st.lists.push({ id: list, name: p.newList });
  }
  const t: Task = { id: uid(), text: p.text, ...defaults };
  if (list && list !== INBOX) t.list = list;
  else delete t.list;
  if (p.prio && p.prio < 4) t.prio = p.prio;
  if (p.due) t.due = p.due;
  if (p.time) t.time = p.time;
  if (p.dur) t.dur = p.dur;
  if (p.rep) t.rep = p.rep;
  st.tasks.unshift(t);
  return t;
}
