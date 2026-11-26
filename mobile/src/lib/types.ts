/** Une personne venue des contacts du téléphone. */
export interface Person {
  name: string;
  phone?: string;
  email?: string;
  cid?: string; // identifiant dans les contacts du téléphone
}

/** Anniversaire lu dans les contacts. */
export interface Birthday {
  cid: string;
  name: string;
  md: string; // MM-JJ
  year?: number;
  phone?: string;
}

export type Cat = 'travail' | 'reunion' | 'perso' | 'depl' | 'ech' | 'focus';
export type Zone = 'kin' | 'lub';
export type Rep = '' | 'w' | 'm';

/** Un événement de l'agenda. Les heures sont exprimées dans le fuseau `zone`. */
export interface Ev {
  id: string;
  title: string;
  date: string; // AAAA-MM-JJ (première occurrence si répété)
  start?: string; // HH:MM
  end?: string; // HH:MM
  all?: boolean;
  cat: Cat;
  cal: string;
  place?: string;
  notes?: string;
  minutes?: string; // notes de réunion et compte rendu
  rep?: Rep;
  skip?: string[]; // occurrences supprimées ou modifiées à part
  zone?: Zone;
  travel?: number; // minutes de trajet
  stat?: 'prop';
  conf?: boolean;
  rem?: number; // minutes avant ; -1 = aucun ; absent = réglage par défaut
  guests?: string[]; // e-mails des invités
  people?: Person[]; // participants choisis dans les contacts
  visio?: string; // lien Meet, Zoom ou Teams
  ex?: boolean; // exemple
}

/** Événement venant du calendrier du téléphone (Google, Outlook, iCloud…). */
export interface DevEv {
  id: string;
  devId: string;
  title: string;
  date: string;
  start?: string;
  end?: string;
  all?: boolean;
  place?: string;
  calTitle: string;
  external: true;
}

export type TaskRep = '' | 'd' | 'wd' | 'w' | 'm';
export interface SubTask {
  id: string;
  text: string;
  done?: boolean;
}
export interface Task {
  id: string;
  text: string;
  done?: boolean;
  doing?: boolean; // « en cours » (tableau)
  list?: string; // liste ; absent = boîte de réception
  prio?: 1 | 2 | 3 | 4; // 1 = urgente ; absent = 4
  due?: string; // échéance AAAA-MM-JJ
  time?: string; // heure prévue HH:MM (fil de la journée)
  dur?: number; // durée prévue en minutes
  rep?: TaskRep;
  sub?: SubTask[];
  notes?: string;
  ev?: string;
  note?: string;
  contact?: Person; // personne liée (appeler, écrire sur WhatsApp)
  planned?: boolean;
  doneAt?: number;
  ex?: boolean;
}

export interface TaskList {
  id: string;
  name: string;
}

export interface Note {
  id: string;
  title: string;
  body: string; // blocs : « # titre », « - [ ] case », « - puce », « > citation », « --- », « [[Page]] »
  pin?: boolean;
  ev?: string;
  conf?: boolean;
  folder?: string;
  parent?: string; // page parente (sous-page)
  created?: number;
  upd: number;
  ex?: boolean;
}

export type PayRep = '' | 'w' | 'm' | 'q' | 'y';
export type Currency = 'USD' | 'CDF' | 'EUR' | 'XAF';
export type BillCat = 'loyer' | 'elec' | 'eau' | 'net' | 'ecole' | 'sante' | 'credit' | 'abo' | 'transport' | 'autre';
export interface Payment {
  date: string; // jour du paiement
  amount?: number;
  period: string; // échéance réglée
  method?: string;
}
/** Facture, loyer ou frais à payer, avec ses rappels. */
export interface Bill {
  id: string;
  name: string;
  cat: BillCat;
  amount?: number;
  cur: Currency;
  due: string; // prochaine échéance AAAA-MM-JJ
  day?: number; // jour du mois voulu (31 reste 31 après un mois court)
  rep: PayRep;
  remind: number; // jours avant l'échéance (0 = le jour même)
  method?: string; // M-Pesa, Airtel Money, banque…
  payee?: string;
  ref?: string; // référence client, numéro de compteur…
  contact?: Person; // bénéficiaire dans les contacts (message WhatsApp)
  notes?: string;
  history: Payment[];
  closed?: boolean; // paiement unique réglé
  ex?: boolean;
}

export interface Folder {
  id: string;
  name: string;
}

export interface CalDef {
  id: string;
  name: string;
  on: boolean;
}

export interface Settings {
  zone: Zone;
  rush: number;
  hol: boolean;
  rem: number;
  voice: boolean;
  lock: boolean;
  deviceCals: string[]; // calendriers du téléphone affichés
  exportCal: string; // calendrier du téléphone où copier nos événements ('' = aucun)
  aiUrl: string;
  aiKey: string;
  bdays: boolean; // afficher et rappeler les anniversaires des contacts
}

export interface State {
  v: 1;
  events: Ev[];
  tasks: Task[];
  notes: Note[];
  cals: CalDef[];
  lists: TaskList[];
  folders: Folder[];
  evDone: Record<string, boolean>; // occurrences cochées dans le fil de la journée (id + date)
  bills: Bill[];
  bdays: Birthday[]; // anniversaires des contacts, relus à chaque ouverture
  set: Settings;
  devMap: Record<string, string>; // id de notre événement -> id dans le calendrier du téléphone
}

export type AnyEv = (Ev & { external?: false }) | DevEv;
