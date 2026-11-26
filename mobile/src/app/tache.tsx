import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { isTime, todayISO, uid } from '../lib/dates';
import { INBOX, PRIOS, REPS } from '../lib/tasks';
import type { SubTask, Task, TaskRep } from '../lib/types';
import { useAgenda } from '../store';
import { Btn, C, Check, Chip, DateField, Field, TimeField, s } from '../ui/kit';
import { PersonRow, PickContact } from '../ui/People';

/** Fiche d'une tâche : liste, priorité, échéance, heure et durée, répétition, sous-tâches, notes. */
export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { st, update } = useAgenda();
  const t0 = st.tasks.find((t) => t.id === id);
  const [f, setF] = useState<Task>(() => t0 ? JSON.parse(JSON.stringify(t0)) : { id: uid(), text: '' });
  const [sub, setSub] = useState('');
  const deleted = useRef(false);
  const latest = useRef(f);
  latest.current = f;
  const set = (p: Partial<Task>) => setF((x) => ({ ...x, ...p }));

  // Enregistrement automatique en quittant la fiche.
  useEffect(() => () => {
    if (deleted.current) return;
    const x = latest.current;
    if (!x.text.trim()) return;
    update((d) => {
      const i = d.tasks.findIndex((t) => t.id === x.id);
      const clean: Task = { ...x, text: x.text.trim().slice(0, 200) };
      if (!clean.time) delete clean.time;
      if (!clean.due) delete clean.due;
      if (!clean.rep) delete clean.rep;
      if (!clean.sub?.length) delete clean.sub;
      if (!clean.notes?.trim()) delete clean.notes;
      if (!clean.list || clean.list === INBOX) delete clean.list;
      if (!clean.prio || clean.prio === 4) delete clean.prio;
      if (i >= 0) d.tasks[i] = clean;
      else d.tasks.unshift(clean);
    }, undefined, false);
  }, [update]);

  if (id && !t0) return <View style={[s.screen, s.pad]}><Text style={s.empty}>Cette tâche n’existe plus.</Text></View>;
  const ev = f.ev && st.events.find((e) => e.id === f.ev);
  const note = f.note && st.notes.find((n) => n.id === f.note);

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: t0 ? 'Tâche' : 'Nouvelle tâche' }} />
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 60 }]} keyboardShouldPersistTaps="handled">
        <Field label="Tâche" value={f.text} onChangeText={(text) => set({ text })} autoFocus={!t0} maxLength={200} placeholder="Ce qu’il faut faire" />
        <Text style={s.label}>Liste</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {st.lists.map((l) => <Chip key={l.id} label={l.name} on={(f.list || INBOX) === l.id} onPress={() => set({ list: l.id })} />)}
        </View>
        <Text style={s.label}>Priorité</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {([1, 2, 3, 4] as const).map((p) => <Chip key={p} label={PRIOS[p]} on={(f.prio || 4) === p} onPress={() => set({ prio: p })} />)}
        </View>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
          <Text style={s.body}>Échéance</Text>
          <Switch value={!!f.due} onValueChange={(v) => set({ due: v ? todayISO() : undefined, time: v ? f.time : undefined })} />
        </View>
        {f.due && <DateField label="Date" value={f.due} onChange={(due) => set({ due })} />}
        {f.due && (
          <>
            <View style={[s.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
              <Text style={[s.body, { flex: 1 }]}>À une heure précise (apparaît dans le fil de la journée)</Text>
              <Switch value={!!f.time} onValueChange={(v) => set({ time: v ? '09:00' : undefined, dur: v ? f.dur || 30 : f.dur })} />
            </View>
            {f.time && <View style={{ marginBottom: 14 }}><TimeField label="Heure" value={f.time} onChange={(time) => isTime(time) && set({ time })} /></View>}
          </>
        )}
        <Text style={s.label}>Durée prévue</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {[15, 30, 45, 60, 90, 120].map((m) => <Chip key={m} label={m < 60 ? `${m} min` : m === 90 ? '1 h 30' : `${m / 60} h`} on={(f.dur || 30) === m} onPress={() => set({ dur: m })} />)}
        </View>
        <Text style={s.label}>Répétition</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {REPS.map(([r, l]) => <Chip key={r || 'none'} label={l} on={(f.rep || '') === r} onPress={() => set({ rep: r as TaskRep, due: r && !f.due ? todayISO() : f.due })} />)}
        </View>

        <Text style={s.h2}>Sous-tâches {f.sub?.length ? `· ${f.sub.filter((x) => x.done).length}/${f.sub.length}` : ''}</Text>
        {(f.sub || []).map((x: SubTask) => (
          <View key={x.id} style={[s.row, { paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line, gap: 10 }]}>
            <Check size={22} on={!!x.done} label={x.text} onPress={() => set({ sub: f.sub!.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) })} />
            <Text style={[s.body, { flex: 1 }, x.done && { textDecorationLine: 'line-through', color: C.mute }]}>{x.text}</Text>
            <Btn small title="×" accessibilityLabel={`Supprimer ${x.text}`} onPress={() => set({ sub: f.sub!.filter((y) => y.id !== x.id) })} />
          </View>
        ))}
        <View style={[s.row, { marginTop: 8, marginBottom: 16 }]}>
          <TextInput value={sub} onChangeText={setSub} onSubmitEditing={() => { if (sub.trim()) { set({ sub: [...(f.sub || []), { id: uid(), text: sub.trim().slice(0, 200) }] }); setSub(''); } }} placeholder="Ajouter une sous-tâche" placeholderTextColor="#8a8a8a" style={[s.input, { flex: 1 }]} accessibilityLabel="Nouvelle sous-tâche" />
          <Btn small title="Ajouter" onPress={() => { if (sub.trim()) { set({ sub: [...(f.sub || []), { id: uid(), text: sub.trim().slice(0, 200) }] }); setSub(''); } }} />
        </View>
        <Text style={s.label}>Personne liée</Text>
        {f.contact && <PersonRow p={f.contact} message={`Bonjour ${f.contact.name.split(/\s+/)[0]}, à propos de : ${f.text}`} onRemove={() => set({ contact: undefined })} />}
        <View style={[s.wrap, { marginBottom: 14, marginTop: 8 }]}>
          <PickContact title={f.contact ? 'Changer de contact' : 'Choisir dans mes contacts'} onPick={(contact) => set({ contact })} />
        </View>
        <Field label="Notes" value={f.notes || ''} onChangeText={(notes) => set({ notes })} multiline maxLength={2000} />
        {(ev || note) && (
          <Pressable onPress={() => (ev ? router.push({ pathname: '/evenement', params: { id: ev.id } }) : router.push({ pathname: '/note', params: { id: (note as { id: string }).id } }))} style={{ paddingVertical: 12 }}>
            <Text style={s.small}>Origine : {ev ? ev.title : (note as { title: string }).title || 'Page sans titre'} ›</Text>
          </Pressable>
        )}
        <View style={[s.wrap, { justifyContent: 'flex-end', marginTop: 10 }]}>
          {t0 && (
            <Btn title="Supprimer" onPress={() => Alert.alert('Supprimer cette tâche ?', f.text, [
              { text: 'Supprimer', style: 'destructive', onPress: () => { deleted.current = true; update((d) => { d.tasks = d.tasks.filter((x) => x.id !== f.id); }, 'Tâche supprimée'); router.back(); } },
              { text: 'Annuler', style: 'cancel' },
            ])} />
          )}
          <Btn primary title="Enregistrer" onPress={() => router.back()} disabled={!f.text.trim()} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
