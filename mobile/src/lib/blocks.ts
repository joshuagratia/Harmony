/**
 * Pages à blocs, à la manière de Notion et d'Apple Notes, écrites en texte simple :
 *   # Titre   ## Sous-titre   - [ ] case à cocher   - puce   1. liste numérotée
 *   > citation   ---   [[Autre page]]   **gras**
 */
export type BlockKind = 'h1' | 'h2' | 'h3' | 'check' | 'bullet' | 'num' | 'quote' | 'hr' | 'p' | 'empty';
export interface Block {
  kind: BlockKind;
  text: string;
  done?: boolean;
  n?: number;
  line: number;
  indent: number;
}

export function parseBlocks(body: string): Block[] {
  return body.split('\n').map((raw, line) => {
    const indent = Math.min(3, Math.floor((raw.match(/^\s*/)?.[0].length || 0) / 2));
    const l = raw.trim();
    let m: RegExpExecArray | null;
    if (!l) return { kind: 'empty', text: '', line, indent: 0 };
    if (/^(-{3,}|_{3,}|\*{3,})$/.test(l)) return { kind: 'hr', text: '', line, indent: 0 };
    if ((m = /^(#{1,3})\s+(.*)$/.exec(l))) return { kind: (['h1', 'h2', 'h3'] as const)[m[1].length - 1], text: m[2], line, indent: 0 };
    if ((m = /^[-*•]\s*\[( |x|X)\]\s*(.*)$/.exec(l))) return { kind: 'check', text: m[2], done: m[1] !== ' ', line, indent };
    if ((m = /^\[( |x|X)\]\s*(.*)$/.exec(l))) return { kind: 'check', text: m[2], done: m[1] !== ' ', line, indent };
    if ((m = /^[-*•]\s+(.*)$/.exec(l))) return { kind: 'bullet', text: m[1], line, indent };
    if ((m = /^(\d+)[.)]\s+(.*)$/.exec(l))) return { kind: 'num', text: m[2], n: +m[1], line, indent };
    if ((m = /^>\s?(.*)$/.exec(l))) return { kind: 'quote', text: m[1], line, indent: 0 };
    return { kind: 'p', text: l, line, indent: 0 };
  });
}

/** Coche ou décoche la case de la ligne donnée. */
export function toggleLine(body: string, line: number) {
  const L = body.split('\n');
  const l = L[line];
  if (l === undefined) return body;
  L[line] = l.replace(/\[( |x|X)\]/, (_, c) => (c === ' ' ? '[x]' : '[ ]'));
  return L.join('\n');
}

export interface Span {
  t: string;
  bold?: boolean;
  link?: string; // titre de la page liée
}
/** Découpe un texte en morceaux : **gras** et [[liens vers une page]]. */
export function spans(text: string): Span[] {
  const out: Span[] = [];
  const re = /\*\*(.+?)\*\*|\[\[(.+?)\]\]/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: m[1], bold: true });
    else out.push({ t: m[2], link: m[2].trim() });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: text.slice(last) });
  return out;
}

export const linksIn = (body: string) => [...body.matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1].trim());
export const checkStats = (body: string) => {
  const c = parseBlocks(body).filter((b) => b.kind === 'check');
  return { total: c.length, done: c.filter((b) => b.done).length };
};

export interface Template {
  id: string;
  name: string;
  title: (d: string) => string;
  body: (d: string) => string;
}
export const TEMPLATES: Template[] = [
  { id: 'vide', name: 'Page vide', title: () => '', body: () => '' },
  {
    id: 'cr',
    name: 'Compte rendu de réunion',
    title: (d) => `Compte rendu du ${d}`,
    body: () => '## Participants\n- \n\n## Ordre du jour\n1. \n\n## Points clés\n- \n\n## Décisions\n- \n\n## Actions\n- [ ] \n',
  },
  {
    id: 'alerte',
    name: 'Note d’alerte',
    title: (d) => `Note d’alerte du ${d}`,
    body: () => '## Fait générateur\n\n## Signaux observés\n- \n\n## Évaluation du risque\n> Probabilité : \n> Gravité : \n\n## Scénarios\n1. \n\n## Recommandations\n- [ ] \n',
  },
  {
    id: 'journal',
    name: 'Journal du jour',
    title: (d) => `Journal du ${d}`,
    body: () => '## Trois priorités\n- [ ] \n- [ ] \n- [ ] \n\n## Notes\n\n## Ce que j’ai appris\n',
  },
  {
    id: 'projet',
    name: 'Projet',
    title: () => 'Nouveau projet',
    body: () => '## Objectif\n\n## Échéance\n\n## Étapes\n- [ ] \n- [ ] \n\n## Ressources\n- \n\n## Pages liées\n',
  },
  { id: 'liste', name: 'Liste à cocher', title: () => 'Liste', body: () => '- [ ] \n' },
];
