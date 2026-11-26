import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Animated, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { FadeIn, usePulse, useSmooth } from '../../ui/motion';
import { dayPlan, firstGap, fmtDur, type Step } from '../../lib/day';
import { addDays, cap, fmtLong, iso, m2t, parseISO, todayISO } from '../../lib/dates';
import { openInDeviceCalendar } from '../../lib/device';
import { addTaskFromText, completeTask } from '../../lib/tasks';
import { billGroups } from '../../lib/bills';
import { useAgenda } from '../../store';
import { BillRow } from '../../ui/BillRow';
import { PasteButton, birthdayWish, openWhatsApp } from '../../ui/People';
import { Btn, C, Check, Header, s } from '../../ui/kit';

/** Le fil de la journée, à la manière de Structured : rendez-vous et tâches sur une seule ligne du temps. */
export default function TodayScreen() {
  const { st, dev, unlocked, update, authenticate, say } = useAgenda();
  const [day, setDay] = useState(todayISO());
  const [q, setQ] = useState('');
  const plan = useMemo(() => dayPlan(st, dev, day, unlocked), [st, dev, day, unlocked]);
  const progress = useSmooth(plan.progress, 600);
  const isToday = day === todayISO();
  const dueBills = useMemo(() => { const g = billGroups(st, todayISO()); return [...g.late, ...g.week].slice(0, 6); }, [st]);
  const now = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();

  const add = () => {
    const v = q.trim();
    if (!v) return;
    const ref = parseISO(day);
    ref.setHours(now.getHours(), now.getMinutes());
    update((d) => { addTaskFromText(d, v, ref, { due: day }); }, undefined, false);
    setQ('');
  };

  const toggle = (sp: Step) => {
    if (sp.kind === 'task') update((d) => completeTask(d, sp.id, todayISO()), sp.done ? undefined : 'Bravo, c’est fait');
    else if (sp.kind === 'ev') update((d) => { const k = sp.id + day; if (d.evDone[k]) delete d.evDone[k]; else d.evDone[k] = true; }, undefined, false);
  };
  const open = async (sp: Step) => {
    if (sp.kind === 'task') return router.push({ pathname: '/tache', params: { id: sp.id } });
    if (sp.kind === 'dev') return void openInDeviceCalendar(sp.id);
    if (sp.locked && !(await authenticate('Voir le rendez-vous confidentiel'))) return;
    router.push({ pathname: '/evenement', params: { id: sp.id, occ: day } });
  };
  const place = (taskId: string, at?: number) => {
    const t = st.tasks.find((x) => x.id === taskId);
    const dur = t?.dur || 30;
    const start = at ?? firstGap(plan.steps, dur, isToday ? nowM + 5 : 8 * 60);
    if (start == null) return say('Plus de place libre aujourd’hui avant 21 h.');
    update((d) => { const x = d.tasks.find((y) => y.id === taskId); if (x) { x.due = day; x.time = m2t(start); x.dur = dur; } }, `Casée à ${m2t(start)}`);
  };

  let nowShown = !isToday;
  let offered = false;
  return (
    <View style={s.screen}>
      <Header title={isToday ? 'Aujourd’hui' : cap(fmtLong(parseISO(day)))} right={
        <View style={s.row}>
          <Btn small title="‹" accessibilityLabel="Jour précédent" onPress={() => setDay(iso(addDays(parseISO(day), -1)))} />
          {!isToday && <Btn small title="Auj." accessibilityLabel="Revenir à aujourd’hui" onPress={() => setDay(todayISO())} />}
          <Btn small title="›" accessibilityLabel="Jour suivant" onPress={() => setDay(iso(addDays(parseISO(day), 1)))} />
        </View>
      } />
      <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 120 }]} keyboardShouldPersistTaps="handled">
        {isToday && <Text style={[s.small, { marginBottom: 8 }]}>{cap(fmtLong(parseISO(day)))}</Text>}
        <View style={{ marginBottom: 12 }}>
          <View style={[s.row, { justifyContent: 'space-between', marginBottom: 6 }]}>
            <Text style={s.small}>{plan.doneN} sur {plan.steps.length} fait{plan.doneN > 1 ? 's' : ''}</Text>
            <Text style={s.small}>{Math.round(plan.progress * 100)} %</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: C.soft }}>
            <Animated.View style={{ width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: '100%', borderRadius: 4, backgroundColor: C.ink }} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: C.ink, borderRadius: 12, padding: 4, gap: 6, marginBottom: 14 }}>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={add} returnKeyType="done" placeholder="Ajouter : Appeler Paul 15h pendant 30 min" placeholderTextColor="#8a8a8a" accessibilityLabel="Ajouter une tâche à cette journée" style={{ flex: 1, minWidth: 0, width: 0, minHeight: 44, fontSize: 16, paddingHorizontal: 10, color: C.ink }} />
          {!q && <PasteButton onText={setQ} />}
          <Btn primary small title="Ajouter" onPress={add} />
        </View>

        {isToday && dueBills.length > 0 && (
          <View style={{ borderWidth: 1.5, borderColor: C.ink, borderRadius: 12, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4, marginBottom: 12 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={s.h2}>À payer bientôt</Text>
              <Btn small title="Tout voir" onPress={() => router.push('/paiements')} />
            </View>
            {dueBills.map((b) => <BillRow key={b.id} b={b} today={day} compact />)}
          </View>
        )}
        {plan.allDay.filter((i) => !(isToday && i.kind === 'bill')).map((i) => (
          <Pressable key={i.key} onPress={i.kind === 'bill' ? () => router.push({ pathname: '/facture', params: { id: i.id } }) : i.kind === 'bday' ? () => { const b = st.bdays.find((x) => x.cid === i.id); if (b) openWhatsApp(birthdayWish(b), b.phone, say); } : undefined} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 8 }}>
            <Text style={[s.body, { fontWeight: '600' }]}>{i.title}</Text>
            <Text style={s.small}>{i.kind === 'bill' ? 'Échéance' : 'Toute la journée'} · {i.meta}</Text>
          </Pressable>
        ))}

        {plan.rows.map((r, idx) => {
          const nodes: React.ReactNode[] = [];
          const startAt = r.type === 'step' ? r.step.a : r.a;
          if (!nowShown && nowM < startAt) {
            nowShown = true;
            nodes.push(<NowMark key={'now' + idx} m={nowM} />);
          }
          if (r.type === 'gap')
            nodes.push(
              <View key={'g' + r.a} style={{ flexDirection: 'row', minHeight: 44 }}>
                <View style={{ width: 52 }} />
                <View style={{ width: 44, alignItems: 'center' }}>
                  <View style={{ flex: 1, width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: '#c4c4c4' }} />
                </View>
                <View style={{ flex: 1, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={s.small}>Libre · {fmtDur(r.b - r.a)}</Text>
                  {(() => {
                    const ok = !offered && plan.toPlace.length > 0 && r.b - r.a >= (plan.toPlace[0].dur || 30) && (!isToday || r.b > nowM + 15);
                    if (!ok) return null;
                    offered = true;
                    const at = isToday ? Math.max(r.a, Math.ceil((nowM + 5) / 15) * 15) : r.a;
                    return <Btn small title={`Caser « ${plan.toPlace[0].text.slice(0, 22)}${plan.toPlace[0].text.length > 22 ? '…' : ''} »`} onPress={() => place(plan.toPlace[0].id, at)} />;
                  })()}
                </View>
              </View>,
            );
          else nodes.push(<FadeIn key={day + r.step.key} index={idx}><StepRow sp={r.step} onOpen={() => open(r.step)} onToggle={() => toggle(r.step)} /></FadeIn>);
          return nodes;
        })}
        {!nowShown && <NowMark m={nowM} />}
        {!plan.rows.length && <Text style={s.empty}>Aucun rendez-vous ni tâche à heure fixe ce jour-là.</Text>}

        <View style={{ marginTop: 22 }}>
          <Text style={s.h2}>À caser {plan.toPlace.length ? `(${plan.toPlace.length})` : ''}</Text>
          <Text style={[s.small, { marginBottom: 6 }]}>Tâches du jour ou en retard, sans heure. « Caser » les place dans le premier moment libre.</Text>
          {plan.toPlace.map((t) => (
            <View key={t.id} style={[s.row, { paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line, gap: 12 }]}>
              <Check on={false} weight={t.prio === 1 ? 3 : 2} label={`Terminer ${t.text}`} onPress={() => update((d) => completeTask(d, t.id, todayISO()), 'Bravo, c’est fait')} />
              <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/tache', params: { id: t.id } })}>
                <Text style={s.body}>{t.text}</Text>
                <Text style={s.small}>{t.due! < todayISO() ? 'En retard · ' : ''}{fmtDur(t.dur || 30)}</Text>
              </Pressable>
              <Btn small title="Caser" onPress={() => place(t.id)} />
            </View>
          ))}
          {!plan.toPlace.length && <Text style={s.small}>Rien à caser.</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

function NowMark({ m }: { m: number }) {
  const pulse = usePulse();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }} accessibilityLabel={`Maintenant, ${m2t(m)}`}>
      <Text style={{ width: 52, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{m2t(m)}</Text>
      <View style={{ width: 10, height: 10, marginLeft: 17, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#000', opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }} />
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#000' }} />
      </View>
      <View style={{ flex: 1, height: 2, backgroundColor: '#000' }} />
    </View>
  );
}

function StepRow({ sp, onOpen, onToggle }: { sp: Step; onOpen: () => void; onToggle: () => void }) {
  const h = Math.max(56, Math.min(150, ((sp.b - sp.a) / 60) * 64));
  return (
    <View style={{ flexDirection: 'row', minHeight: h }}>
      <View style={{ width: 52, paddingTop: 4 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'], color: sp.done ? C.mute : C.ink }}>{m2t(sp.a)}</Text>
      </View>
      <View style={{ width: 44, alignItems: 'center' }}>
        <View style={{ width: 40, flex: 1, borderRadius: 20, backgroundColor: sp.done ? '#bdbdbd' : sp.tone, alignItems: 'center', paddingTop: 10 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{sp.badge}</Text>
        </View>
      </View>
      <Pressable onPress={onOpen} accessibilityRole="button" style={{ flex: 1, paddingLeft: 12, paddingTop: 2, paddingBottom: 10 }}>
        <Text style={[s.body, { fontWeight: '600', textDecorationLine: sp.done ? 'line-through' : 'none', color: sp.done ? C.mute : C.ink }]}>{sp.title}</Text>
        <Text style={s.small}>{sp.sub}</Text>
        {sp.depart && !sp.done ? <Text style={{ fontSize: 13, fontWeight: '700' }}>Partir à {sp.depart}</Text> : null}
      </Pressable>
      <View style={{ paddingTop: 2, paddingLeft: 6 }}>
        {sp.kind !== 'dev' && <Check on={sp.done} onPress={onToggle} label={`${sp.done ? 'Décocher' : 'Cocher'} ${sp.title}`} />}
      </View>
    </View>
  );
}
