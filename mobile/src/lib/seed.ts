import { addDays, iso, startOfWeek, uid } from './dates';
import type { State } from './types';

export const DEFAULT_SETTINGS: State['set'] = {
  zone: 'kin',
  rush: 30,
  hol: true,
  rem: 15,
  voice: false,
  lock: false,
  deviceCals: [],
  exportCal: '',
  aiUrl: '',
  aiKey: '',
  bdays: true,
};

/** Données d'exemple pour que l'application s'ouvre « en usage ». Supprimables d'un geste dans Plus. */
/** Le jour `day` du mois en cours, ou du mois suivant s'il est passé. */
function monthDay(now: Date, day: number, future: boolean) {
  const d = new Date(now.getFullYear(), now.getMonth(), day);
  if (future && iso(d) < iso(now)) return iso(new Date(now.getFullYear(), now.getMonth() + 1, day));
  return iso(d);
}

export function seedState(now = new Date()): State {
  const o = (n: number) => iso(addDays(now, n));
  const mon = iso(startOfWeek(now));
  const rp = uid(), proj = uid(), signaux = uid();
  return {
    v: 1,
    events: [
      { id: uid(), title: 'Réunion de cabinet', date: mon, start: '08:30', end: '09:30', cat: 'reunion', cal: 'equipe', place: 'Salle du conseil', travel: 25, rep: 'w', guests: ['secretariat@exemple.cd'], ex: true },
      { id: rp, title: 'Revue de presse et veille', date: o(0), start: '07:30', end: '08:15', cat: 'travail', cal: 'perso', ex: true },
      { id: uid(), title: 'Rédaction de la note d’analyse', date: o(0), start: '10:00', end: '12:00', cat: 'focus', cal: 'perso', ex: true },
      { id: uid(), title: 'Visioconférence avec la délégation', date: o(0), start: '14:00', end: '15:00', cat: 'reunion', cal: 'equipe', visio: 'https://meet.google.com/abc-defg-hij', guests: ['delegation@exemple.org'], ex: true },
      { id: uid(), title: 'Remise de la note d’analyse', date: o(0), start: '16:00', end: '16:30', cat: 'ech', cal: 'equipe', notes: 'Version relue, 4 pages maximum', ex: true },
      { id: uid(), title: 'Entretien avec l’équipe prospective', date: o(1), start: '11:00', end: '12:00', cat: 'reunion', cal: 'equipe', place: 'Bureau 12', travel: 15, ex: true },
      { id: uid(), title: 'Point avec le secrétariat', date: o(1), start: '15:00', end: '15:30', cat: 'reunion', cal: 'equipe', stat: 'prop', ex: true },
      { id: uid(), title: 'Déjeuner en famille', date: o(2), start: '13:00', end: '14:30', cat: 'perso', cal: 'famille', place: 'Limete', travel: 40, ex: true },
      { id: uid(), title: 'Mission à Lubumbashi', date: o(3), all: true, cat: 'depl', cal: 'equipe', ex: true },
      { id: uid(), title: 'Audience au gouvernorat', date: o(3), start: '10:00', end: '11:00', zone: 'lub', cat: 'reunion', cal: 'equipe', place: 'Lubumbashi', ex: true },
      { id: uid(), title: 'Atelier scénarios de crise', date: o(6), start: '09:00', end: '13:00', cat: 'travail', cal: 'equipe', place: 'Salle B', travel: 30, ex: true },
    ],
    tasks: [
      { id: uid(), text: 'Relire la note d’analyse', list: 'cabinet', prio: 1, due: o(0), time: '12:15', dur: 30, sub: [{ id: uid(), text: 'Vérifier les chiffres', done: true }, { id: uid(), text: 'Contrôler les sources' }, { id: uid(), text: 'Relecture finale' }], ex: true },
      { id: uid(), text: 'Envoyer la synthèse de presse au cabinet', list: 'cabinet', prio: 2, due: o(0), ev: rp, doing: true, ex: true },
      { id: uid(), text: 'Faire du sport', list: 'perso', due: o(0), time: '18:00', dur: 45, rep: 'd', ex: true },
      { id: uid(), text: 'Préparer le bulletin des risques', list: 'cabinet', prio: 2, due: o(-1), ex: true },
      { id: uid(), text: 'Réserver le vol pour Lubumbashi', list: 'perso', prio: 3, due: o(1), ex: true },
      { id: uid(), text: 'Mettre à jour la cartographie des signaux faibles', list: 'cabinet', due: o(4), rep: 'w', ex: true },
      { id: uid(), text: 'Lire le rapport de la Banque centrale', ex: true },
      { id: uid(), text: 'Valider le programme de l’atelier', list: 'cabinet', done: true, doneAt: now.getTime() - 3600e3, ex: true },
    ],
    notes: [
      { id: signaux, title: 'Signaux faibles de la semaine', folder: 'cabinet', body: '## À surveiller\n- Hausse des prix du carburant signalée dans **trois communes**\n- Rumeurs de grève des enseignants relayées sur WhatsApp\n- Retards répétés des vols vers l’Est\n\n> À croiser avec la revue de presse avant la note d’analyse.\n\n## Suites\n- [x] Prévenir l’équipe prospective\n- [ ] Vérifier les prix auprès de deux sources\n- [ ] Intégrer au [[Bulletin des risques — novembre]]', pin: true, ev: rp, created: now.getTime() - 2 * 864e5, upd: now.getTime(), ex: true },
      { id: proj, title: 'Bulletin des risques — novembre', folder: 'cabinet', body: '## Objectif\nUn bulletin de 4 pages, remis le 30.\n\n## Étapes\n- [x] Collecter les signaux\n- [ ] Évaluer chaque risque\n- [ ] Rédiger les scénarios\n- [ ] Relecture\n\n## Pages liées\n- [[Signaux faibles de la semaine]]', created: now.getTime() - 5 * 864e5, upd: now.getTime() - 864e5, ex: true },
      { id: uid(), title: 'Grille d’évaluation des risques', folder: 'cabinet', parent: proj, body: '1. Probabilité : faible, moyenne, forte\n2. Gravité : limitée, sérieuse, majeure\n3. Horizon : 3 mois, 1 an, 5 ans', created: now.getTime() - 4 * 864e5, upd: now.getTime() - 3 * 864e5, ex: true },
      { id: uid(), title: 'Courses du week-end', folder: 'perso', body: '- [ ] Pain\n- [x] Lait\n- [ ] Fruits\n- [ ] Crédit téléphone', created: now.getTime() - 864e5, upd: now.getTime() - 7200e3, ex: true },
    ],
    cals: [
      { id: 'perso', name: 'Personnel', on: true },
      { id: 'equipe', name: 'Équipe', on: true },
      { id: 'famille', name: 'Famille', on: true },
    ],
    lists: [
      { id: 'inbox', name: 'Boîte de réception' },
      { id: 'cabinet', name: 'Cabinet' },
      { id: 'perso', name: 'Personnel' },
    ],
    folders: [
      { id: 'notes', name: 'Notes' },
      { id: 'cabinet', name: 'Cabinet' },
      { id: 'perso', name: 'Personnel' },
    ],
    evDone: {},
    bdays: [],
    bills: [
      { id: uid(), name: 'Loyer', cat: 'loyer', amount: 350, cur: 'USD', due: monthDay(now, 1, true), rep: 'm', remind: 3, method: 'Banque', payee: 'Propriétaire', history: [], ex: true },
      { id: uid(), name: 'Électricité', cat: 'elec', amount: 45000, cur: 'CDF', due: o(2), rep: 'm', remind: 1, method: 'M-Pesa', ref: 'Compteur 0000-000', history: [], ex: true },
      { id: uid(), name: 'Eau', cat: 'eau', amount: 18000, cur: 'CDF', due: o(-1), rep: 'm', remind: 1, method: 'Airtel Money', history: [], ex: true },
      { id: uid(), name: 'Internet', cat: 'net', amount: 39, cur: 'USD', due: o(9), rep: 'm', remind: 3, method: 'M-Pesa', history: [{ date: iso(addDays(now, -21)), amount: 39, period: iso(addDays(now, -21)), method: 'M-Pesa' }], ex: true },
      { id: uid(), name: 'Frais scolaires du 2e trimestre', cat: 'ecole', amount: 450, cur: 'USD', due: o(20), rep: 'q', remind: 7, method: 'Banque', payee: 'École', history: [], ex: true },
    ],
    set: { ...DEFAULT_SETTINGS },
    devMap: {},
  };
}
