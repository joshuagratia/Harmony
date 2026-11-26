// Serveur de l'assistant d'Harmony.
// Il garde la clé de l'API Claude hors de l'application et n'enregistre aucune donnée.
// Démarrage : ANTHROPIC_API_KEY=... APP_KEY=... node server.mjs
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const API_KEY = process.env.ANTHROPIC_API_KEY || '';
const APP_KEY = process.env.APP_KEY || '';
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
const MODEL_ASSISTANT = process.env.ANTHROPIC_MODEL_ASSISTANT || 'claude-sonnet-5-5';
const LIMIT = Number(process.env.REQUESTS_PER_MINUTE || 20);

if (!API_KEY || !APP_KEY) {
  console.error('Renseignez ANTHROPIC_API_KEY et APP_KEY.');
  process.exit(1);
}

const hits = new Map();
function allowed(ip) {
  const now = Date.now();
  const h = (hits.get(ip) || []).filter((t) => now - t < 60000);
  h.push(now);
  hits.set(ip, h);
  return h.length <= LIMIT;
}

const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');

function prompt(b) {
  if (b.task === 'parse')
    return {
      model: MODEL,
      text: `Tu transformes une demande d'agenda (français, lingala ou swahili) en événement. Aujourd'hui : ${str(b.weekday, 20)} ${str(b.today, 10)}, heure de ${b.zone === 'lub' ? 'Lubumbashi' : 'Kinshasa'}.
Réponds uniquement par un objet JSON {"title":texte court en français,"date":"AAAA-MM-JJ","start":"HH:MM" ou null,"end":"HH:MM" ou null,"allDay":booléen,"place":texte ou null,"category":"travail"|"reunion"|"perso"|"depl"|"ech"|"focus"}. Sans heure de fin, fin = début + 1 h.
Demande : ${JSON.stringify(str(b.text, 500))}`,
    };
  if (b.task === 'resume')
    return {
      model: MODEL,
      text: `Voici ${b.meeting ? 'des notes de réunion dictées' : 'une note personnelle'}, peut-être en français mêlé de lingala ou de swahili. ${b.meeting ? 'Rédige en français un compte rendu sobre de 5 lignes au plus, puis la' : 'Donne la'} liste des actions concrètes à mener (verbe à l'infinitif, responsable s'il est cité), sans en inventer.
Réponds uniquement par {"resume":${b.meeting ? 'texte' : 'null'},"taches":[texte]}.
Texte : ${JSON.stringify(str(b.text, 12000))}`,
    };
  if (b.task === 'assistant')
    return {
      model: MODEL_ASSISTANT,
      text: `Tu es l'assistant d'un agenda professionnel en RDC. Réponds en français, brièvement et précisément.
Aujourd'hui : ${str(b.weekday, 20)} ${str(b.today, 10)}, il est ${str(b.now, 5)}, heure de ${b.zone === 'lub' ? 'Lubumbashi' : 'Kinshasa'}. Heures de travail habituelles : 8 h – 18 h, du lundi au vendredi.
Agenda (date | heure | titre | id | …) :
${str(b.context, 40000)}
Tâches ouvertes : ${Array.isArray(b.tasks) ? b.tasks.slice(0, 50).map((t) => str(t, 200)).join(' ; ') : 'aucune'}
Demande : ${JSON.stringify(str(b.question, 1000))}
Réponds uniquement par un objet JSON {"reponse":texte,"actions":[...]}. Actions possibles, seulement si la demande l'exige :
{"type":"creer","title":texte,"date":"AAAA-MM-JJ","start":"HH:MM","end":"HH:MM","allDay":booléen,"place":texte,"category":"travail|reunion|perso|depl|ech|focus"}
{"type":"deplacer","id":id existant,"occ":"date actuelle AAAA-MM-JJ","date":"AAAA-MM-JJ","start":"HH:MM","end":"HH:MM"}
{"type":"supprimer","id":id existant,"occ":"date AAAA-MM-JJ"}
{"type":"tache","text":texte}
Les événements marqués « lecture seule » ou « confidentiel » ne se modifient pas. Pour un nouveau créneau, choisis un moment libre sans chevauchement. N'invente aucun id.`,
    };
  return null;
}

async function ask(p) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: p.model, max_tokens: 1500, messages: [{ role: 'user', content: p.text }] }),
  });
  if (!r.ok) throw Object.assign(new Error('api'), { status: r.status === 429 ? 429 : 502 });
  const j = await r.json();
  const text = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw Object.assign(new Error('format'), { status: 502 });
  return JSON.parse(m[0]);
}

createServer(async (req, res) => {
  const send = (code, obj) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  if (req.method === 'GET' && req.url === '/sante') return send(200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/v1/agenda') return send(404, { erreur: 'introuvable' });
  if (req.headers['x-app-key'] !== APP_KEY) return send(401, { erreur: 'clé de l’application invalide' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (!allowed(ip)) return send(429, { erreur: 'trop de demandes' });
  let raw = '';
  for await (const c of req) {
    raw += c;
    if (raw.length > 200000) return send(413, { erreur: 'demande trop longue' });
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return send(400, { erreur: 'JSON invalide' });
  }
  const p = prompt(body);
  if (!p) return send(400, { erreur: 'tâche inconnue' });
  try {
    send(200, await ask(p));
  } catch (e) {
    send(e.status || 502, { erreur: 'assistant indisponible' });
  }
}).listen(PORT, () => console.log(`Assistant d'Harmony sur le port ${PORT}`));
