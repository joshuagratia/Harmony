import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { freeSlots } from '../lib/agenda';
import { cap, fmtLong, m2t, parseISO } from '../lib/dates';
import { useAgenda } from '../store';
import { C, Chip, s } from '../ui/kit';

export default function SlotScreen() {
  const { st, dev } = useAgenda();
  const [dur, setDur] = useState(60);
  const slots = useMemo(() => freeSlots(st, dev, dur, new Date(), 10), [st, dev, dur]);
  return (
    <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 60 }]}>
      <Text style={[s.small, { marginBottom: 10 }]}>Créneaux libres du lundi au vendredi entre 8 h et 18 h, dans les agendas affichés et ceux de Google et Outlook, hors jours fériés et missions.</Text>
      <View style={[s.wrap, { marginBottom: 12 }]}>
        {[30, 60, 90, 120].map((v) => <Chip key={v} label={v < 60 ? '30 min' : v === 90 ? '1 h 30' : `${v / 60} h`} on={dur === v} onPress={() => setDur(v)} />)}
      </View>
      {slots.map(([d, a, b]) => (
        <Pressable
          key={d + a}
          accessibilityRole="button"
          onPress={() => router.replace({ pathname: '/evenement', params: { date: d, start: m2t(a), end: m2t(b), cat: 'reunion' } })}
          style={({ pressed }) => [{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderColor: C.line }, pressed && { backgroundColor: C.soft }]}
        >
          <Text style={s.body}>{cap(fmtLong(parseISO(d)))}</Text>
          <Text style={[s.body, { fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{m2t(a)} – {m2t(b)}</Text>
        </Pressable>
      ))}
      {!slots.length && <Text style={s.empty}>Aucun créneau libre sur trois semaines.</Text>}
    </ScrollView>
  );
}
