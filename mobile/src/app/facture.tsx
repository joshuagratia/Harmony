import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { BILL_CATS, CURRENCIES, METHODS, PAY_REPS, REMINDS, fmtMoney, markPaid, undoPaid } from '../lib/bills';
import { fmtShort, parseISO, todayISO, uid } from '../lib/dates';
import type { Bill, BillCat, Currency, PayRep } from '../lib/types';
import { useAgenda } from '../store';
import { Btn, C, Chip, DateField, Field, s } from '../ui/kit';
import { PersonRow, PickContact } from '../ui/People';

/** Message WhatsApp au bénéficiaire : paiement effectué. */
function paidMessage(b: Bill) {
  const who = b.contact ? b.contact.name.split(/\s+/)[0] : '';
  return `Bonjour${who ? ' ' + who : ''}, je vous informe que le paiement « ${b.name} »${b.amount ? ' de ' + fmtMoney(b.amount, b.cur) : ''} (échéance du ${fmtShort(parseISO(b.due))}) a été effectué${b.method ? ' par ' + b.method : ''}.${b.ref ? ' Référence : ' + b.ref + '.' : ''}`;
}

/** Fiche d'un paiement : facture, loyer, frais scolaires, abonnement… */
export default function BillScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { st, update } = useAgenda();
  const b0 = id ? st.bills.find((b) => b.id === id) : undefined;
  const [f, setF] = useState<Bill>(() => (b0 ? JSON.parse(JSON.stringify(b0)) : { id: uid(), name: '', cat: 'autre', cur: 'USD', due: todayISO(), rep: 'm', remind: 3, history: [] }));
  const [amount, setAmount] = useState(b0?.amount != null ? String(b0.amount).replace('.', ',') : '');
  const [err, setErr] = useState('');
  const set = (p: Partial<Bill>) => setF((x) => ({ ...x, ...p }));
  if (id && !b0) return <View style={[s.screen, s.pad]}><Text style={s.empty}>Ce paiement n’existe plus.</Text></View>;

  const parsed = () => {
    const t = amount.replace(/[\s ]/g, '').replace(',', '.');
    if (!t) return undefined;
    const n = Number(t);
    return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
  };
  const save = () => {
    if (!f.name.trim()) return setErr('Indiquez ce qu’il faut payer (loyer, électricité…).');
    const a = parsed();
    if (Number.isNaN(a)) return setErr('Montant invalide : chiffres seulement, par exemple 350 ou 45000.');
    const clean: Bill = { ...f, name: f.name.trim().slice(0, 80), amount: a, day: parseISO(f.due).getDate() };
    for (const k of ['payee', 'ref', 'notes', 'method'] as const) if (!clean[k]?.trim()) delete clean[k];
    if (clean.amount == null) delete clean.amount;
    update((d) => {
      const i = d.bills.findIndex((x) => x.id === clean.id);
      if (i >= 0) d.bills[i] = clean;
      else d.bills.push(clean);
    }, b0 ? 'Paiement modifié' : 'Paiement ajouté · rappels programmés', !!b0);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: b0 ? 'Paiement' : 'Nouveau paiement' }} />
      <ScrollView contentContainerStyle={[s.pad, { paddingTop: 14, paddingBottom: 60 }]} keyboardShouldPersistTaps="handled">
        <Field label="À payer" value={f.name} onChangeText={(name) => set({ name })} autoFocus={!b0} maxLength={80} placeholder="Loyer, électricité, minerval…" />
        <Text style={s.label}>Catégorie</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {(Object.keys(BILL_CATS) as BillCat[]).map((k) => <Chip key={k} label={BILL_CATS[k]} on={f.cat === k} onPress={() => set({ cat: k, name: f.name || (k === 'autre' ? '' : BILL_CATS[k]) })} />)}
        </View>
        <Field label="Montant" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="350" />
        <View style={[s.wrap, { marginBottom: 14, marginTop: -6 }]}>
          {CURRENCIES.map(([c, l]) => <Chip key={c} label={l} on={f.cur === c} onPress={() => set({ cur: c as Currency })} />)}
        </View>
        <DateField label="Prochaine échéance" value={f.due} onChange={(due) => set({ due })} />
        <Text style={s.label}>Répétition</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {PAY_REPS.map(([r, l]) => <Chip key={r || 'once'} label={l} on={f.rep === r} onPress={() => set({ rep: r as PayRep })} />)}
        </View>
        <Text style={s.label}>Me le rappeler (à 9 h)</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {REMINDS.map(([n, l]) => <Chip key={n} label={l} on={f.remind === n} onPress={() => set({ remind: n })} />)}
        </View>
        <Text style={s.label}>Moyen de paiement</Text>
        <View style={[s.wrap, { marginBottom: 14 }]}>
          {METHODS.map((m) => <Chip key={m} label={m} on={f.method === m} onPress={() => set({ method: f.method === m ? undefined : m })} />)}
        </View>
        {f.contact ? (
          <PersonRow
            p={f.contact}
            message={paidMessage(f)}
            onRemove={() => set({ contact: undefined })}
          />
        ) : null}
        <View style={[s.wrap, { marginBottom: 12, marginTop: f.contact ? 8 : 0 }]}>
          <PickContact title={f.contact ? 'Changer de contact' : 'Bénéficiaire depuis mes contacts'} onPick={(p) => set({ contact: p, payee: f.payee || p.name })} />
        </View>
        <Field label="Bénéficiaire" value={f.payee || ''} onChangeText={(payee) => set({ payee })} maxLength={80} placeholder="Propriétaire, fournisseur, école…" />
        <Field label="Référence (numéro de client, de compteur, de facture)" value={f.ref || ''} onChangeText={(ref) => set({ ref })} maxLength={80} autoCapitalize="characters" />
        <Field label="Notes" value={f.notes || ''} onChangeText={(notes) => set({ notes })} multiline maxLength={1000} />

        {b0 && (
          <View style={{ marginTop: 6, marginBottom: 10 }}>
            <Text style={s.h2}>Historique</Text>
            {(b0.history || []).map((h, i) => (
              <View key={i} style={[s.row, { justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line }]}>
                <Text style={s.body}>Payé le {fmtShort(parseISO(h.date))}{h.method ? ' · ' + h.method : ''}</Text>
                <Text style={[s.body, { fontVariant: ['tabular-nums'] }]}>{fmtMoney(h.amount, b0.cur)}</Text>
              </View>
            ))}
            {!b0.history?.length && <Text style={s.small}>Aucun paiement enregistré.</Text>}
            {b0.closed && <Text style={[s.small, { marginTop: 6 }]}>Paiement unique réglé : plus de rappel.</Text>}
          </View>
        )}
        {!!err && <Text style={{ fontWeight: '600', marginBottom: 10 }}>{err}</Text>}
        <View style={[s.wrap, { justifyContent: 'flex-end' }]}>
          {b0 && (
            <Btn title="Supprimer" onPress={() => Alert.alert('Supprimer ce paiement ?', `${b0.name}\nSes rappels et son historique seront effacés.`, [
              { text: 'Supprimer', style: 'destructive', onPress: () => { update((d) => { d.bills = d.bills.filter((x) => x.id !== b0.id); }, 'Paiement supprimé'); router.back(); } },
              { text: 'Annuler', style: 'cancel' },
            ])} />
          )}
          {b0 && !!b0.history?.length && <Btn title="Annuler le dernier paiement" onPress={() => { update((d) => undoPaid(d, b0.id), 'Dernier paiement annulé'); router.back(); }} />}
          {b0 && !b0.closed && <Btn title="Payé" onPress={() => { update((d) => markPaid(d, b0.id, todayISO()), b0.rep ? 'Payé · prochaine échéance programmée' : 'Payé'); router.back(); }} />}
          <Btn primary title="Enregistrer" onPress={save} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
