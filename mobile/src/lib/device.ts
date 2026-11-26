import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';
import { addDays, instantOf, iso, pad } from './dates';
import type { DevEv, State } from './types';

/**
 * Synchronisation avec le calendrier du téléphone.
 * Le téléphone est déjà relié aux comptes Google, Outlook (Exchange) ou iCloud de l'utilisateur :
 * lire et écrire dans ces calendriers suffit pour être synchronisé avec eux, sans serveur ni mot de passe.
 */

export async function calendarPermission(ask: boolean) {
  const cur = await Calendar.getCalendarPermissions();
  if (cur.granted || !ask) return cur.granted;
  return (await Calendar.requestCalendarPermissions()).granted;
}

export interface DeviceCal {
  id: string;
  title: string;
  account: string;
  writable: boolean;
}

export async function listDeviceCalendars(): Promise<DeviceCal[]> {
  const cals = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  return cals
    .map((c) => ({ id: c.id, title: c.title, account: c.source?.name || '', writable: !!c.allowsModifications }))
    .sort((a, b) => (a.account + a.title).localeCompare(b.account + b.title));
}

const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Événements des calendriers choisis, sur la période donnée, découpés jour par jour. */
export async function loadDeviceEvents(st: State, from: Date, to: Date): Promise<DevEv[]> {
  const ids = st.set.deviceCals;
  if (!ids.length || !(await calendarPermission(false))) return [];
  const cals = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const names = new Map(cals.map((c) => [c.id, c.title]));
  const usable = ids.filter((id) => names.has(id));
  if (!usable.length) return [];
  const mine = new Set(Object.values(st.devMap));
  const raw = await Calendar.listEvents(usable, from, to);
  const out: DevEv[] = [];
  for (const e of raw) {
    if (mine.has(e.id)) continue; // nos propres événements recopiés : déjà affichés
    const s = new Date(e.startDate), en = new Date(e.endDate);
    const base = { devId: e.id, title: e.title || '(sans titre)', place: e.location || undefined, calTitle: names.get(e.calendarId) || 'Téléphone', external: true as const };
    if (e.allDay) {
      // Les journées entières sont stockées en UTC minuit → minuit du lendemain.
      const first = new Date(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
      const last = new Date(en.getUTCFullYear(), en.getUTCMonth(), en.getUTCDate());
      let d = first;
      do {
        out.push({ ...base, id: `${e.id}-${iso(d)}`, date: iso(d), all: true });
        d = addDays(d, 1);
      } while (d < last);
    } else {
      let d = new Date(s.getFullYear(), s.getMonth(), s.getDate());
      while (d <= en) {
        const dayS = iso(d), sameStart = dayS === iso(s), sameEnd = dayS === iso(en);
        if (sameEnd && !sameStart && hm(en) === '00:00') break;
        out.push({ ...base, id: `${e.id}-${dayS}`, date: dayS, start: sameStart ? hm(s) : '00:00', end: sameEnd ? hm(en) : '23:59' });
        d = addDays(d, 1);
      }
    }
  }
  return out;
}

/**
 * Recopie nos événements (hors confidentiels) dans le calendrier choisi du téléphone,
 * par exemple un calendrier Google ou Outlook : ils y apparaissent sur tous les appareils du compte.
 * Retourne la nouvelle table de correspondance.
 */
export async function exportToDevice(st: State): Promise<Record<string, string>> {
  const target = st.set.exportCal;
  const map = { ...st.devMap };
  if (!target || !(await calendarPermission(false))) return map;
  const keep = new Set<string>();
  for (const e of st.events) {
    if (e.conf || e.ex) continue;
    keep.add(e.id);
    const z = e.zone || 'kin';
    const startDate = e.all ? new Date(e.date + 'T00:00:00') : instantOf(e.date, e.start!, z);
    const endDate = e.all ? addDays(new Date(e.date + 'T00:00:00'), 1) : instantOf(e.date, e.end || e.start!, z);
    const details = {
      title: e.title,
      location: e.place || '',
      notes: (e.notes || '') + '\n\n— Harmony',
      startDate,
      endDate,
      allDay: !!e.all,
      timeZone: e.all ? undefined : z === 'lub' ? 'Africa/Lubumbashi' : 'Africa/Kinshasa',
      recurrenceRule: e.rep ? { frequency: e.rep === 'w' ? Calendar.Frequency.WEEKLY : Calendar.Frequency.MONTHLY } : null,
    };
    try {
      const existing = map[e.id] ? await Calendar.ExpoCalendarEvent.get(map[e.id]).catch(() => null) : null;
      let series = existing;
      if (existing) await existing.update(details);
      else {
        const cal = await Calendar.ExpoCalendar.get(target);
        series = await cal.createEvent(details);
        map[e.id] = series.id;
      }
      // Occurrences supprimées ou déplacées à part : retirées de la série dans Google ou Outlook.
      if (series && e.rep) {
        for (const d of e.skip || []) {
          try {
            const at = e.all ? new Date(d + 'T00:00:00') : instantOf(d, e.start!, z);
            await series.getOccurrenceSync({ instanceStartDate: at, futureEvents: false }).delete();
          } catch {
            // Occurrence déjà retirée.
          }
        }
      }
    } catch {
      // Un échec isolé n'arrête pas la synchronisation des autres événements.
    }
  }
  for (const [evId, devId] of Object.entries(map)) {
    if (keep.has(evId)) continue;
    try {
      const x = await Calendar.ExpoCalendarEvent.get(devId);
      await x.delete();
    } catch {
      // Déjà supprimé dans le calendrier du téléphone.
    }
    delete map[evId];
  }
  return map;
}

export async function openInDeviceCalendar(devId: string) {
  try {
    const ev = await Calendar.ExpoCalendarEvent.get(devId);
    await ev.openInCalendar();
    return true;
  } catch {
    return false;
  }
}

export const deviceRange = (center: Date) => ({ from: addDays(center, -45), to: addDays(center, 120) });
export const platformCalendarName = Platform.OS === 'ios' ? 'Calendrier' : 'Agenda Google';
