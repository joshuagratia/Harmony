import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { aiParse, aiReady } from '../../lib/ai';
import { itemsOn, type Item } from '../../lib/agenda';
import { CATS, CAT_TONE, addDays, cap, dayName, dayShort, fmtLong, fmtMonth, fmtShort, iso, m2t, parseISO, startOfWeek, t2m, todayISO } from '../../lib/dates';
import { openInDeviceCalendar } from '../../lib/device';
import { parseQuick } from '../../lib/parse';
import type { Cat } from '../../lib/types';
import { useAgenda } from '../../store';
import { PasteButton, birthdayWish, openWhatsApp } from '../../ui/People';
import { Btn, C, Header, ItemRow, MonthGrid, Seg, s } from '../../ui/kit';

type View_ = 'jour' | 'semaine' | 'mois' | 'liste';
const HH = 56;

export default function AgendaScreen() {
  const { st, dev, unlocked, authenticate, refreshDevice, say } = useAgenda();
  const [v, setV] = useState<View_>('jour');
  const [cur, setCur] = useState(() => new Date());
  const [sel, setSel] = useState(todayISO());
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const gridY = useRef(0);
  useEffect(() => {
    if (v !== 'jour') return;
    const h = iso(cur) === todayISO() ? Math.max(0, new Date().getHours() - 1) : 7;
    const t = setTimeout(() => scroller.current?.scrollTo({ y: gridY.current + Math.min(h, 16) * HH, animated: false }), 60);
    return () => clearTimeout(t);
  }, [v, cur]);
  const opts = { unlocked };
  const on = (d: string) => itemsOn(st, d, dev, opts);

  const open = async (it: Item) => {
    if (it.kind === 'hol') return;
    if (it.kind === 'bill') return router.push({ pathname: '/facture', params: { id: it.id } });
    if (it.kind === 'bday') {
      const b = st.bdays.find((x) => x.cid === it.id);
      if (b) openWhatsApp(birthdayWish(b), b.phone, say);
      return;
    }
    if (it.kind === 'dev') {
      if (!(await openInDeviceCalendar(it.id))) say('Impossible d’ouvrir cet événement dans le calendrier du téléphone.');
      return;
    }
    if (it.locked && !(await authenticate('Voir le rendez-vous confidentiel'))) return;
    router.push({ pathname: '/evenement', params: { id: it.id, occ: it.date } });
  };
  const create = (p: Record<string, string>) => router.push({ pathname: '/evenement', params: p });

  const quick = async () => {
    const text = q.trim();
    if (!text) return;
    setBusy(true);
    const now = new Date();
    let p: { title: string; date: string; start: string; end: string; all: boolean; place: string; cat: Cat } | null = null;
    if (aiReady(st)) {
      try {
        p = await aiParse(st, text, iso(now), dayName(now));
      } catch {
        p = null;
      }
    }
    if (!p) p = parseQuick(text, now, sel);
    setBusy(false);
    setQ('');
    create({ title: p.title, date: p.date, start: p.start, end: p.end, all: p.all ? '1' : '', place: p.place, cat: p.cat });
  };

  const shift = (n: number) => {
    const c = cur;
    const nx = v === 'mois' ? new Date(c.getFullYear(), c.getMonth() + n, 1) : addDays(c, v === 'jour' ? n : v === 'semaine' ? 7 * n : 30 * n);
    setCur(nx);
    if (v === 'jour') setSel(iso(nx));
  };
  const goToday = () => {
    setCur(new Date());
    setSel(todayISO());
  };

  const title =
    v === 'jour' ? fmtShort(cur) : v === 'mois' ? fmtMonth(cur) : v === 'semaine' ? `Semaine du ${fmtShort(startOfWeek(cur))}` : `Dès le ${fmtShort(cur)}`;

  return (
    <View style={s.screen}>
      <Header title={title} right={<Btn small title="Aujourd’hui" onPress={goToday} />} />
      <View style={[s.pad, { gap: 10, paddingBottom: 10 }]}>
        <View style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: C.ink, borderRadius: 12, padding: 4, gap: 6 }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={quick}
            returnKeyType="done"
            placeholder="Réunion avec le DG jeudi 10 h à la Gombe"
            placeholderTextColor="#8a8a8a"
            accessibilityLabel="Saisie rapide. Écrivez ou dictez avec le micro du clavier."
            style={{ flex: 1, minWidth: 0, width: 0, minHeight: 44, fontSize: 16, paddingHorizontal: 10, color: C.ink }}
          />
          {!q && <PasteButton onText={setQ} />}
          <Btn primary small title={busy ? 'Analyse…' : 'Ajouter'} onPress={quick} disabled={busy} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {aiReady(st) && <Btn small title="Assistant" onPress={() => router.push('/assistant')} />}
          <Btn small title="Briefing du jour" onPress={() => router.push('/briefing')} />
          <Btn small title="Paiements" onPress={() => router.push('/paiements')} />
          <Btn small title="Trouver un créneau" onPress={() => router.push('/creneau')} />
          <Btn small title="+ Événement" onPress={() => create({ date: sel })} />
        </ScrollView>
        <Seg<View_> value={v} onChange={setV} options={[['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['liste', 'Liste']]} />
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Btn small title="‹ Précédent" onPress={() => shift(-1)} />
          <Btn small title="Suivant ›" onPress={() => shift(1)} />
        </View>
      </View>
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refreshDevice(); setRefreshing(false); }} />}
      >
        {v === 'jour' && <DayTimeline onGridY={(y) => (gridY.current = y)} date={iso(cur)} items={on(iso(cur))} onOpen={open} onCreate={(start) => create({ date: iso(cur), start, end: m2t(t2m(start) + 60) })} />}
        {v === 'semaine' && <Week start={startOfWeek(cur)} on={on} onOpen={open} onDay={(d) => { setCur(parseISO(d)); setSel(d); setV('jour'); }} />}
        {v === 'mois' && (
          <View style={s.pad}>
            <MonthGrid month={cur} selected={sel} onSelect={setSel} marks={(d) => on(d).map((i) => CAT_TONE[i.tone])} />
            <Text style={[s.h2, { marginTop: 16 }]}>{cap(fmtLong(parseISO(sel)))}</Text>
            {on(sel).map((it) => <ItemRow key={it.key} it={it} onPress={() => open(it)} />)}
            {!on(sel).length && <Text style={s.empty}>Rien de prévu.</Text>}
            <Btn title="+ Ajouter ce jour" onPress={() => create({ date: sel })} style={{ marginTop: 10 }} />
          </View>
        )}
        {v === 'liste' && <List from={cur} on={on} onOpen={open} />}
      </ScrollView>
    </View>
  );
}

