import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { birthdaysOn } from './agenda';
import { billReminderDays, fmtMoney } from './bills';
import { addDays, departure, hfr, instantOf, iso, m2t, occursOn, t2m, zoneShift } from './dates';
import type { State } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('rappels', {
      name: 'Rappels d’Harmony',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#000000',
    });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  const r = await Notifications.requestPermissionsAsync();
  return r.granted;
}

interface Planned {
  at: Date;
  title: string;
  body: string;
  data: { id: string; d: string };
}

/** Calcule les rappels et alertes de départ des 30 prochains jours. */
export function plannedReminders(st: State, now = new Date()): Planned[] {
  const out: Planned[] = [];
  const nowT = now.getTime();
  for (let k = -1; k <= 30; k++) {
    const d = iso(addDays(now, k));
    for (const e of st.events) {
      if (e.all || !e.start || !occursOn(e, d)) continue;
      const cal = st.cals.find((c) => c.id === e.cal);
      if (cal && !cal.on) continue;
      const at = instantOf(d, e.start, e.zone || 'kin');
      const title = e.conf ? 'Rendez-vous confidentiel' : e.title;
      const shown = m2t(t2m(e.start) + zoneShift(e, st.set.zone));
      const rem = e.rem ?? st.set.rem;
      if (rem >= 0) {
        const t = new Date(at.getTime() - rem * 60000);
        if (t.getTime() > nowT)
          out.push({ at: t, title, body: `${rem >= 1440 ? 'Demain' : rem === 0 ? 'Maintenant' : `Dans ${rem >= 60 ? rem / 60 + ' h' : rem + ' min'}`} · ${hfr(shown)}${e.place && !e.conf ? ' · ' + e.place : ''}`, data: { id: e.id, d } });
      }
      const dep = departure(e, st.set.zone, st.set.rush);
      if (dep) {
        const t = new Date(at.getTime() - (t2m(shown) - t2m(dep)) * 60000);
        if (t.getTime() > nowT) out.push({ at: t, title: 'Partez maintenant', body: `${title} à ${hfr(shown)}${e.place && !e.conf ? ', ' + e.place : ''}`, data: { id: e.id, d } });
      }
    }
  }
  // Tâches prévues à une heure précise (fil de la journée).
  for (const t of st.tasks) {
    if (t.done || !t.due || !t.time) continue;
    const at = instantOf(t.due, t.time, st.set.zone);
    const rem = Math.max(0, st.set.rem);
    const when = new Date(at.getTime() - rem * 60000);
    if (when.getTime() > nowT && when.getTime() - nowT < 31 * 864e5)
      out.push({ at: when, title: t.text, body: `Tâche · ${hfr(t.time)}${t.dur ? ' · ' + t.dur + ' min' : ''}`, data: { id: 'task:' + t.id, d: t.due } });
  }
  // Factures, loyers et frais : rappel X jours avant à 9 h, puis le jour même à 9 h.
  for (const b of st.bills || []) {
    for (const r of billReminderDays(b)) {
      const at = instantOf(r.day, '09:00', st.set.zone);
      if (at.getTime() <= nowT || at.getTime() - nowT > 31 * 864e5) continue;
      out.push({ at, title: `À payer ${r.label} : ${b.name}`, body: [fmtMoney(b.amount, b.cur), b.method, b.payee].filter(Boolean).join(' · ') || 'Paiement à régler', data: { id: 'bill:' + b.id, d: b.due } });
    }
  }
  // Anniversaires des contacts : le jour même à 9 h.
  if (st.set.bdays !== false) {
    for (let k = 0; k <= 30; k++) {
      const d = iso(addDays(now, k));
      for (const b of birthdaysOn(st.bdays || [], d)) {
        const at = instantOf(d, '09:00', st.set.zone);
        if (at.getTime() <= nowT) continue;
        const age = b.year ? +d.slice(0, 4) - b.year : null;
        out.push({ at, title: `Anniversaire de ${b.name}${age && age > 0 && age < 130 ? ` (${age} ans)` : ''}`, body: b.phone ? 'Touchez pour lui écrire sur WhatsApp.' : 'Pensez à lui souhaiter.', data: { id: 'bday:' + b.cid, d } });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** État des autorisations dont dépendent les rappels application fermée. */
export async function reminderHealth() {
  const n = await Notifications.getPermissionsAsync().catch(() => null);
  let exact = true;
  if (Platform.OS === 'android') exact = (await Notifications.getExactAlarmPermissionsAsync().catch(() => null))?.granted ?? false;
  const pending = (await Notifications.getAllScheduledNotificationsAsync().catch(() => [])).length;
  return { notif: !!n?.granted, exact, pending };
}
export async function askExactAlarms() {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}
/** Rappel d'essai dans une minute : fermez l'application pour vérifier qu'il arrive. */
export async function scheduleTest() {
  if (!(await ensureNotificationPermission())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Harmony : rappel d’essai', body: 'Les rappels fonctionnent, même application fermée.', sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 60000), channelId: 'rappels' },
  });
  return true;
}

let running: Promise<void> | null = null;
/**
 * Reprogramme toutes les notifications locales. Elles sont déclenchées par le téléphone lui-même :
 * elles arrivent agenda fermé, téléphone verrouillé et sans connexion.
 * iOS limite à 64 notifications en attente : on garde les 60 plus proches, recalculées à chaque ouverture.
 */
export function rescheduleAll(st: State) {
  const job = async () => {
    if (Platform.OS === 'web') return;
    try {
      const ok = (await Notifications.getPermissionsAsync()).granted;
      if (!ok) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const p of plannedReminders(st).slice(0, 60)) {
        await Notifications.scheduleNotificationAsync({
          content: { title: p.title, body: p.body, data: p.data, sound: true },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: 'rappels' },
        });
      }
    } catch {
      // Les rappels sont recalculés à la prochaine modification ou ouverture.
    }
  };
  running = (running || Promise.resolve()).then(job);
  return running;
}
