import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { TEMPLATES, checkStats } from '../../lib/blocks';
import { fmtShort, iso, parseISO, uid } from '../../lib/dates';
import type { Note } from '../../lib/types';
import { useAgenda } from '../../store';
import { Btn, C, Chip, Header, s } from '../../ui/kit';
import { FadeIn } from '../../ui/motion';

/** Notes et pages, à la manière d'Apple Notes (dossiers, épinglées) et de Notion (pages, sous-pages, modèles). */
export default function NotesScreen() {
  const { st, unlocked, authenticate, update } = useAgenda();
  const [q, setQ] = useState('');
  const [f, setF] = useState<string>('all');
  const [pick, setPick] = useState(false);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const ql = q.trim().toLowerCase();

  const notes = useMemo(
    () =>
      st.notes
        .filter((n) => (ql ? true : !n.parent))
        .filter((n) => (f === 'pin' ? n.pin : f === 'all' || f === 'cr' ? true : (n.folder || 'notes') === f))
        .filter((n) => !ql || (!(n.conf && !unlocked) && (n.title + ' ' + n.body).toLowerCase().includes(ql)))
        .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.upd - a.upd),
    [st.notes, f, ql, unlocked],
  );
  const reports = useMemo(
    () => st.events.filter((e) => e.minutes && !(e.conf && !unlocked) && (!ql || (e.title + ' ' + e.minutes).toLowerCase().includes(ql))).sort((a, b) => b.date.localeCompare(a.date)),
    [st.events, ql, unlocked],
  );
  const when = (t: number) => {
    const d = new Date(t);
    return iso(d) === iso(new Date()) ? `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}` : fmtShort(d);
  };
  const openNote = async (n: Note) => {
    if (n.conf && !unlocked && !(await authenticate('Lire la page confidentielle'))) return;
    router.push({ pathname: '/note', params: { id: n.id } });
  };
  const folderName = (id?: string) => st.folders.find((x) => x.id === (id || 'notes'))?.name || '';
  const preview = (n: Note) =>
    n.body.split('\n').map((l) => l.replace(/^#{1,3}\s+|^[-*•]\s*(\[[ xX]\]\s*)?|^>\s?|^\d+[.)]\s+/g, '').replace(/\*\*|\[\[|\]\]/g, '')).filter((l) => l.trim() && !/^-{3,}$/.test(l)).slice(0, 2).join(' · ');

  return (
    <View style={s.screen}>
      <Header title="Notes" right={<Btn small primary title="+ Nouvelle" onPress={() => setPick(!pick)} />} />
      <View style={[s.pad, { gap: 10, paddingBottom: 8 }]}>
        {pick && (
          <View style={{ borderWidth: 1, borderColor: C.ink, borderRadius: 12, padding: 10, gap: 6 }}>
            <Text style={s.label}>Partir d’un modèle</Text>
            <View style={s.wrap}>
              {TEMPLATES.map((t) => (
                <Chip key={t.id} label={t.name} on={false} onPress={() => { setPick(false); router.push({ pathname: '/note', params: { tpl: t.id, folder: f !== 'all' && f !== 'pin' && f !== 'cr' ? f : 'notes' } }); }} />
              ))}
            </View>
          </View>
        )}
        <TextInput value={q} onChangeText={setQ} placeholder="Rechercher dans toutes les pages" placeholderTextColor="#8a8a8a" style={s.input} accessibilityLabel="Rechercher dans les notes" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="Toutes" on={f === 'all'} onPress={() => setF('all')} />
          <Chip label="Épinglées" on={f === 'pin'} onPress={() => setF('pin')} />
          {st.folders.map((x) => <Chip key={x.id} label={x.name} on={f === x.id} onPress={() => setF(x.id)} />)}
          <Chip label="Comptes rendus" on={f === 'cr'} onPress={() => setF('cr')} />
          <Chip label="+ Dossier" on={false} onPress={() => setNewFolder('')} />
        </ScrollView>
        {newFolder !== null && (
          <View style={s.row}>
            <TextInput autoFocus value={newFolder} onChangeText={setNewFolder} placeholder="Nom du dossier" placeholderTextColor="#8a8a8a" style={[s.input, { flex: 1 }]} accessibilityLabel="Nom du nouveau dossier" />
            <Btn small primary title="Créer" onPress={() => { const n = newFolder.trim(); if (!n) return setNewFolder(null); const id = uid(); update((d) => { d.folders.push({ id, name: n.slice(0, 40) }); }, undefined, false); setF(id); setNewFolder(null); }} />
          </View>
        )}
      </View>
      <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 120 }]}>
        {f === 'cr'
          ? reports.map((e) => (
              <Pressable key={e.id} onPress={() => router.push({ pathname: '/evenement', params: { id: e.id } })} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
                <Text style={s.h2}>{e.title}</Text>
                <Text style={s.small}>{fmtShort(parseISO(e.date))} · compte rendu</Text>
                <Text style={[s.body, { color: C.mute }]} numberOfLines={2}>{e.minutes}</Text>
              </Pressable>
            ))
          : notes.map((n, ni) => {
              const locked = n.conf && !unlocked;
              const cs = checkStats(n.body);
              const kids = st.notes.filter((x) => x.parent === n.id).length;
              return (
                <FadeIn key={f + n.id} index={ni}><Pressable onPress={() => openNote(n)} accessibilityRole="button" style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
                  <Text style={s.h2} numberOfLines={1}>{n.pin ? 'Épinglée · ' : ''}{locked ? 'Page confidentielle' : n.title || 'Sans titre'}</Text>
                  <Text style={s.small}>
                    {when(n.upd)} · {folderName(n.folder)}
                    {cs.total ? ` · ${cs.done}/${cs.total} cochées` : ''}
                    {kids ? ` · ${kids} sous-page${kids > 1 ? 's' : ''}` : ''}
                    {n.parent ? ' · sous-page' : ''}
                  </Text>
                  {!locked && !!preview(n) && <Text style={[s.body, { color: C.mute }]} numberOfLines={2}>{preview(n)}</Text>}
                </Pressable></FadeIn>
              );
            })}
        {f === 'cr' && !reports.length && <Text style={s.empty}>Aucun compte rendu. Ils s’écrivent dans un rendez-vous, rubrique « Notes de réunion ».</Text>}
        {f !== 'cr' && !notes.length && <Text style={s.empty}>{ql ? 'Aucune page pour cette recherche.' : 'Aucune page ici. Appuyez sur « + Nouvelle ».'}</Text>}
      </ScrollView>
    </View>
  );
}
