import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { billGroups, fmtMoney, fmtTotals, monthTotals } from '../lib/bills';
import { fmtMonth, fmtShort, parseISO, todayISO } from '../lib/dates';
import type { Bill } from '../lib/types';
import { useAgenda } from '../store';
import { BillRow } from '../ui/BillRow';
import { Btn, C, s } from '../ui/kit';

/** Factures, loyers et frais : ce qui est à payer, quand, combien, et ce qui a été payé. */
export default function PaymentsScreen() {
  const { st } = useAgenda();
  const today = todayISO();
  const g = billGroups(st, today);
  const m = monthTotals(st, today.slice(0, 7));
  const paid = st.bills
    .flatMap((b) => (b.history || []).map((h) => ({ b, h })))
    .sort((x, y) => y.h.date.localeCompare(x.h.date))
    .slice(0, 12);
  return (
    <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 80 }]}>
      <View style={{ borderWidth: 1.5, borderColor: C.ink, borderRadius: 14, padding: 14, gap: 4, marginBottom: 14 }}>
        <Text style={s.small}>{fmtMonth(parseISO(today))}</Text>
        <Text style={{ fontSize: 22, fontWeight: '700', color: C.ink }}>À payer : {fmtTotals(m.toPay)}</Text>
        <Text style={s.body}>Déjà payé : {fmtTotals(m.paid)}</Text>
        <Text style={s.small}>{m.nToPay} échéance{m.nToPay > 1 ? 's' : ''} ce mois-ci. Montants par devise, sans conversion.</Text>
      </View>
      <Btn primary title="+ Ajouter un paiement" onPress={() => router.push('/facture')} />
      <Section title="En retard" items={g.late} today={today} />
      <Section title="Dans les 7 jours" items={g.week} today={today} />
      <Section title="Plus tard" items={g.later} today={today} />
      {!g.late.length && !g.week.length && !g.later.length && <Text style={s.empty}>Aucun paiement enregistré. Ajoutez votre loyer, vos factures d’électricité, d’eau, d’internet ou vos frais scolaires.</Text>}
      {paid.length > 0 && (
        <View style={{ marginTop: 20 }}>
          <Text style={s.h2}>Derniers paiements</Text>
          {paid.map(({ b, h }, i) => (
            <Pressable key={b.id + h.date + i} onPress={() => router.push({ pathname: '/facture', params: { id: b.id } })} style={[s.row, { justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.body}>{b.name}</Text>
                <Text style={s.small}>Payé le {fmtShort(parseISO(h.date))}{h.method ? ' · ' + h.method : ''} · échéance du {fmtShort(parseISO(h.period))}</Text>
              </View>
              <Text style={[s.body, { fontWeight: '600', fontVariant: ['tabular-nums'] }]}>{fmtMoney(h.amount, b.cur)}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Text style={[s.small, { marginTop: 18 }]}>Harmony vous rappelle chaque paiement à 9 h, le nombre de jours choisi avant l’échéance puis le jour même. Elle n’effectue aucun paiement : réglez avec votre moyen habituel puis appuyez sur « Payé ».</Text>
    </ScrollView>
  );
}

function Section({ title, items, today }: { title: string; items: Bill[]; today: string }) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={s.h2}>{title}</Text>
      {items.map((b) => <BillRow key={b.id} b={b} today={today} />)}
    </View>
  );
}
