import { fmtShort, parseISO } from '../lib/dates';
import { fmtDur } from '../lib/day';
import { INBOX, REPS } from '../lib/tasks';
import type { State, Task } from '../lib/types';

/** Ligne de détails d'une tâche : liste, échéance, heure, répétition, sous-tâches. */
export function taskMeta(st: State, t: Task, today: string) {
  const p: string[] = [];
  const l = st.lists.find((x) => x.id === (t.list || INBOX));
  if (l) p.push(l.name);
  if (t.due) p.push(t.due < today && !t.done ? 'en retard · ' + fmtShort(parseISO(t.due)) : t.due === today ? 'aujourd’hui' : fmtShort(parseISO(t.due)));
  if (t.time) p.push(t.time + (t.dur ? ' · ' + fmtDur(t.dur) : ''));
  if (t.rep) p.push('↻ ' + (REPS.find((r) => r[0] === t.rep)?.[1] || '').toLowerCase());
  if (t.sub?.length) p.push(`${t.sub.filter((x) => x.done).length}/${t.sub.length}`);
  if (t.doing) p.push('en cours');
  return p.join(' · ');
}

