import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { aiReady, aiTasks } from '../lib/ai';
import { TEMPLATES, parseBlocks, spans, toggleLine, type Block } from '../lib/blocks';
import { addDays, fmtDayMonth, fmtShort, iso, parseISO, uid } from '../lib/dates';
import { localTasks } from '../lib/parse';
import type { Note } from '../lib/types';
import { useAgenda } from '../store';
import { Btn, C, Chip, Seg, s } from '../ui/kit';

/** Une page, à la manière de Notion : blocs, cases à cocher, sous-pages, liens [[entre pages]], modèles. */
export default function NoteScreen() {
  const p = useLocalSearchParams<{ id?: string; ev?: string; tpl?: string; folder?: string; parent?: string; title?: string }>();
  const { st, update, unlocked, authenticate, say } = useAgenda();
  const existing = p.id ? st.notes.find((n) => n.id === p.id) : undefined;
  const id = useRef(existing?.id || uid()).current;
  const tpl = TEMPLATES.find((t) => t.id === p.tpl);
  const today = fmtDayMonth(new Date());
  const [title, setTitle] = useState(existing?.title ?? p.title ?? tpl?.title(today) ?? '');
  const [body, setBody] = useState(existing?.body ?? tpl?.body(today) ?? '');
  const [ev, setEv] = useState(existing?.ev ?? p.ev ?? '');
  const [folder, setFolder] = useState(existing?.folder ?? p.folder ?? st.notes.find((n) => n.id === p.parent)?.folder ?? 'notes');
  const [parent] = useState(existing?.parent ?? p.parent ?? '');
  const [pin, setPin] = useState(!!existing?.pin);
  const [conf, setConf] = useState(!!existing?.conf);
  const [mode, setMode] = useState<'lire' | 'ecrire'>(existing && existing.body.trim() ? 'lire' : 'ecrire');
  const [pending, setPending] = useState<string[]>([]);
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const sel = useRef({ start: 0, end: 0 });
  const deleted = useRef(false);

  const persist = () => {
    if (deleted.current) return;
    if (!title.trim() && !body.trim() && !existing && !pending.length) return;
    update((d) => {
      const prev = d.notes.find((x) => x.id === id);
      const n: Note = {
        id, title: title.trim(), body, upd: Date.now(), created: prev?.created ?? existing?.created ?? Date.now(), folder,
        ...(ev ? { ev } : {}), ...(pin ? { pin: true } : {}), ...(conf ? { conf: true } : {}), ...(parent ? { parent } : {}), ...(prev?.ex ? { ex: true } : {}),
      };
      const unchanged = prev && prev.title === n.title && prev.body === n.body && prev.folder === n.folder && (prev.ev || '') === ev && !!prev.pin === pin && !!prev.conf === conf;
      if (unchanged) n.upd = prev.upd;
      const i = d.notes.findIndex((x) => x.id === id);
      if (i >= 0) d.notes[i] = n;
      else d.notes.unshift(n);
      for (const t of pending) d.tasks.push({ id: uid(), text: t, note: id });
    }, undefined, false);
    setPending([]);
  };
  const latest = useRef(persist);
  latest.current = persist;
  useEffect(() => () => latest.current(), []);

  if (existing?.conf && !unlocked)
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 14 }]}>
        <Text style={s.h1}>Page confidentielle</Text>
        <Btn primary title="Déverrouiller" onPress={() => authenticate('Lire la page confidentielle')} />
      </View>
    );

  const findPage = (t: string) => st.notes.find((n) => n.title.trim().toLowerCase() === t.toLowerCase());
  const openLink = (t: string) => {
    persist();
    const target = findPage(t);
    if (target) return router.push({ pathname: '/note', params: { id: target.id } });
    Alert.alert('Page introuvable', `Créer la page « ${t} » ?`, [
      { text: 'Créer', onPress: () => router.push({ pathname: '/note', params: { title: t, folder } }) },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };
  const children = st.notes.filter((n) => n.parent === id).sort((a, b) => (a.created || a.upd) - (b.created || b.upd));
  const parentNote = parent ? st.notes.find((n) => n.id === parent) : undefined;
  const backlinks = title.trim() ? st.notes.filter((n) => n.id !== id && n.body.toLowerCase().includes(`[[${title.trim().toLowerCase()}]]`)) : [];

  /** Insère un préfixe de bloc au début de la ligne du curseur (ou un texte à sa place). */
  const insert = (prefix: string, inline = false) => {
    const { start } = sel.current;
    if (inline) {
      setBody(body.slice(0, start) + prefix + body.slice(start));
      return;
    }
    const ls = body.lastIndexOf('\n', start - 1) + 1;
    const line = body.slice(ls).split('\n')[0];
    const stripped = line.replace(/^(#{1,3}\s+|[-*•]\s*(\[[ xX]\]\s*)?|>\s?|\d+[.)]\s+)/, '');
    const newLine = prefix === '---' ? '---' : prefix + stripped;
    setBody(body.slice(0, ls) + newLine + body.slice(ls + line.length));
  };

  const extract = async () => {
    if (!body.trim()) return say('La page est vide.');
    setBusy(true);
    let t: string[] = [];
    if (aiReady(st)) {
      try {
        t = (await aiTasks(st, body, false)).taches;
      } catch {
        t = [];
      }
    }
    if (!t.length) t = parseBlocks(body).filter((b) => b.kind === 'check' && !b.done && b.text.trim()).map((b) => b.text.trim());
    if (!t.length) t = localTasks(body);
    setBusy(false);
    if (t.length) {
      setPending((x) => [...x, ...t]);
      say(`${t.length} tâche${t.length > 1 ? 's' : ''} ajoutée${t.length > 1 ? 's' : ''} à Tâches en quittant la page.`);
    } else say('Aucune action repérée.');
  };

  const events = st.events
    .filter((e) => e.date >= iso(addDays(new Date(), -60)) || e.rep || e.id === ev)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 100);
  const evName = (x?: string) => {
    const e = x && st.events.find((y) => y.id === x);
    return e ? `${fmtShort(parseISO(e.date))} · ${e.conf && !unlocked ? 'Rendez-vous confidentiel' : e.title}` : 'Aucun rendez-vous';
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: parentNote ? `${parentNote.title || 'Page'} ›` : 'Page' }} />
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: 12, paddingBottom: 60, gap: 12 }]} keyboardShouldPersistTaps="handled">
        <Seg value={mode} onChange={(m) => { if (m === 'lire') persist(); setMode(m); }} options={[['lire', 'Lecture'], ['ecrire', 'Écriture']]} />
        {parentNote && (
          <Pressable onPress={() => { persist(); router.push({ pathname: '/note', params: { id: parentNote.id } }); }}>
            <Text style={s.small}>Dans : {parentNote.title || 'Sans titre'} ›</Text>
          </Pressable>
        )}
        {mode === 'ecrire' ? (
          <>
            <TextInput value={title} onChangeText={setTitle} placeholder="Titre de la page" placeholderTextColor="#8a8a8a" maxLength={140} style={{ fontSize: 26, fontWeight: '700', color: C.ink, borderBottomWidth: 1, borderColor: C.line, paddingVertical: 8 }} accessibilityLabel="Titre de la page" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="always">
              <Btn small title="Titre" onPress={() => insert('## ')} />
              <Btn small title="Case" onPress={() => insert('- [ ] ')} />
              <Btn small title="Puce" onPress={() => insert('- ')} />
              <Btn small title="1." onPress={() => insert('1. ')} accessibilityLabel="Liste numérotée" />
              <Btn small title="Citation" onPress={() => insert('> ')} />
              <Btn small title="Séparateur" onPress={() => insert('---')} />
              <Btn small title="Gras" onPress={() => insert('****', true)} />
              <Btn small title="Lien [[ ]]" onPress={() => insert('[[]]', true)} accessibilityLabel="Lien vers une autre page" />
            </ScrollView>
            <TextInput
              value={body}
              onChangeText={setBody}
              onSelectionChange={(e) => (sel.current = e.nativeEvent.selection)}
              multiline
              placeholder={'Écrivez ou dictez avec le micro du clavier.\n# Titre   - [ ] case   - puce   > citation   [[Autre page]]'}
              placeholderTextColor="#8a8a8a"
              style={[s.input, { minHeight: 300, paddingTop: 12, textAlignVertical: 'top', lineHeight: 24, fontSize: 16 }]}
              accessibilityLabel="Contenu de la page"
            />
          </>
        ) : (
          <>
            <Text style={{ fontSize: 28, fontWeight: '700', color: C.ink, letterSpacing: -0.5 }}>{title || 'Sans titre'}</Text>
            <View>
              {parseBlocks(body).map((b) => <BlockView key={b.line} b={b} onToggle={() => setBody(toggleLine(body, b.line))} onLink={openLink} exists={(t) => !!findPage(t)} />)}
              {!body.trim() && <Text style={s.empty}>Page vide. Passez en « Écriture » pour la remplir.</Text>}
            </View>
          </>
        )}

        <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12, gap: 8 }}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={s.h2}>Sous-pages</Text>
            <Btn small title="+ Sous-page" onPress={() => { persist(); router.push({ pathname: '/note', params: { parent: id, folder } }); }} />
          </View>
          {children.map((c) => (
            <Pressable key={c.id} onPress={() => { persist(); router.push({ pathname: '/note', params: { id: c.id } }); }} style={{ paddingVertical: 8 }}>
              <Text style={[s.body, { textDecorationLine: 'underline' }]}>{c.conf && !unlocked ? 'Page confidentielle' : c.title || 'Sans titre'}</Text>
            </Pressable>
          ))}
          {!children.length && <Text style={s.small}>Aucune sous-page.</Text>}
          {backlinks.length > 0 && (
            <>
              <Text style={[s.h2, { marginTop: 8 }]}>Mentionnée dans</Text>
              {backlinks.map((n) => (
                <Pressable key={n.id} onPress={() => { persist(); router.push({ pathname: '/note', params: { id: n.id } }); }} style={{ paddingVertical: 6 }}>
                  <Text style={[s.body, { textDecorationLine: 'underline' }]}>{n.title || 'Sans titre'}</Text>
                </Pressable>
              ))}
            </>
          )}
        </View>

        <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12, gap: 10 }}>
          <Text style={s.label}>Dossier</Text>
          <View style={s.wrap}>{st.folders.map((x) => <Chip key={x.id} label={x.name} on={folder === x.id} onPress={() => setFolder(x.id)} />)}</View>
          <Pressable onPress={() => setPick(!pick)} style={[s.input, { justifyContent: 'center' }]} accessibilityRole="button">
            <Text style={s.body}>Liée à : {evName(ev)}</Text>
          </Pressable>
          {pick && (
            <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10 }}>
              <Pressable onPress={() => { setEv(''); setPick(false); }} style={{ padding: 12 }}><Text style={s.body}>Aucun rendez-vous</Text></Pressable>
              {events.map((e) => (
                <Pressable key={e.id} onPress={() => { setEv(e.id); setPick(false); }} style={{ padding: 12, borderTopWidth: 1, borderColor: C.line, backgroundColor: e.id === ev ? C.soft : C.bg }}>
                  <Text style={s.body}>{evName(e.id)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={s.body}>Épinglée</Text>
            <Switch value={pin} onValueChange={setPin} />
          </View>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={[s.body, { flex: 1 }]}>Confidentielle (empreinte, visage ou code pour la lire)</Text>
            <Switch value={conf} onValueChange={async (v) => { if (v && !unlocked && !(await authenticate('Protéger cette page'))) return; setConf(v); }} />
          </View>
          {pending.map((t, i) => (
            <View key={i} style={[s.row, { borderBottomWidth: 1, borderColor: C.line, paddingVertical: 6 }]}>
              <Text style={[s.body, { flex: 1 }]}>{t}</Text>
              <Btn small title="Retirer" onPress={() => setPending((x) => x.filter((_, j) => j !== i))} />
            </View>
          ))}
          <View style={[s.wrap, { justifyContent: 'flex-end' }]}>
            {existing && (
              <Btn title="Supprimer" onPress={() => Alert.alert('Supprimer cette page ?', (title || 'Sans titre') + (children.length ? `\nSes ${children.length} sous-page(s) remontent d’un niveau.` : ''), [
                { text: 'Supprimer', style: 'destructive', onPress: () => {
                  deleted.current = true;
                  update((d) => {
                    d.notes = d.notes.filter((n) => n.id !== id);
                    d.notes.forEach((n) => { if (n.parent === id) { if (parent) n.parent = parent; else delete n.parent; } });
                    d.tasks.forEach((t) => { if (t.note === id) delete t.note; });
                  }, 'Page supprimée');
                  router.back();
                } },
                { text: 'Annuler', style: 'cancel' },
              ])} />
            )}
            <Btn title={busy ? 'Analyse…' : 'Envoyer les actions vers Tâches'} onPress={extract} disabled={busy} />
            <Btn primary title="Terminé" onPress={() => router.back()} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Rich({ text, style, onLink, exists }: { text: string; style?: object; onLink: (t: string) => void; exists: (t: string) => boolean }) {
  return (
    <Text style={[{ fontSize: 16, lineHeight: 24, color: C.ink }, style]}>
      {spans(text).map((sp, i) =>
        sp.link ? (
          <Text key={i} onPress={() => onLink(sp.link!)} accessibilityRole="link" style={{ textDecorationLine: 'underline', fontWeight: '600', color: exists(sp.link) ? C.ink : C.mute }}>{sp.t}</Text>
        ) : (
          <Text key={i} style={sp.bold ? { fontWeight: '700' } : undefined}>{sp.t}</Text>
        ),
      )}
    </Text>
  );
}

function BlockView({ b, onToggle, onLink, exists }: { b: Block; onToggle: () => void; onLink: (t: string) => void; exists: (t: string) => boolean }) {
  const pad = { paddingLeft: b.indent * 20 };
  switch (b.kind) {
    case 'empty':
      return <View style={{ height: 10 }} />;
    case 'hr':
      return <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />;
    case 'h1':
      return <Rich text={b.text} onLink={onLink} exists={exists} style={{ fontSize: 24, fontWeight: '700', lineHeight: 30, marginTop: 12, marginBottom: 4 }} />;
    case 'h2':
      return <Rich text={b.text} onLink={onLink} exists={exists} style={{ fontSize: 20, fontWeight: '700', lineHeight: 26, marginTop: 10, marginBottom: 2 }} />;
    case 'h3':
      return <Rich text={b.text} onLink={onLink} exists={exists} style={{ fontSize: 17, fontWeight: '700', marginTop: 8 }} />;
    case 'check':
      return (
        <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done }} style={[{ flexDirection: 'row', gap: 10, paddingVertical: 5, alignItems: 'flex-start' }, pad]}>
          <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: C.ink, backgroundColor: b.done ? C.ink : C.bg, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
            {b.done && <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>✓</Text>}
          </View>
          <View style={{ flex: 1 }}><Rich text={b.text || ' '} onLink={onLink} exists={exists} style={b.done ? { textDecorationLine: 'line-through', color: C.mute } : undefined} /></View>
        </Pressable>
      );
    case 'bullet':
    case 'num':
      return (
        <View style={[{ flexDirection: 'row', gap: 8, paddingVertical: 2 }, pad]}>
          <Text style={{ fontSize: 16, lineHeight: 24, width: b.kind === 'num' ? 22 : 12, fontVariant: ['tabular-nums'] }}>{b.kind === 'num' ? `${b.n}.` : '•'}</Text>
          <View style={{ flex: 1 }}><Rich text={b.text} onLink={onLink} exists={exists} /></View>
        </View>
      );
    case 'quote':
      return <View style={{ borderLeftWidth: 3, borderLeftColor: C.ink, paddingLeft: 12, marginVertical: 2 }}><Rich text={b.text} onLink={onLink} exists={exists} style={{ fontStyle: 'italic', color: '#333' }} /></View>;
    default:
      return <Rich text={b.text} onLink={onLink} exists={exists} style={{ marginVertical: 2 }} />;
  }
}
