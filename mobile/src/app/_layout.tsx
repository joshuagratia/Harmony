import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { Platform, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { registerReminderTask } from '../lib/background';
import { ensureNotificationPermission } from '../lib/notifications';
import { AgendaProvider, useAgenda } from '../store';
import { Btn, C, ToastBar, s } from '../ui/kit';
import { birthdayWish, openWhatsApp } from '../ui/People';

function Gate({ children }: { children: React.ReactNode }) {
  const { st, ready, unlocked, authenticate } = useAgenda();
  const asked = useRef(false);
  const stRef = useRef(st);
  stRef.current = st;
  const locked = ready && st.set.lock && !unlocked;
  useEffect(() => {
    if (locked && !asked.current) {
      asked.current = true;
      authenticate('Ouvrir Harmony');
    }
    if (!locked) asked.current = false;
  }, [locked, authenticate]);
  useEffect(() => {
    if (ready) {
      ensureNotificationPermission().catch(() => {});
      registerReminderTask();
    }
  }, [ready]);
  useEffect(() => {
    const open = (r: Notifications.NotificationResponse | null) => {
      const d = r?.notification.request.content.data as { id?: string; d?: string } | undefined;
      if (d?.id?.startsWith('bday:')) {
        const b = stRef.current.bdays.find((x) => x.cid === d.id!.slice(5));
        if (b) openWhatsApp(birthdayWish(b), b.phone);
      } else if (d?.id?.startsWith('bill:')) router.push({ pathname: '/facture', params: { id: d.id.slice(5) } });
      else if (d?.id?.startsWith('task:')) router.push({ pathname: '/tache', params: { id: d.id.slice(5) } });
      else if (d?.id) router.push({ pathname: '/evenement', params: { id: d.id, occ: d.d || '' } });
    };
    if (Platform.OS === 'web') return;
    try {
      const last = Notifications.getLastNotificationResponse();
      if (last) open(last);
    } catch {
      // Pas de notification à l'origine de l'ouverture.
    }
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
  if (!ready) return <View style={[s.screen]} />;
  if (locked)
    return (
      <View style={[s.screen, { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }]}>
        <Text style={s.h1}>Harmony est verrouillée</Text>
        <Text style={[s.body, { color: C.mute, textAlign: 'center' }]}>Utilisez votre empreinte, votre visage ou le code du téléphone.</Text>
        <Btn primary title="Déverrouiller" onPress={() => authenticate('Ouvrir Harmony')} />
      </View>
    );
  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AgendaProvider>
        <StatusBar style="dark" />
        <Gate>
          <Stack screenOptions={{ headerTintColor: C.ink, headerTitleStyle: { fontWeight: '700' }, contentStyle: { backgroundColor: C.bg } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="evenement" options={{ presentation: 'modal', title: 'Événement' }} />
            <Stack.Screen name="note" options={{ presentation: 'modal', title: 'Page' }} />
            <Stack.Screen name="tache" options={{ presentation: 'modal', title: 'Tâche' }} />
            <Stack.Screen name="paiements" options={{ title: 'Paiements' }} />
            <Stack.Screen name="facture" options={{ presentation: 'modal', title: 'Paiement' }} />
            <Stack.Screen name="assistant" options={{ presentation: 'modal', title: 'Assistant' }} />
            <Stack.Screen name="briefing" options={{ presentation: 'modal', title: 'Briefing du jour' }} />
            <Stack.Screen name="planifier" options={{ presentation: 'modal', title: 'Planifier mes tâches' }} />
            <Stack.Screen name="creneau" options={{ presentation: 'modal', title: 'Trouver un créneau' }} />
          </Stack>
          <ToastBar />
        </Gate>
      </AgendaProvider>
    </SafeAreaProvider>
  );
}
