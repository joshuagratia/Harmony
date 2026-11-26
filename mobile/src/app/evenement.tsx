import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native';
import { aiReady, aiTasks } from '../lib/ai';
import { itemsOn, shiftEvent } from '../lib/agenda';
import { CATS, ZONES, addDays, fmtLong, hfr, instantOf, isDate, iso, isTime, m2t, parseISO, t2m, uid } from '../lib/dates';
import { localTasks } from '../lib/parse';
import type { Cat, Ev, Person, Rep, Zone } from '../lib/types';
import { eventMessage } from '../lib/whatsapp';
import { PersonRow, PickContact, openWhatsApp } from '../ui/People';
import { useAgenda } from '../store';
import { Btn, C, Chip, DateField, Field, Seg, TimeField, s } from '../ui/kit';

const REMS: [number, string][] = [[-1, 'Aucun'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [60, '1 h'], [1440, 'La veille']];

export default function EventScreen() {
  const p = useLocalSearchParams<Record<string, string>>();
  const { st, dev, update, unlocked, authenticate, say } = useAgenda();
  const raw = p.id ? st.events.find((e) => e.id === p.id) : undefined;
  const occ = raw?.rep ? (p.occ && isDate(p.occ) ? p.occ : raw.date) : null;
  const init = raw ? { ...raw, date: occ || raw.date } : null;

  const [f, setF] = useState(() => ({
    title: init?.title ?? p.title ?? '',
    date: init?.date ?? (p.date && isDate(p.date) ? p.date : new Date().toISOString().slice(0, 10)),
    all: init ? !!init.all : p.all === '1',
    start: init?.start ?? (p.start && isTime(p.start) ? p.start : '09:00'),
    end: init?.end ?? (p.end && isTime(p.end) ? p.end : '10:00'),
    zone: (init?.zone ?? st.set.zone) as Zone,
    cat: (init?.cat ?? (p.cat as Cat) ?? 'travail') as Cat,
    place: init?.place ?? p.place ?? '',
    travel: init?.travel ? String(init.travel) : '',
    cal: init?.cal ?? 'perso',
    rep: (init?.rep ?? '') as Rep,
    stat: init?.stat === 'prop',
    rem: init?.rem ?? st.set.rem,
    conf: !!init?.conf,
    notes: init?.notes ?? '',
    minutes: init?.minutes ?? '',
    guests: (init?.guests || []).join(', '),
    visio: init?.visio ?? '',
    people: (init?.people ?? []) as Person[],
  }));
  const [scope, setScope] = useState<'one' | 'all'>('one');
  const [pending, setPending] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setForce(false);
    setErr('');
  };

  const linkedTasks = raw ? st.tasks.filter((t) => t.ev === raw.id) : [];
  const linkedNotes = raw ? st.notes.filter((n) => n.ev === raw.id) : [];

  const clash = useMemo(() => {
    if (f.all || !isTime(f.start)) return [];
    const os = t2m(f.start), oe = t2m(isTime(f.end) ? f.end : m2t(os + 60));
    return itemsOn(st, f.date, dev, { unlocked: true, noHol: true }).filter((i) => !i.all && i.id !== raw?.id && t2m(i.start) < oe && t2m(i.end) > os);
  }, [f, st, dev, raw?.id]);

  if (raw?.conf && !unlocked)
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 14 }]}>
        <Text style={s.h1}>Rendez-vous confidentiel</Text>
        <Btn primary title="Déverrouiller" onPress={() => authenticate('Voir le rendez-vous confidentiel')} />
      </View>
    );

  const saveNow = () => {
    if (!f.title.trim()) return setErr('Indiquez un titre.');
    if (!f.all && !isTime(f.start)) return setErr('Heure de début invalide (format 09:30).');
    const end = isTime(f.end) ? f.end : m2t(t2m(f.start) + 60);
    if (!f.all && end < f.start) return setErr('La fin doit suivre le début.');
    if (clash.length && !force) {
      setForce(true);
      return setErr((clash.some((c) => c.focus) ? 'Ce créneau tombe sur un bloc protégé : ' : 'Chevauche : ') + clash.map((c) => c.title).join(', ') + '. Appuyez de nouveau pour enregistrer quand même.');
    }
    const o: Ev = {
      id: raw && !(occ && scope === 'one') ? raw.id : uid(),
      title: f.title.trim().slice(0, 120),
      date: f.date,
      cat: f.cat,
      cal: f.cal,
      zone: f.zone,
    };
    if (f.all) o.all = true;
    else {
      o.start = f.start;
      o.end = end;
    }
    if (f.place.trim()) o.place = f.place.trim();
    const tr = Math.max(0, Math.min(600, parseInt(f.travel, 10) || 0));
    if (tr) o.travel = tr;
    if (f.rep && !(occ && scope === 'one')) o.rep = f.rep;
    if (f.stat) o.stat = 'prop';
    if (f.rem !== st.set.rem) o.rem = f.rem;
    if (f.conf) o.conf = true;
    if (f.notes.trim()) o.notes = f.notes.trim();
    if (f.minutes.trim()) o.minutes = f.minutes.trim();
    const guests = guestList(f.guests);
    if (guests.length) o.guests = guests;
    if (f.people.length) o.people = f.people;
    if (/^https:\/\/\S+$/.test(f.visio.trim())) o.visio = f.visio.trim();
    else if (f.visio.trim()) return setErr('Le lien de visioconférence doit commencer par https://');
    const one = !!(raw && occ && scope === 'one');
    update((d) => {
      if (one) {
        const r = d.events.find((e) => e.id === raw!.id)!;
        r.skip = [...(r.skip || []), occ!];
        d.events.push(o);
      } else {
        const i = d.events.findIndex((e) => e.id === o.id);
        if (i >= 0) {
          if (d.events[i].skip) o.skip = d.events[i].skip;
          d.events[i] = o;
        } else d.events.push(o);
      }
      for (const t of pending) d.tasks.push({ id: uid(), text: t, ev: o.id });
    }, one ? 'Occurrence modifiée' : raw ? 'Événement modifié' : 'Événement ajouté');
    router.back();
  };

  const remove = () => {
    if (!raw) return;
    const all = () => { update((d) => { d.events = d.events.filter((e) => e.id !== raw.id); }, 'Événement supprimé'); router.back(); };
    const one = () => { update((d) => { const r = d.events.find((e) => e.id === raw.id)!; r.skip = [...(r.skip || []), occ!]; }, 'Occurrence supprimée'); router.back(); };
    if (occ) Alert.alert('Supprimer', 'Cet événement se répète.', [{ text: 'Cette occurrence', onPress: one }, { text: 'Toute la série', style: 'destructive', onPress: all }, { text: 'Annuler', style: 'cancel' }]);
    else Alert.alert('Supprimer cet événement ?', f.title, [{ text: 'Supprimer', style: 'destructive', onPress: all }, { text: 'Annuler', style: 'cancel' }]);
  };

  const move = (min: number, days = 0) => {
    if (!raw) return;
    update((d) => shiftEvent(d, raw.id, occ || raw.date, min, days), 'Rendez-vous décalé');
    router.back();
  };

  const extract = async () => {
    const txt = f.minutes.trim();
    if (!txt) return setErr('Écrivez ou dictez d’abord des notes de réunion.');
    setBusy(true);
    let r = { resume: '', taches: [] as string[] };
    if (aiReady(st)) {
      try {
        r = await aiTasks(st, txt, true);
      } catch (e) {
        say(e instanceof Error && e.message.length < 80 ? e.message : 'Assistant indisponible : analyse locale utilisée.');
      }
    }
    if (!r.taches.length) r.taches = localTasks(txt);
    setBusy(false);
    if (r.resume) set('minutes', 'Compte rendu\n' + r.resume + '\n\nNotes\n' + txt);
    if (r.taches.length) setPending((x) => [...x, ...r.taches]);
    else setErr('Aucune tâche repérée : commencez chaque action par « - ».');
  };

  const msgInfo = () => ({
    title: f.title || 'Rendez-vous',
    when: `${fmtLong(parseISO(f.date))}${f.all ? '' : ` à ${hfr(f.start)}${f.zone !== 'kin' ? ' (heure de ' + ZONES[f.zone].name + ')' : ''}`}`,
    place: f.place.trim() || undefined,
    visio: f.visio.trim() || undefined,
  });
  const share = () => {
    const msg = `${f.title}\n${fmtLong(parseISO(f.date))}${f.all ? '' : ` à ${hfr(f.start)} (heure de ${ZONES[f.zone].name})`}${f.place ? '\n' + f.place : ''}`;
    Share.share({ message: msg }).catch(() => {});
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: raw ? 'Modifier' : 'Nouvel événement' }} />
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 60 }]} keyboardShouldPersistTaps="handled">
        {occ && (
          <View style={{ marginBottom: 14 }}>
            <Text style={s.label}>Cet événement se répète. Modifier :</Text>
            <Seg value={scope} onChange={(v) => { setScope(v); set('date', v === 'all' ? raw!.date : occ); }} options={[['one', 'Cette occurrence'], ['all', 'Toute la série']]} />
          </View>
        )}
        <Field label="Titre" value={f.title} onChangeText={(t) => set('title', t)} maxLength={120} autoFocus={!raw} placeholder="Réunion, échéance, mission…" />
        <DateField label="Date" value={f.date} onChange={(d) => set('date', d)} />
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 14 }]}>
          <Text style={s.body}>Toute la journée</Text>
          <Switch value={f.all} onValueChange={(v) => set('all', v)} />
        </View>
        {!f.all && (
          <>
            <View style={{ gap: 12, marginBottom: 14 }}>
              <TimeField label="Début" value={f.start} onChange={(v) => { const d = t2m(f.end) - t2m(f.start); setF((x) => ({ ...x, start: v, end: m2t(t2m(v) + Math.max(15, d)) })); setForce(false); }} />
              <TimeField label="Fin" value={f.end} onChange={(v) => set('end', v)} />
            </View>
            <Text style={s.label}>Heure de</Text>
            <Seg<Zone> value={f.zone} onChange={(v) => set('zone', v)} options={[['kin', 'Kinshasa (UTC+1)'], ['lub', 'Lubumbashi (UTC+2)']]} />
            <View style={{ height: 14 }} />
          </>
        )}
        <Text style={s.label}>Catégorie</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {(Object.keys(CATS) as Cat[]).map((k) => <Chip key={k} label={CATS[k]} on={f.cat === k} onPress={() => set('cat', k)} />)}
        </View>
        <Field label="Lieu" value={f.place} onChangeText={(t) => set('place', t)} maxLength={120} placeholder="Gombe, salle du conseil…" />
        <Field label="Trajet (minutes)" value={f.travel} onChangeText={(t) => set('travel', t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="0" />
        <Text style={s.label}>Agenda</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {st.cals.map((c) => <Chip key={c.id} label={c.name} on={f.cal === c.id} onPress={() => set('cal', c.id)} />)}
        </View>
        {!(occ && scope === 'one') && (
          <>
            <Text style={s.label}>Répétition</Text>
            <View style={{ marginBottom: 14 }}>
              <Seg<Rep> value={f.rep} onChange={(v) => set('rep', v)} options={[['', 'Aucune'], ['w', 'Chaque semaine'], ['m', 'Chaque mois']]} />
            </View>
          </>
        )}
        <Text style={s.label}>Rappel</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {REMS.map(([v, l]) => <Chip key={v} label={l} on={f.rem === v} onPress={() => set('rem', v)} />)}
        </View>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
          <Text style={[s.body, { flex: 1 }]}>Proposé, à valider</Text>
          <Switch value={f.stat} onValueChange={(v) => set('stat', v)} />
        </View>
        <View style={[s.row, { justifyContent: 'space-between', marginBottom: 14 }]}>
          <Text style={[s.body, { flex: 1 }]}>Confidentiel : masqué sans empreinte, visage ou code, jamais recopié dans Google ou Outlook</Text>
          <Switch value={f.conf} onValueChange={async (v) => { if (v && !unlocked && !(await authenticate('Protéger ce rendez-vous'))) return; set('conf', v); }} />
        </View>
        <Text style={s.label}>Participants</Text>
        {f.people.map((p, i) => (
          <PersonRow
            key={(p.cid || p.name) + i}
            p={p}
            message={eventMessage(p, msgInfo(), 'invite')}
            onRemove={() => set('people', f.people.filter((_, j) => j !== i))}
            extra={p.phone ? <Btn small title="Rappel" accessibilityLabel={`Envoyer un rappel à ${p.name} sur WhatsApp`} onPress={() => openWhatsApp(eventMessage(p, msgInfo(), 'rappel'), p.phone, say)} /> : null}
          />
        ))}
        <View style={[s.wrap, { marginTop: 8, marginBottom: 16 }]}>
          <PickContact onPick={(p) => { if (!f.people.some((x) => x.cid && x.cid === p.cid)) setF((x) => ({ ...x, people: [...x.people, p], guests: p.email && !guestList(x.guests).includes(p.email) ? [x.guests, p.email].filter((g) => g.trim()).join(', ') : x.guests })); }} title="+ Participant depuis mes contacts" />
          <Btn small title="Envoyer sur WhatsApp" onPress={() => openWhatsApp(eventMessage(null, msgInfo(), raw ? 'rappel' : 'invite'), undefined, say)} />
        </View>
        <Field label="Invités (e-mails séparés par des virgules)" value={f.guests} onChangeText={(t) => set('guests', t)} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="secretariat@exemple.cd, …" />
        <Field label="Lien de visioconférence (Meet, Zoom, Teams)" value={f.visio} onChangeText={(t) => set('visio', t)} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://meet.google.com/…" />
        {(!!f.visio.trim() || guestList(f.guests).length > 0 || !!raw) && !f.conf && (
          <View style={[s.wrap, { marginBottom: 16 }]}>
            {/^https:\/\//.test(f.visio.trim()) && <Btn small title="Rejoindre la visio" onPress={() => Linking.openURL(f.visio.trim()).catch(() => say('Lien impossible à ouvrir.'))} />}
            {guestList(f.guests).length > 0 && <Btn small title="Inviter par e-mail" onPress={() => Linking.openURL(mailto(f, guestList(f.guests))).catch(() => say('Aucune application de messagerie trouvée.'))} />}
            <Btn small title="Ajouter à Google Agenda" onPress={() => Linking.openURL(googleUrl(f, guestList(f.guests))).catch(() => say('Lien impossible à ouvrir.'))} />
          </View>
        )}
        <Field label="Notes" value={f.notes} onChangeText={(t) => set('notes', t)} multiline maxLength={1000} />
        <Field label="Notes de réunion et compte rendu" value={f.minutes} onChangeText={(t) => set('minutes', t)} multiline maxLength={6000} placeholder="Dictez avec le micro du clavier. Une ligne qui commence par « - » devient une tâche." />
        <Btn title={busy ? 'Analyse…' : aiReady(st) ? 'Compte rendu et tâches' : 'Extraire les tâches'} onPress={extract} disabled={busy} />
        {[...linkedTasks.map((t) => `${t.done ? '✓ ' : ''}${t.text}`), ...pending].map((t, i) => (
          <View key={i} style={[s.row, { paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line }]}>
            <Text style={[s.body, { flex: 1 }]}>{t}</Text>
            {i >= linkedTasks.length && <Btn small title="Retirer" onPress={() => setPending((x) => x.filter((_, j) => j !== i - linkedTasks.length))} />}
          </View>
        ))}
        {raw && (
          <View style={{ marginTop: 18 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={s.h2}>Notes liées</Text>
              <Btn small title="+ Note liée" onPress={() => router.push({ pathname: '/note', params: { ev: raw.id } })} />
            </View>
            {linkedNotes.map((n) => (
              <Pressable key={n.id} onPress={() => router.push({ pathname: '/note', params: { id: n.id } })} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line }}>
                <Text style={s.body}>{n.conf && !unlocked ? 'Note confidentielle' : n.title || 'Sans titre'}</Text>
              </Pressable>
            ))}
            {!linkedNotes.length && <Text style={s.small}>Aucune note liée.</Text>}
            {!f.all && (
              <>
                <Text style={[s.h2, { marginTop: 18, marginBottom: 8 }]}>Décaler</Text>
                <View style={s.wrap}>
                  <Btn small title="−1 h" onPress={() => move(-60)} />
                  <Btn small title="−15 min" onPress={() => move(-15)} />
                  <Btn small title="+15 min" onPress={() => move(15)} />
                  <Btn small title="+1 h" onPress={() => move(60)} />
                  <Btn small title="Au lendemain" onPress={() => move(0, 1)} />
                </View>
              </>
            )}
          </View>
        )}
        {!!err && <Text style={{ color: C.danger, fontWeight: '600', marginTop: 14 }} accessibilityLiveRegion="polite">{err}</Text>}
        <View style={[s.wrap, { marginTop: 18, justifyContent: 'flex-end' }]}>
          {raw && <Btn title="Supprimer" onPress={remove} />}
          {raw && <Btn title="Dupliquer" onPress={() => router.replace({ pathname: '/evenement', params: { title: f.title + ' (copie)', date: f.date, start: f.start, end: f.end, all: f.all ? '1' : '', place: f.place, cat: f.cat } })} />}
          {raw && !f.conf && <Btn title="Partager" onPress={share} />}
          <Btn primary title={force ? 'Enregistrer quand même' : 'Enregistrer'} onPress={saveNow} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}


const guestList = (x: string) => x.split(/[\s,;]+/).map((g) => g.trim()).filter((g) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(g)).slice(0, 50);

interface Form { title: string; date: string; all: boolean; start: string; end: string; zone: Zone; place: string; notes: string; visio: string }
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function when(f: Form) {
  if (f.all) return `${f.date.replace(/-/g, '')}/${iso(addDays(parseISO(f.date), 1)).replace(/-/g, '')}`;
  return `${stamp(instantOf(f.date, f.start, f.zone))}/${stamp(instantOf(f.date, isTime(f.end) ? f.end : f.start, f.zone))}`;
}
/** Lien « Ajouter à Google Agenda » : ouvre Google Agenda (application ou site) avec l'événement prérempli. */
function googleUrl(f: Form, guests: string[]) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: f.title, dates: when(f), ctz: f.zone === 'lub' ? 'Africa/Lubumbashi' : 'Africa/Kinshasa' });
  if (f.place) q.set('location', f.place);
  const details = [f.notes, f.visio ? 'Visioconférence : ' + f.visio : ''].filter(Boolean).join('\n\n');
  if (details) q.set('details', details);
  if (guests.length) q.set('add', guests.join(','));
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
function mailto(f: Form, guests: string[]) {
  const body = `${f.title}\n${fmtLong(parseISO(f.date))}${f.all ? '' : ` de ${hfr(f.start)} à ${hfr(isTime(f.end) ? f.end : f.start)} (heure de ${ZONES[f.zone].name})`}${f.place ? '\nLieu : ' + f.place : ''}${f.visio ? '\nVisioconférence : ' + f.visio : ''}`;
  return `mailto:${guests.join(',')}?subject=${encodeURIComponent('Invitation : ' + f.title)}&body=${encodeURIComponent(body)}`;
}
