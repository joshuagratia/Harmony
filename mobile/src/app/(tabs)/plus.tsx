import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Alert, Linking, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { toICS } from '../../lib/agenda';
import { contactsPermission } from '../../lib/contacts';
import { calendarPermission, listDeviceCalendars, type DeviceCal } from '../../lib/device';
import { askExactAlarms, ensureNotificationPermission, plannedReminders, reminderHealth, rescheduleAll, scheduleTest } from '../../lib/notifications';
import type { Zone } from '../../lib/types';
import { useAgenda } from '../../store';
import { Btn, C, Chip, Field, Header, Seg, s } from '../../ui/kit';

export default function MoreScreen() {
  const { st, update, refreshDevice, refreshBirthdays, say, authenticate } = useAgenda();
  const [cals, setCals] = useState<DeviceCal[] | null>(null);
  const [perm, setPerm] = useState<boolean | null>(null);
  const [url, setUrl] = useState(st.set.aiUrl);
  const [key, setKey] = useState(st.set.aiKey);
  const set = <K extends keyof typeof st.set>(k: K, v: (typeof st.set)[K]) => update((d) => { d.set[k] = v; }, undefined, false);

  const loadCals = async (ask: boolean) => {
    const ok = await calendarPermission(ask).catch(() => false);
    setPerm(ok);
    if (ok) setCals(await listDeviceCalendars().catch(() => []));
  };
  const [health, setHealth] = useState<{ notif: boolean; exact: boolean; pending: number } | null>(null);
  const refreshHealth = () => { reminderHealth().then(setHealth).catch(() => {}); };
  useEffect(() => { loadCals(false); refreshHealth(); }, []);

  const exportIcs = async () => {
    try {
      const f = new File(Paths.cache, 'harmonie.ics');
      if (f.exists) f.delete();
      f.create();
      await f.write(toICS(st));
      await Sharing.shareAsync(f.uri, { mimeType: 'text/calendar', dialogTitle: 'Exporter Harmony', UTI: 'public.calendar-event' });
    } catch {
      say('Export impossible sur cet appareil.');
    }
  };

  const toggleCal = (id: string) => {
    const on = st.set.deviceCals.includes(id);
    update((d) => { d.set.deviceCals = on ? d.set.deviceCals.filter((x) => x !== id) : [...d.set.deviceCals, id]; }, undefined, false);
    setTimeout(refreshDevice, 300);
  };

  const next = plannedReminders(st).length;

  return (
    <View style={s.screen}>
      <Header title="Plus" />
      <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 120, gap: 6 }]} keyboardShouldPersistTaps="handled">
        <Section title="Google, Outlook et calendrier du téléphone">
          <Text style={[s.small, { marginBottom: 8 }]}>
            Vos comptes Google, Outlook (Exchange) et iCloud sont déjà reliés au calendrier du téléphone. Cochez ceux à afficher ici ; choisissez-en un pour y recopier vos rendez-vous : ils apparaîtront alors sur tous vos appareils. Les éléments confidentiels ne sont jamais recopiés.
          </Text>
          {perm === false && <Btn primary title="Autoriser l’accès au calendrier" onPress={() => loadCals(true)} />}
          {perm && cals && !cals.length && <Text style={s.small}>Aucun calendrier trouvé. Ajoutez un compte Google ou Outlook dans les réglages du téléphone.</Text>}
          {perm && cals?.map((c) => (
            <View key={c.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line, gap: 6 }}>
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.body}>{c.title}</Text>
                  <Text style={s.small}>{c.account}</Text>
                </View>
                <Switch value={st.set.deviceCals.includes(c.id)} onValueChange={() => toggleCal(c.id)} accessibilityLabel={`Afficher ${c.title}`} />
              </View>
              {c.writable && (
                <Chip label={st.set.exportCal === c.id ? 'Mes rendez-vous y sont recopiés' : 'Y recopier mes rendez-vous'} on={st.set.exportCal === c.id} onPress={() => set('exportCal', st.set.exportCal === c.id ? '' : c.id)} />
              )}
            </View>
          ))}
          {perm && <Btn small title="Actualiser" onPress={() => { loadCals(false); refreshDevice(); }} style={{ marginTop: 8, alignSelf: 'flex-start' }} />}
        </Section>

        <Section title="Contacts et WhatsApp">
          <Text style={[s.small, { marginBottom: 8 }]}>
            Harmony utilise les contacts du téléphone pour ajouter des participants à un rendez-vous, un bénéficiaire à un paiement ou une personne à une tâche, et pour préparer des messages WhatsApp : invitations, rappels, paiement effectué, briefing, vœux d’anniversaire. WhatsApp s’ouvre avec le message prêt ; c’est vous qui appuyez sur « Envoyer » (WhatsApp ne permet pas l’envoi automatique). Pour transformer un message WhatsApp en rendez-vous ou en tâche : appui long sur le message › Copier, puis « Coller » dans la saisie rapide.
          </Text>
          {Platform.OS !== 'web' && (
            <>
              <View style={[s.row, { justifyContent: 'space-between', marginBottom: 8 }]}>
                <Text style={[s.body, { flex: 1 }]}>Anniversaires des contacts dans l’agenda, rappel à 9 h</Text>
                <Switch value={st.set.bdays} onValueChange={async (v) => { if (v && !(await contactsPermission(true))) return say('Autorisez l’accès aux contacts dans les réglages du téléphone.'); set('bdays', v); if (v) refreshBirthdays(); }} />
              </View>
              <Text style={[s.small, { marginBottom: 8 }]}>{st.bdays.length} anniversaire{st.bdays.length > 1 ? 's' : ''} trouvé{st.bdays.length > 1 ? 's' : ''} dans vos contacts.</Text>
              <Btn small title="Autoriser l’accès aux contacts" onPress={async () => { const ok = await contactsPermission(true); say(ok ? 'Contacts autorisés.' : 'Accès refusé : activez-le dans les réglages du téléphone.'); if (ok) refreshBirthdays(); }} style={{ alignSelf: 'flex-start' }} />
            </>
          )}
        </Section>

        <Section title="Paiements et factures">
          <Text style={[s.small, { marginBottom: 8 }]}>Loyer, électricité, eau, internet, frais scolaires, abonnements : échéances, montants, rappels et historique.</Text>
          <Btn small primary title="Ouvrir les paiements" onPress={() => router.push('/paiements')} style={{ alignSelf: 'flex-start' }} />
        </Section>

        <Section title="Rappels, même application fermée">
          <Text style={[s.small, { marginBottom: 8 }]}>Les rappels (rendez-vous, tâches, paiements, « Partez maintenant ») sont confiés au téléphone : ils arrivent application fermée, écran verrouillé, sans connexion, et reviennent après un redémarrage. Harmony les recalcule aussi en arrière-plan toutes les 6 heures environ. {next} rappel{next > 1 ? 's' : ''} prévu{next > 1 ? 's' : ''} sur 30 jours.</Text>
          {health && (
            <View style={{ gap: 4, marginBottom: 10 }}>
              <Text style={s.body}>{health.notif ? '✓' : '✗'} Notifications autorisées</Text>
              {Platform.OS === 'android' && <Text style={s.body}>{health.exact ? '✓' : '✗'} Rappels à l’heure exacte</Text>}
              <Text style={s.body}>{health.pending} rappel{health.pending > 1 ? 's' : ''} programmé{health.pending > 1 ? 's' : ''} dans le téléphone</Text>
            </View>
          )}
          <View style={[s.wrap, { marginBottom: 10 }]}>
            {health && !health.notif && <Btn small primary title="Autoriser les notifications" onPress={async () => { await ensureNotificationPermission(); refreshHealth(); }} />}
            {health && !health.exact && <Btn small primary title="Autoriser l’heure exacte" onPress={async () => { await askExactAlarms(); rescheduleAll(st); refreshHealth(); }} />}
            <Btn small title="Tester un rappel (dans 1 min)" onPress={async () => say((await scheduleTest()) ? 'Rappel d’essai dans 1 minute : fermez Harmony pour vérifier.' : 'Autorisez d’abord les notifications.')} />
            {Platform.OS === 'android' && <Btn small title="Réglages de la batterie" onPress={() => Linking.openSettings().catch(() => {})} />}
          </View>
          {Platform.OS === 'android' && (
            <Text style={[s.small, { marginBottom: 10 }]}>Sur Samsung, Xiaomi, Tecno ou Infinix : dans les réglages d’Harmony › Batterie, choisissez « Non restreinte » (ou retirez Harmony des « applications en veille »). Sinon le téléphone peut retarder les rappels pour économiser la batterie.</Text>
          )}
          <Text style={s.label}>Rappel par défaut</Text>
          <View style={[s.wrap, { marginBottom: 10 }]}>
            {([[-1, 'Aucun'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [60, '1 h']] as [number, string][]).map(([v, l]) => (
              <Chip key={v} label={l} on={st.set.rem === v} onPress={() => set('rem', v)} />
            ))}
          </View>
          <Btn small title="Vérifier l’autorisation des notifications" onPress={async () => say((await ensureNotificationPermission()) ? 'Notifications autorisées.' : 'Notifications refusées : activez-les dans les réglages du téléphone.')} style={{ alignSelf: 'flex-start' }} />
        </Section>

        <Section title="Où je suis">
          <Seg<Zone> value={st.set.zone} onChange={(v) => set('zone', v)} options={[['kin', 'Kinshasa (UTC+1)'], ['lub', 'Lubumbashi (UTC+2)']]} />
          <Text style={[s.label, { marginTop: 12 }]}>Marge embouteillages (6 h 30 – 9 h 30 et 15 h 30 – 19 h)</Text>
          <View style={s.wrap}>
            {[0, 15, 30, 45, 60].map((v) => <Chip key={v} label={v ? `${v} min` : 'Aucune'} on={st.set.rush === v} onPress={() => set('rush', v)} />)}
          </View>
          <View style={[s.row, { justifyContent: 'space-between', marginTop: 12 }]}>
            <Text style={[s.body, { flex: 1 }]}>Jours fériés de la RDC</Text>
            <Switch value={st.set.hol} onValueChange={(v) => set('hol', v)} />
          </View>
        </Section>

        <Section title="Sécurité">
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={[s.body, { flex: 1 }]}>Verrouiller Harmony à l’ouverture (empreinte, visage ou code du téléphone)</Text>
            <Switch value={st.set.lock} onValueChange={async (v) => { if (await authenticate(v ? 'Activer le verrouillage' : 'Désactiver le verrouillage')) set('lock', v); }} />
          </View>
        </Section>

        <Section title="Agendas">
          {st.cals.map((c) => (
            <View key={c.id} style={[s.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
              <Text style={s.body}>{c.name}</Text>
              <Switch value={c.on} onValueChange={(v) => update((d) => { d.cals.find((x) => x.id === c.id)!.on = v; }, undefined, false)} accessibilityLabel={`Afficher l’agenda ${c.name}`} />
            </View>
          ))}
        </Section>

        <Section title="Assistant">
          <Text style={[s.small, { marginBottom: 8 }]}>L’assistant (questions, déplacements, comptes rendus) passe par votre serveur, qui garde la clé de l’API Claude. Sans serveur, tout le reste fonctionne, y compris la saisie rapide.</Text>
          <Field label="Adresse du serveur" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://assistant.exemple.com" />
          <Field label="Clé de l’application" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="Fournie par votre serveur" />
          <Btn small title="Enregistrer" onPress={() => { update((d) => { d.set.aiUrl = url.trim(); d.set.aiKey = key.trim(); }, 'Assistant configuré', false); }} style={{ alignSelf: 'flex-start' }} />
        </Section>

        <Section title="Exporter">
          <Text style={[s.small, { marginBottom: 8 }]}>Fichier iCalendar (.ics) à envoyer par e-mail ou WhatsApp, ou à importer dans un autre agenda.</Text>
          <Btn small title="Exporter au format iCalendar" onPress={exportIcs} style={{ alignSelf: 'flex-start' }} />
        </Section>

        {(st.events.some((e) => e.ex) || st.tasks.some((t) => t.ex) || st.notes.some((n) => n.ex) || st.bills.some((b) => b.ex)) && (
          <Section title="Exemples">
            <Text style={[s.small, { marginBottom: 8 }]}>Harmony s’ouvre avec des exemples pour montrer son fonctionnement.</Text>
            <Btn
              small
              title="Effacer les exemples"
              onPress={() =>
                Alert.alert('Effacer les exemples ?', 'Vos propres éléments sont conservés.', [
                  { text: 'Effacer', style: 'destructive', onPress: () => update((d) => { d.events = d.events.filter((e) => !e.ex); d.tasks = d.tasks.filter((t) => !t.ex); d.notes = d.notes.filter((n) => !n.ex); d.bills = d.bills.filter((b) => !b.ex); }, 'Exemples effacés') },
                  { text: 'Annuler', style: 'cancel' },
                ])
              }
              style={{ alignSelf: 'flex-start' }}
            />
          </Section>
        )}
        <Text style={[s.small, { marginTop: 16 }]}>Jours fériés selon l’ordonnance n° 23/042 du 30 mars 2023. Les reports au lundi sont annoncés chaque année par le ministère.</Text>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ paddingVertical: 16, borderBottomWidth: 1, borderColor: C.line }}>
      <Text style={[s.h2, { marginBottom: 8 }]}>{title}</Text>
      {children}
    </View>
  );
}
