import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { cap, fmtLong, parseISO, todayISO, uid } from '../../lib/dates';
import { INBOX, addTaskFromText, completeTask, setStatus, statusOf, tasksOfList, todayTasks, upcomingTasks, type Status } from '../../lib/tasks';
import type { Task } from '../../lib/types';
import { useAgenda } from '../../store';
import { taskMeta } from '../../ui/taskMeta';
import { Btn, C, Check, Chip, Header, Seg, s } from '../../ui/kit';

type V = 'auj' | 'avenir' | 'listes' | 'tableau';

export default function TasksScreen() {
  const { st, update } = useAgenda();
  const [v, setV] = useState<V>('auj');
  const [list, setList] = useState(INBOX);
  const [q, setQ] = useState('');
  const [newList, setNewList] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const today = todayISO();

  const add = () => {
    const txt = q.trim();
    if (!txt) return;
    update((d) => { addTaskFromText(d, txt, new Date(), v === 'auj' ? { due: today } : v === 'listes' ? { list } : {}); }, undefined, false);
    setQ('');
  };
  const done = (t: Task) => update((d) => completeTask(d, t.id, today), t.done ? undefined : t.rep ? 'Fait · prochaine échéance programmée' : 'Bravo, c’est fait');

  return (
    <View style={s.screen}>
      <Header title="Tâches" right={<Text style={s.small}>{st.tasks.filter((t) => !t.done).length} ouvertes</Text>} />
      <View style={[s.pad, { gap: 10, paddingBottom: 8 }]}>
        <View style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: C.ink, borderRadius: 12, padding: 4, gap: 6 }}>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={add} returnKeyType="done" placeholder="Rappeler le DG demain 10h !1 #Cabinet" placeholderTextColor="#8a8a8a" accessibilityLabel="Nouvelle tâche. !1 à !4 pour la priorité, # pour la liste, une date ou « chaque jour »." style={{ flex: 1, minHeight: 44, fontSize: 16, paddingHorizontal: 10, color: C.ink }} />
          <Btn primary small title="Ajouter" onPress={add} />
        </View>
        <Text style={s.small}>!1 urgente · #liste · demain 10h · chaque jour · pendant 30 min</Text>
        <Seg<V> value={v} onChange={setV} options={[['auj', 'Aujourd’hui'], ['avenir', 'À venir'], ['listes', 'Listes'], ['tableau', 'Tableau']]} />
      </View>

      {v === 'tableau' ? (
        <Board />
      ) : (
        <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 120 }]} keyboardShouldPersistTaps="handled">
          {v === 'auj' && (() => {
            const { late, today: tod } = todayTasks(st, today);
            return (
              <>
                {late.length > 0 && <Text style={[s.h2, { marginTop: 8 }]}>En retard</Text>}
                {late.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                <Text style={[s.h2, { marginTop: 14 }]}>{cap(fmtLong(parseISO(today)))}</Text>
                {tod.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                {!tod.length && !late.length && <Text style={s.empty}>Rien pour aujourd’hui. Profitez-en ou avancez sur « À venir ».</Text>}
              </>
            );
          })()}
          {v === 'avenir' && (() => {
            const u = upcomingTasks(st, today);
            return (
              <>
                {u.groups.map(([d, l]) => (
                  <View key={d}>
                    <Text style={[s.h2, { marginTop: 14 }]}>{cap(fmtLong(parseISO(d)))}</Text>
                    {l.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                  </View>
                ))}
                {u.later.length > 0 && <Text style={[s.h2, { marginTop: 14 }]}>Plus tard</Text>}
                {u.later.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                {u.none.length > 0 && <Text style={[s.h2, { marginTop: 14 }]}>Sans date</Text>}
                {u.none.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                {!u.groups.length && !u.later.length && !u.none.length && <Text style={s.empty}>Rien à venir.</Text>}
              </>
            );
          })()}
          {v === 'listes' && (() => {
            const all = tasksOfList(st, list);
            const open = all.filter((t) => !t.done), fin = all.filter((t) => t.done);
            return (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
                  {st.lists.map((l) => <Chip key={l.id} label={`${l.name} ${tasksOfList(st, l.id).filter((t) => !t.done).length}`} on={list === l.id} onPress={() => setList(l.id)} />)}
                  <Chip label="+ Liste" on={false} onPress={() => setNewList('')} />
                </ScrollView>
                {newList !== null && (
                  <View style={[s.row, { marginVertical: 8 }]}>
                    <TextInput autoFocus value={newList} onChangeText={setNewList} placeholder="Nom de la liste" placeholderTextColor="#8a8a8a" style={[s.input, { flex: 1 }]} accessibilityLabel="Nom de la nouvelle liste" />
                    <Btn small primary title="Créer" onPress={() => { const n = newList.trim(); if (!n) return setNewList(null); const id = uid(); update((d) => { d.lists.push({ id, name: n.slice(0, 40) }); }, undefined, false); setList(id); setNewList(null); }} />
                  </View>
                )}
                {open.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                {!open.length && <Text style={s.empty}>Aucune tâche ouverte dans cette liste.</Text>}
                {fin.length > 0 && <Btn small title={showDone ? 'Masquer les tâches faites' : `Voir les tâches faites (${fin.length})`} onPress={() => setShowDone(!showDone)} style={{ alignSelf: 'flex-start', marginTop: 12 }} />}
                {showDone && fin.map((t) => <TaskRow key={t.id} t={t} onDone={() => done(t)} />)}
                {list !== INBOX && !all.length && (
                  <Btn small title="Supprimer cette liste" onPress={() => { update((d) => { d.lists = d.lists.filter((l) => l.id !== list); }, 'Liste supprimée'); setList(INBOX); }} style={{ alignSelf: 'flex-start', marginTop: 12 }} />
                )}
              </>
            );
          })()}
        </ScrollView>
      )}
    </View>
  );
}

function TaskRow({ t, onDone }: { t: Task; onDone: () => void }) {
  const { st } = useAgenda();
  const today = todayISO();
  const w = t.prio === 1 ? 3.5 : t.prio === 2 ? 2.5 : t.prio === 3 ? 2 : 1.5;
  return (
    <View style={[s.row, { paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line, gap: 12, alignItems: 'flex-start' }]}>
      <Check on={!!t.done} weight={w} label={`${t.done ? 'Rouvrir' : 'Terminer'} ${t.text}`} onPress={onDone} />
      <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/tache', params: { id: t.id } })} accessibilityRole="button">
        <Text style={[s.body, t.done && { textDecorationLine: 'line-through', color: C.mute }, t.prio === 1 && !t.done && { fontWeight: '700' }]}>{t.text}</Text>
        <Text style={s.small}>{taskMeta(st, t, today)}</Text>
      </Pressable>
    </View>
  );
}

/** Tableau en colonnes, à la manière de Notion : À faire, En cours, Fait. */
function Board() {
  const { st, update } = useAgenda();
  const today = todayISO();
  const cols: [Status, string][] = [['todo', 'À faire'], ['doing', 'En cours'], ['done', 'Fait']];
  const move = (t: Task, to: Status) => update((d) => setStatus(d, t.id, to, today), undefined, false);
  return (
    <ScrollView horizontal contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 120 }} showsHorizontalScrollIndicator={false}>
      {cols.map(([k, name], ci) => {
        const items = st.tasks
          .filter((t) => statusOf(t) === k)
          .sort((a, b) => (k === 'done' ? (b.doneAt || 0) - (a.doneAt || 0) : (a.prio || 4) - (b.prio || 4)))
          .slice(0, k === 'done' ? 15 : 100);
        return (
          <View key={k} style={{ width: 280, backgroundColor: C.soft, borderRadius: 14, padding: 10 }}>
            <Text style={[s.h2, { marginBottom: 8 }]}>{name} <Text style={s.small}>{items.length}</Text></Text>
            <ScrollView style={{ maxHeight: 560 }}>
              {items.map((t) => (
                <View key={t.id} style={{ backgroundColor: C.bg, borderRadius: 10, borderWidth: 1, borderColor: C.line, padding: 10, marginBottom: 8, gap: 6 }}>
                  <Pressable onPress={() => router.push({ pathname: '/tache', params: { id: t.id } })} accessibilityRole="button">
                    <Text style={[s.body, { fontWeight: t.prio === 1 ? '700' : '500' }]}>{t.text}</Text>
                    <Text style={s.small}>{taskMeta(st, t, today)}</Text>
                  </Pressable>
                  <View style={[s.row, { justifyContent: 'space-between' }]}>
                    {ci > 0 ? <Btn small title={`‹ ${cols[ci - 1][1]}`} onPress={() => move(t, cols[ci - 1][0])} /> : <View />}
                    {ci < 2 ? <Btn small title={`${cols[ci + 1][1]} ›`} onPress={() => move(t, cols[ci + 1][0])} /> : null}
                  </View>
                </View>
              ))}
              {!items.length && <Text style={s.small}>Vide</Text>}
            </ScrollView>
          </View>
        );
      })}
    </ScrollView>
  );
}
