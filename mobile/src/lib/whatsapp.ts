import type { Person } from './types';

/**
 * Numéro au format international sans « + » ni espaces, comme l'attend WhatsApp.
 * Les numéros congolais écrits localement (0812 345 678) reçoivent l'indicatif 243.
 */
export function waNumber(raw?: string, defaultCountry = '243') {
  if (!raw) return null;
  let d = raw.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0') && d.length >= 9 && d.length <= 11) d = defaultCountry + d.slice(1);
  else if (d.length === 9) d = defaultCountry + d; // 812345678
  d = d.replace(/\D/g, '');
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/**
 * Lien qui ouvre WhatsApp (application ou WhatsApp Web) avec le message prêt à envoyer.
 * Sans numéro, WhatsApp demande à qui l'envoyer. Rien ne part sans un appui de l'utilisateur.
 */
export function waLink(text: string, phone?: string) {
  const n = waNumber(phone);
  return `https://wa.me/${n || ''}?text=${encodeURIComponent(text)}`;
}

export const telLink = (phone?: string) => {
  const n = phone?.replace(/[^\d+]/g, '');
  return n ? `tel:${n}` : null;
};
export const smsLink = (phone: string | undefined, text: string) => {
  const n = phone?.replace(/[^\d+]/g, '');
  return n ? `sms:${n}?body=${encodeURIComponent(text)}` : null;
};

export const firstName = (p: Person) => p.name.split(/\s+/)[0] || p.name;

/** Message d'invitation ou de rappel de rendez-vous. */
export function eventMessage(p: Person | null, o: { title: string; when: string; place?: string; visio?: string }, kind: 'invite' | 'rappel') {
  const hello = p ? `Bonjour ${firstName(p)},` : 'Bonjour,';
  const body = kind === 'invite' ? `je vous invite à « ${o.title} », ${o.when}.` : `petit rappel : « ${o.title} », ${o.when}.`;
  return [hello, body, o.place ? `Lieu : ${o.place}.` : '', o.visio ? `Visioconférence : ${o.visio}` : '', kind === 'invite' ? 'Merci de me confirmer votre présence.' : ''].filter(Boolean).join('\n');
}
