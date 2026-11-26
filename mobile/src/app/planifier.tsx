import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { blockedDay, busyOn } from '../lib/agenda';
import { findFreeSlot, fmtShort, m2t, parseISO, uid } from '../lib/dates';
import { useAgenda } from '../store';
import { Btn, C, Chip, DateField, s } from '../ui/kit';

/** Réserve un bloc protégé pour chaque tâche, dans le premier créneau libre avant son échéance. */
export default function PlanScreen() {
  const { st, dev, update } = useAgenda();
  const todo = st.tasks.filter((t) => !t.done && !(t.ev && t.planned));
  const [rows, setRows] = useState(() => todo.map((t) => ({ id: t.id, text: t.text, dur: t.dur || 60, due: t.due || '' })));
  const [err, setErr] = useState('');

  const go = () => {
    const taken: Record<string, [number, number][]> = {};
    const plan: { id: string; d: string; a: number; b: number }[] = [];
    const miss: string[] = [];
    for (const r of [...rows].sort((x, y) => (x.due || '9999').localeCompare(y.due || '9999'))) {
      const sl = findFreeSlot(r.dur, new Date(), r.due || null, (d) => [...busyOn(st, d, dev), ...(taken[d] || [])], (d) => blockedDay(st, d, dev));
      if (!sl) {
        miss.push(r.text);
        continue;
      }
      (taken[sl[0]] = taken[sl[0]] || []).push([sl[1], sl[2]]);
      plan.push({ id: r.id, d: sl[0], a: sl[1], b: sl[2] });
    }
    if (!plan.length) return setErr('Aucun créneau libre avant l’échéance pour : ' + miss.join(', ') + '.');
    update((d) => {
      for (const r of rows) {
        const t = d.tasks.find((x) => x.id === r.id);
        if (!t) continue;
        t.dur = r.dur;
        if (r.due) t.due = r.due;
        else delete t.due;
        const p = plan.find((x) => x.id === r.id);
        if (!p) continue;
        const id = uid();
        d.events.push({ id, title: 'Tâche : ' + t.text, date: p.d, start: m2t(p.a), end: m2t(p.b), cat: 'focus', cal: 'perso', zone: d.set.zone, rem: 5 });
        t.ev = id;
        t.planned = true;
      }
    }, `${plan.length} tâche${plan.length > 1 ? 's' : ''} planifiée${plan.length > 1 ? 's' : ''}${miss.length ? ` · sans place : ${miss.length}` : ''}`);
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 60 }]}>
      <Text style={[s.small, { marginBottom: 10 }]}>Indiquez la durée et, si besoin, l’échéance. Harmony réserve un bloc protégé dans le premier créneau libre, du lundi au vendredi entre 8 h et 18 h, en évitant vos rendez-vous, ceux de Google et Outlook, les jours fériés et les missions.</Text>
      {rows.map((r, i) => (
        <View key={r.id} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
          <Text style={[s.body, { fontWeight: '600', marginBottom: 8 }]}>{r.text}</Text>
          <View style={[s.wrap, { marginBottom: 8 }]}>
            {[30, 60, 90, 120, 180].map((v) => (
              <Chip key={v} label={v < 60 ? `${v} min` : `${v / 60} h`.replace('.5', ' h 30').replace(' h h', ' h')} on={r.dur === v} onPress={() => setRows((x) => x.map((y, j) => (j === i ? { ...y, dur: v } : y)))} />
            ))}
          </View>
          {r.due ? (
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={s.body}>Échéance : {fmtShort(parseISO(r.due))}</Text>
              <Btn small title="Retirer" onPress={() => setRows((x) => x.map((y, j) => (j === i ? { ...y, due: '' } : y)))} />
            </View>
          ) : (
            <DateField label="Échéance (facultatif)" value={new Date().toISOString().slice(0, 10)} onChange={(d) => setRows((x) => x.map((y, j) => (j === i ? { ...y, due: d } : y)))} />
          )}
        </View>
      ))}
      {!rows.length && <Text style={s.empty}>Toutes vos tâches sont déjà planifiées.</Text>}
      {!!err && <Text style={{ fontWeight: '600', marginTop: 12 }}>{err}</Text>}
      {rows.length > 0 && <Btn primary title="Planifier" onPress={go} style={{ marginTop: 16 }} />}
    </ScrollView>
  );
}
