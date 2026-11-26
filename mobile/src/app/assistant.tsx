import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { aiAssistant, type AiAction } from '../lib/ai';
import { contextLines, detachOccurrence } from '../lib/agenda';
import { CATS, dayName, fmtShort, iso, parseISO, uid } from '../lib/dates';
import type { Cat } from '../lib/types';
import { useAgenda } from '../store';
import { Btn, C, s } from '../ui/kit';

export default function AssistantScreen() {
  const { st, dev, unlocked, update } = useAgenda();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [ans, setAns] = useState('');
  const [acts, setActs] = useState<AiAction[]>([]);
  const [keep, setKeep] = useState<boolean[]>([]);

  const ask = async () => {
    const text = q.trim();
    if (!text) return;
    setBusy(true);
    setAns('Je regarde votre agenda…');
    setActs([]);
    try {
      const now = new Date();
      const r = await aiAssistant(st, text, contextLines(st, dev, unlocked, now), now, iso(now), dayName(now));
      setAns(r.reponse);
      setActs(r.actions);
      setKeep(r.actions.map(() => true));
    } catch (e) {
      setAns(e instanceof Error && e.message.length < 90 && !/abort/i.test(e.message) ? e.message : 'Je n’ai pas pu joindre l’assistant. Vérifiez la connexion ou reformulez.');
    }
    setBusy(false);
  };

  const name = (id: string) => {
    const e = st.events.find((x) => x.id === id);
    return e ? (e.conf && !unlocked ? 'Rendez-vous confidentiel' : e.title) : '';
  };
  const label = (a: AiAction) =>
    a.type === 'creer'
      ? `Créer « ${a.title} » ${fmtShort(parseISO(a.date))}${a.allDay ? ' (journée)' : ` ${a.start} – ${a.end}`}${a.place ? ' · ' + a.place : ''}`
      : a.type === 'deplacer'
        ? `Déplacer « ${name(a.id)} » au ${fmtShort(parseISO(a.date))} ${a.start} – ${a.end}`
        : a.type === 'supprimer'
          ? `Supprimer « ${name(a.id)} » du ${fmtShort(parseISO(a.occ))}`
          : `Ajouter la tâche « ${a.text} »`;

  const apply = () => {
    const sel = acts.filter((_, i) => keep[i]);
    if (!sel.length) return;
    update((d) => {
      for (const a of sel) {
        if (a.type === 'creer') {
          d.events.push({
            id: uid(), title: a.title.slice(0, 120), date: a.date, cat: (Object.keys(CATS).includes(a.category || '') ? a.category : 'travail') as Cat, cal: 'perso', zone: d.set.zone,
            ...(a.allDay ? { all: true } : { start: a.start, end: a.end }), ...(a.place ? { place: String(a.place).slice(0, 120) } : {}),
          });
        } else if (a.type === 'deplacer') {
          const e = d.events.find((x) => x.id === a.id);
          if (!e) continue;
          const target = e.rep ? detachOccurrence(d, e.id, a.occ)! : e;
          // L'assistant raisonne dans le fuseau de l'utilisateur : on reconvertit vers celui de l'événement.
          target.zone = d.set.zone;
          target.date = a.date;
          target.start = a.start;
          target.end = a.end;
          delete target.all;
        } else if (a.type === 'supprimer') {
          const e = d.events.find((x) => x.id === a.id);
          if (!e) continue;
          if (e.rep && a.occ !== e.date) e.skip = [...(e.skip || []), a.occ];
          else d.events = d.events.filter((x) => x !== e);
        } else d.tasks.push({ id: uid(), text: a.text.trim().slice(0, 200) });
      }
    }, `${sel.length} modification${sel.length > 1 ? 's' : ''} appliquée${sel.length > 1 ? 's' : ''}`);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 60, gap: 12 }]} keyboardShouldPersistTaps="handled">
        <Text style={s.small}>Exemples : « Qu’ai-je jeudi ? », « Décale la réunion de cabinet à 10 h », « Trouve 2 h pour rédiger la note avant vendredi », « Annule le déjeuner de demain ». Dictez avec le micro du clavier.</Text>
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={ask} returnKeyType="send" autoFocus multiline placeholder="Votre demande…" placeholderTextColor="#8a8a8a" style={[s.input, { minHeight: 80, paddingTop: 10, textAlignVertical: 'top' }]} accessibilityLabel="Votre demande à l’assistant" />
        <Btn primary title={busy ? 'Un instant…' : 'Demander'} onPress={ask} disabled={busy} />
        {!!ans && (
          <View style={{ backgroundColor: C.soft, borderRadius: 12, padding: 14 }} accessibilityLiveRegion="polite">
            <Text style={[s.body, { lineHeight: 23 }]}>{ans}</Text>
          </View>
        )}
        {acts.map((a, i) => (
          <Pressable key={i} onPress={() => setKeep((k) => k.map((x, j) => (j === i ? !x : x)))} accessibilityRole="checkbox" accessibilityState={{ checked: keep[i] }} style={[s.row, { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, gap: 12 }]}>
            <View style={{ width: 24, height: 24, borderRadius: 5, borderWidth: 2, borderColor: C.ink, backgroundColor: keep[i] ? C.ink : C.bg, alignItems: 'center', justifyContent: 'center' }}>
              {keep[i] && <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text>}
            </View>
            <Text style={[s.body, { flex: 1 }]}>{label(a)}</Text>
          </Pressable>
        ))}
        {acts.length > 0 && <Btn primary title="Appliquer" onPress={apply} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
