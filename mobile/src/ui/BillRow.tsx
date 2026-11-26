import { router } from 'expo-router';
import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { BILL_CATS, dueLabel, fmtMoney, markPaid } from '../lib/bills';
import { fmtShort, parseISO } from '../lib/dates';
import type { Bill } from '../lib/types';
import { useAgenda } from '../store';
import { Btn, C, s } from './kit';
import { haptic } from './motion';

/** Une ligne « à payer » : nom, échéance, montant, bouton « Payé ». */
export function BillRow({ b, today, compact }: { b: Bill; today: string; compact?: boolean }) {
  const { update } = useAgenda();
  const late = b.due < today;
  const pay = () =>
    Alert.alert('Marquer comme payé ?', `${b.name}${b.amount ? ' · ' + fmtMoney(b.amount, b.cur) : ''}\nÉchéance du ${fmtShort(parseISO(b.due))}`, [
      { text: 'Payé', onPress: () => { haptic.done(); update((d) => markPaid(d, b.id, today), b.rep ? `Payé · prochaine échéance programmée` : 'Payé'); } },
      { text: 'Annuler', style: 'cancel' },
    ]);
  return (
    <View style={[s.row, { paddingVertical: compact ? 8 : 11, borderBottomWidth: 1, borderColor: C.line, gap: 12 }]}>
      <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/facture', params: { id: b.id } })} accessibilityRole="button">
        <Text style={[s.body, { fontWeight: '600' }]}>{b.name}</Text>
        <Text style={[s.small, late && { color: C.ink, fontWeight: '700' }]}>
          {dueLabel(b.due, today)} · {fmtShort(parseISO(b.due))}{b.method ? ' · ' + b.method : ''}{compact || BILL_CATS[b.cat] === b.name ? '' : ' · ' + BILL_CATS[b.cat]}
        </Text>
      </Pressable>
      {!!b.amount && <Text style={[s.body, { fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{fmtMoney(b.amount, b.cur)}</Text>}
      <Btn small primary={late || b.due === today} title="Payé" accessibilityLabel={`Marquer ${b.name} comme payé`} onPress={pay} />
    </View>
  );
}
