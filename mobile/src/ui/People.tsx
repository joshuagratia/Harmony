import * as Clipboard from 'expo-clipboard';
import React from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { contactsPermission, pickContact } from '../lib/contacts';
import type { Birthday, Person } from '../lib/types';
import { firstName, telLink, waLink } from '../lib/whatsapp';
import { useAgenda } from '../store';
import { Btn, C, s } from './kit';

export function openWhatsApp(text: string, phone?: string, say?: (t: string) => void) {
  Linking.openURL(waLink(text, phone)).catch(() => say?.('WhatsApp n’a pas pu s’ouvrir.'));
}
export function birthdayWish(b: Birthday) {
  return `Joyeux anniversaire ${firstName({ name: b.name })} ! Je te souhaite une belle journée et une excellente année.`;
}

/** Bouton « Depuis mes contacts » : ouvre la liste du téléphone, demande l'accès la première fois. */
export function PickContact({ onPick, title = 'Depuis mes contacts' }: { onPick: (p: Person) => void; title?: string }) {
  const { say } = useAgenda();
  if (Platform.OS === 'web') return null;
  return (
    <Btn
      small
      title={title}
      onPress={async () => {
        if (!(await contactsPermission(true))) return say('Autorisez l’accès aux contacts dans les réglages du téléphone.');
        const p = await pickContact();
        if (p) onPick(p);
      }}
    />
  );
}

/** Une personne avec ses actions : écrire sur WhatsApp, appeler, retirer. */
export function PersonRow({ p, message, onRemove, extra }: { p: Person; message: string; onRemove?: () => void; extra?: React.ReactNode }) {
  const { say } = useAgenda();
  const tel = telLink(p.phone);
  return (
    <View style={{ paddingVertical: 9, borderBottomWidth: 1, borderColor: C.line, gap: 6 }}>
      <Text style={[s.body, { fontWeight: '600' }]}>{p.name}</Text>
      {(p.phone || p.email) && <Text style={s.small}>{[p.phone, p.email].filter(Boolean).join(' · ')}</Text>}
      <View style={s.wrap}>
        {p.phone && <Btn small title="WhatsApp" accessibilityLabel={`Écrire à ${p.name} sur WhatsApp`} onPress={() => openWhatsApp(message, p.phone, say)} />}
        {tel && <Btn small title="Appeler" accessibilityLabel={`Appeler ${p.name}`} onPress={() => Linking.openURL(tel).catch(() => {})} />}
        {extra}
        {onRemove && <Btn small title="Retirer" accessibilityLabel={`Retirer ${p.name}`} onPress={onRemove} />}
      </View>
    </View>
  );
}

/** Bouton « Coller » : reprend un message copié dans WhatsApp (ou ailleurs) pour la saisie rapide. */
export function PasteButton({ onText }: { onText: (t: string) => void }) {
  const { say } = useAgenda();
  return (
    <Btn
      small
      title="Coller"
      accessibilityLabel="Coller un message copié depuis WhatsApp"
      onPress={async () => {
        try {
          const t = (await Clipboard.getStringAsync()).trim();
          if (!t) return say('Rien à coller : copiez d’abord un message dans WhatsApp (appui long › Copier).');
          onText(t.replace(/\s+/g, ' ').slice(0, 300));
        } catch {
          say('Impossible de lire le presse-papiers.');
        }
      }}
    />
  );
}
