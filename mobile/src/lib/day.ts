import { itemsOn } from './agenda';
import { CATS, CAT_TONE, m2t, t2m } from './dates';
import { INBOX } from './tasks';
import type { DevEv, State, Task } from './types';

/** Une ligne du fil de la journée, à la manière de Structured. */
export interface Step {
  key: string;
  kind: 'ev' | 'dev' | 'task';
  id: string;
  a: number; // début (minutes)
  b: number; // fin (minutes)
  title: string;
  sub: string;
  badge: string; // initiale dans la pastille
  tone: string;
  done: boolean;
  locked?: boolean;
  depart?: string | null;
}
export type Row = { type: 'step'; step: Step } | { type: 'gap'; a: number; b: number };

const dur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`);
export const fmtDur = dur;

export function dayPlan(st: State, dev: DevEv[], d: string, unlocked: boolean) {
  const steps: Step[] = [];
  const items = itemsOn(st, d, dev, { unlocked, noHol: true });
  for (const i of items) {
    if (i.all) continue;
    const a = t2m(i.start), b = Math.max(t2m(i.end), a + 5);
    steps.push({
      key: i.key, kind: i.kind === 'dev' ? 'dev' : 'ev', id: i.id, a, b,
      title: i.title,
      sub: `${i.start} – ${i.end} · ${dur(b - a)}${i.place ? ' · ' + i.place : ''}`,
      badge: i.kind === 'dev' ? 'G' : (CATS[i.tone as keyof typeof CATS] || 'R').charAt(0),
      tone: CAT_TONE[i.tone],
      done: !!st.evDone[i.id + d],
      locked: i.locked,
      depart: i.depart,
    });
  }
  const listName = (t: Task) => st.lists.find((l) => l.id === (t.list || INBOX))?.name || '';
  for (const t of st.tasks) {
    if (t.due !== d || !t.time) continue;
    const a = t2m(t.time), b = Math.min(1440, a + (t.dur || 30));
    steps.push({
      key: 't' + t.id, kind: 'task', id: t.id, a, b,
      title: t.text,
      sub: `${m2t(a)} – ${m2t(b)} · ${dur(b - a)} · ${listName(t)}`,
      badge: '✓',
      tone: t.prio === 1 ? '#000' : '#6e6e6e',
      done: !!t.done,
    });
  }
  steps.sort((x, y) => x.a - y.a || x.b - y.b);
  const rows: Row[] = [];
  let end = -1;
  for (const s of steps) {
    if (end >= 0 && s.a - end >= 15) rows.push({ type: 'gap', a: end, b: s.a });
    rows.push({ type: 'step', step: s });
    end = Math.max(end, s.b);
  }
  const allDay = items.filter((i) => i.all);
  const toPlace = st.tasks.filter((t) => !t.done && t.due && t.due <= d && !(t.due === d && t.time));
  const doneN = steps.filter((s) => s.done).length;
  return { rows, steps, allDay, toPlace, progress: steps.length ? doneN / steps.length : 0, doneN };
}

/** Premier moment libre de la journée (après `from` minutes, avant 21 h) pour une durée donnée. */
export function firstGap(steps: Step[], dur: number, from: number, until = 1260) {
  let cur = Math.ceil(Math.max(from, 420) / 15) * 15;
  for (const s of [...steps].sort((a, b) => a.a - b.a)) {
    if (s.b <= cur) continue;
    if (s.a - cur >= dur) break;
    cur = Math.ceil(Math.max(cur, s.b) / 15) * 15;
  }
  return cur + dur <= until ? cur : null;
}