/** Vue horaire d'une journée : rendez-vous à leur place, case vide → nouveau rendez-vous. */
function DayTimeline({ date, items, onOpen, onCreate, onGridY }: { date: string; items: Item[]; onOpen: (i: Item) => void; onCreate: (start: string) => void; onGridY: (y: number) => void }) {
  const all = items.filter((i) => i.all);
  const timed = useMemo(() => layout(items.filter((i) => !i.all)), [items]);
  const isToday = date === todayISO();
  const now = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();
  return (
    <View style={s.pad}>
      {all.map((it) => <ItemRow key={it.key} it={it} compact onPress={it.kind === 'hol' ? undefined : () => onOpen(it)} />)}
      <View style={{ height: 24 * HH, marginTop: 8 }} onLayout={(e) => onGridY(e.nativeEvent.layout.y)}>
        {Array.from({ length: 48 }, (_, k) => (
          <Pressable
            key={k}
            onPress={() => onCreate(m2t(k * 30))}
            accessibilityLabel={`Créer un rendez-vous à ${m2t(k * 30)}`}
            style={{ position: 'absolute', top: (k * HH) / 2, left: 0, right: 0, height: HH / 2, flexDirection: 'row', borderTopWidth: k % 2 ? 0 : 1, borderColor: C.line }}
          >
            {k % 2 === 0 && <Text style={{ width: 46, fontSize: 12, color: C.mute, marginTop: -8, backgroundColor: C.bg, fontVariant: ['tabular-nums'] }}>{k / 2} h</Text>}
          </Pressable>
        ))}
        {timed.map(({ it, a, b, col, n }) => {
          const w = `${100 / n}%` as const;
          return (
            <View key={it.key} style={{ position: 'absolute', top: (a / 60) * HH + 1, height: Math.max(24, ((b - a) / 60) * HH - 2), left: 50, right: 2 }} pointerEvents="box-none">
              <View style={{ flexDirection: 'row', height: '100%' }} pointerEvents="box-none">
                <View style={{ width: `${(col * 100) / n}%` }} pointerEvents="none" />
                <Pressable
                  onPress={() => onOpen(it)}
                  accessibilityRole="button"
                  accessibilityLabel={`${it.start} à ${it.end}, ${it.title}`}
                  style={{ width: w, height: '100%', backgroundColor: it.focus ? '#EFEFEF' : '#fff', borderWidth: 1, borderColor: '#d0d0d0', borderLeftWidth: 4, borderLeftColor: CAT_TONE[it.tone], borderStyle: it.prop ? 'dashed' : 'solid', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden' }}
                >
                  {b - a < 45 ? (
                    <Text style={{ fontSize: 13, color: C.ink }} numberOfLines={1}>
                      <Text style={{ fontWeight: '600' }}>{it.title}</Text> · {it.start}
                    </Text>
                  ) : (
                    <>
                      <Text style={{ fontWeight: '600', fontSize: 14, color: C.ink }} numberOfLines={1}>{it.title}</Text>
                      <Text style={[s.small, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{it.start} – {it.end}{it.place ? ' · ' + it.place : ''}</Text>
                      {it.depart && b - a >= 60 ? <Text style={{ fontSize: 12, fontWeight: '700' }} numberOfLines={1}>Partir à {it.depart}</Text> : null}
                    </>
                  )}
                </Pressable>
              </View>
            </View>
          );
        })}
        {isToday && <View pointerEvents="none" style={{ position: 'absolute', top: (nowM / 60) * HH, left: 46, right: 0, height: 2, backgroundColor: '#000' }} />}
      </View>
    </View>
  );
}

function layout(items: Item[]) {
  const it = items
    .map((x) => {
      const a = t2m(x.start);
      let b = t2m(x.end);
      if (b <= a) b = Math.min(1440, a + 30);
      return { it: x, a, b: Math.max(b, a + 20), col: 0, n: 1 };
    })
    .sort((x, y) => x.a - y.a || y.b - x.b);
  let cl: typeof it = [], end = -1, cols: number[] = [];
  const flush = () => {
    const n = Math.max(...cl.map((x) => x.col)) + 1;
    cl.forEach((x) => (x.n = n));
    cl = [];
    cols = [];
  };
  for (const x of it) {
    if (cl.length && x.a >= end) {
      flush();
      end = -1;
    }
    let c = cols.findIndex((v) => v <= x.a);
    if (c < 0) {
      c = cols.length;
      cols.push(0);
    }
    cols[c] = x.b;
    x.col = c;
    cl.push(x);
    end = Math.max(end, x.b);
  }
  if (cl.length) flush();
  return it;
}

function Week({ start, on, onOpen, onDay }: { start: Date; on: (d: string) => Item[]; onOpen: (i: Item) => void; onDay: (d: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => iso(addDays(start, i)));
  const sum: Partial<Record<Cat, number>> = {};
  let tot = 0;
  for (const d of days)
    for (const i of on(d))
      if (!i.all && i.kind === 'ev') {
        const m = Math.max(0, t2m(i.end) - t2m(i.start));
        sum[i.tone as Cat] = (sum[i.tone as Cat] || 0) + m;
        tot += m;
      }
  const mx = Math.max(1, ...Object.values(sum).map(Number));
  const h = (m: number) => (m / 60).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' h';
  return (
    <View style={s.pad}>
      <View style={{ paddingVertical: 12, gap: 6, borderBottomWidth: 1, borderColor: C.line }}>
        <Text style={s.h2}>{`Bilan : ${h(tot)} planifiées${sum.reunion ? `, dont ${Math.round((sum.reunion / tot) * 100)} % en réunion` : ''}`}</Text>
        {(Object.keys(CATS) as Cat[]).filter((k) => sum[k]).map((k) => (
          <View key={k} style={[s.row, { gap: 10 }]}>
            <Text style={{ width: 100, fontSize: 14 }}>{CATS[k]}</Text>
            <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: C.soft }}>
              <View style={{ width: `${Math.round(((sum[k] || 0) / mx) * 100)}%`, height: '100%', borderRadius: 5, backgroundColor: CAT_TONE[k] }} />
            </View>
            <Text style={{ width: 50, textAlign: 'right', fontSize: 14, fontVariant: ['tabular-nums'] }}>{h(sum[k] || 0)}</Text>
          </View>
        ))}
      </View>
      {days.map((d) => {
        const it = on(d), dt = parseISO(d), tod = d === todayISO();
        return (
          <View key={d} style={{ paddingTop: 14 }}>
            <Pressable onPress={() => onDay(d)} accessibilityRole="button" style={s.row}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: tod ? C.ink : C.soft }}>
                <Text style={{ fontWeight: '700', color: tod ? '#fff' : C.ink }}>{dt.getDate()}</Text>
              </View>
              <Text style={s.h2}>{cap(dayShort(dt))}</Text>
            </Pressable>
            {it.map((i) => <ItemRow key={i.key} it={i} compact onPress={i.kind === 'hol' ? undefined : () => onOpen(i)} />)}
            {!it.length && <Text style={[s.small, { paddingVertical: 6 }]}>Libre</Text>}
          </View>
        );
      })}
    </View>
  );
}

function List({ from, on, onOpen }: { from: Date; on: (d: string) => Item[]; onOpen: (i: Item) => void }) {
  const days = Array.from({ length: 60 }, (_, i) => iso(addDays(from, i))).map((d) => [d, on(d)] as const).filter(([, it]) => it.length);
  return (
    <View style={s.pad}>
      {days.map(([d, it]) => (
        <View key={d} style={{ paddingTop: 16 }}>
          <Text style={s.h2}>{cap(fmtLong(parseISO(d)))}{d === todayISO() ? ' · aujourd’hui' : ''}</Text>
          {it.map((i) => <ItemRow key={i.key} it={i} onPress={i.kind === 'hol' ? undefined : () => onOpen(i)} />)}
        </View>
      ))}
      {!days.length && <Text style={s.empty}>Aucun événement sur les 60 prochains jours.</Text>}
    </View>
  );
}
