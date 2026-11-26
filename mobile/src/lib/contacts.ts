import * as Contacts from 'expo-contacts/legacy';
import { Platform } from 'react-native';
import type { Birthday, Person } from './types';

/**
 * Contacts du téléphone : choisir une personne (participants, bénéficiaires, tâches)
 * et lire les anniversaires. Rien n'est envoyé ailleurs : tout reste sur le téléphone.
 */
export async function contactsPermission(ask: boolean) {
  if (Platform.OS === 'web') return false;
  try {
    const cur = await Contacts.getPermissionsAsync();
    if (cur.granted || !ask || !cur.canAskAgain) return cur.granted;
    return (await Contacts.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

const toPerson = (c: Contacts.Contact & { id?: string }): Person => {
  const phone = c.phoneNumbers?.find((p) => p.isPrimary)?.number || c.phoneNumbers?.[0]?.number;
  const email = c.emails?.find((e) => e.isPrimary)?.email || c.emails?.[0]?.email;
  return { name: c.name || [c.firstName, c.lastName].filter(Boolean).join(' ') || phone || 'Contact', ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(c.id ? { cid: c.id } : {}) };
};

/** Ouvre la liste des contacts du téléphone et retourne la personne choisie. */
export async function pickContact(): Promise<Person | null> {
  if (Platform.OS === 'web') return null;
  try {
    const c = await Contacts.presentContactPickerAsync();
    return c ? toPerson(c) : null;
  } catch {
    return null;
  }
}

/** Recherche par nom (pour la saisie au clavier quand le sélecteur n'est pas disponible). */
export async function searchContacts(q: string, max = 20): Promise<Person[]> {
  if (!q.trim() || !(await contactsPermission(false))) return [];
  try {
    const r = await Contacts.getContactsAsync({ name: q.trim(), pageSize: max, fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails] });
    return r.data.map(toPerson);
  } catch {
    return [];
  }
}

/** Anniversaires de tous les contacts qui en ont un. */
export async function loadBirthdays(): Promise<Birthday[] | null> {
  if (!(await contactsPermission(false))) return null;
  try {
    const out: Birthday[] = [];
    let offset = 0;
    for (let page = 0; page < 40; page++) {
      const r = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Birthday, Contacts.Fields.PhoneNumbers], pageSize: 500, pageOffset: offset });
      for (const c of r.data) {
        const b = c.birthday;
        if (!b || !b.day || b.month == null || !c.id) continue;
        const p = toPerson(c);
        out.push({ cid: c.id, name: p.name, md: `${String(b.month + 1).padStart(2, '0')}-${String(b.day).padStart(2, '0')}`, ...(b.year ? { year: b.year } : {}), ...(p.phone ? { phone: p.phone } : {}) });
      }
      if (!r.hasNextPage) break;
      offset += r.data.length;
    }
    return out.sort((a, b) => a.md.localeCompare(b.md) || a.name.localeCompare(b.name));
  } catch {
    return null;
  }
}

/** Âge atteint ce jour-là, si l'année de naissance est connue. */
export const ageOn = (b: Birthday, date: string) => (b.year ? +date.slice(0, 4) - b.year : null);
