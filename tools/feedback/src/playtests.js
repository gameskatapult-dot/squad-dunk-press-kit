// Playtests, temas fijos y updates del juego.
//
// - Un playtest es un fin de semana de jueves 12:00 a lunes 12:00 (GMT). Se detectan solos: un fin de semana con
//   bastante feedback del juego es un playtest. El feedback que llega después (hasta el próximo) cuenta para ese playtest.
// - Los temas ya no se rehacen de cero cada vez: hay una lista fija (tabla topics) y cada playtest reusa los nombres
//   que ya existen, así se puede ver si algo se repite entre playtests.
// - Los updates (patch notes de Discord) se pegan en el panel; la IA ve qué temas arregla cada uno y los marca resueltos.
//   Si un tema resuelto vuelve a salir en un playtest posterior, el panel lo avisa.

import { answerKind, isStatField, isJunkAnswer } from './parse.js';
import { SEED_UPDATES } from './updates-seed.js';

const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const KINDS = ['problem', 'request', 'praise'];
const MIN_GAME_FEEDBACK = 12;     // feedback del juego en el fin de semana para contarlo como playtest
const NAME_ITEMS = 300;           // cuántos feedbacks lee la IA para nombrar los temas de un playtest
const BATCH = 25;                 // de a pocos: la IA se equivoca menos
const RERUN_EVERY = 12 * 3600 * 1000;
const RERUN_MIN_NEW = 25;         // un playtest ya leído se vuelve a mirar si llegaron al menos estos nuevos
const JOB_KEY = 'pt_job';
const PT_KEY = (id) => `pt_topics:${id}`;

const now = () => new Date().toISOString();
const run = (env, system, user, max_tokens) => env.AI.run(env.AI_MODEL || DEFAULT_MODEL, { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens, temperature: 0 });

let ready = false;
export async function ensureTables(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS playtests (id TEXT PRIMARY KEY, name TEXT, start_at TEXT NOT NULL, end_at TEXT NOT NULL,
      hidden INTEGER NOT NULL DEFAULT 0, by_team INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, kind TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open', fixed_in TEXT, fixed_at TEXT, fix_note TEXT, fix_auto INTEGER NOT NULL DEFAULT 0, update_id INTEGER,
      merged_into INTEGER, created_at TEXT NOT NULL, updated_at TEXT, updated_by TEXT)`),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS item_topics (item_id TEXT NOT NULL, topic_id INTEGER NOT NULL, PRIMARY KEY (item_id, topic_id))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_item_topics_topic ON item_topics(topic_id)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS updates (id INTEGER PRIMARY KEY AUTOINCREMENT, version TEXT, released_at TEXT NOT NULL, body TEXT NOT NULL,
      changes TEXT NOT NULL DEFAULT '[]', matched_at TEXT, created_at TEXT NOT NULL, created_by TEXT)`),
  ]);
  // locked = el equipo eligió el estado a mano; la IA ya no lo cambia.
  try { await env.DB.prepare('ALTER TABLE topics ADD COLUMN locked INTEGER NOT NULL DEFAULT 0').run(); } catch { /* ya existe */ }
  // why = las palabras del feedback que justifican el tema; src = 'ai' o 'team'. Los que el equipo saca quedan bloqueados para la IA.
  try { await env.DB.prepare('ALTER TABLE item_topics ADD COLUMN why TEXT').run(); } catch { /* ya existe */ }
  try { await env.DB.prepare("ALTER TABLE item_topics ADD COLUMN src TEXT NOT NULL DEFAULT 'ai'").run(); } catch { /* ya existe */ }
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS item_topic_blocks (item_id TEXT NOT NULL, topic_id INTEGER NOT NULL, PRIMARY KEY (item_id, topic_id))').run();
  // Los updates que Trapo pegó en el hilo se cargan una sola vez.
  // Si la lista cambió (se sumaron versiones), se agregan las que falten, sin duplicar.
  const seeded = await env.DB.prepare("SELECT value FROM cursors WHERE key = 'updates_seed'").first();
  const want = JSON.stringify(SEED_UPDATES.map((u) => u.version + '@' + u.released_at).join(','));
  if (seeded?.value !== want && SEED_UPDATES.length) {
    // La "v0.6.25" que se cargó el 3 dic era en realidad la v0.6.27 (resumida): se renombra y se pone el texto completo.
    const stmts = [
      env.DB.prepare("UPDATE updates SET version = 'v0.6.27' WHERE version = 'v0.6.25' AND created_by = 'Discord updates' AND NOT EXISTS (SELECT 1 FROM updates WHERE version = 'v0.6.27')"),
      env.DB.prepare("UPDATE topics SET fixed_in = 'v0.6.27' WHERE fixed_in = 'v0.6.25'"),
      ...SEED_UPDATES.map((u) => env.DB.prepare("UPDATE updates SET released_at = ?, body = ?, changes = ? WHERE version = ? AND created_by = 'Discord updates'")
        .bind(u.released_at, u.body, JSON.stringify(splitChanges(u.body)), u.version || '')),
    ];
    stmts.push(...SEED_UPDATES.map((u) => env.DB.prepare(`INSERT INTO updates (version, released_at, body, changes, created_at, created_by)
      SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM updates WHERE version = ?)`)
      .bind(u.version || null, u.released_at, u.body, JSON.stringify(splitChanges(u.body)), now(), 'Discord updates', u.version || '')));
    stmts.push(env.DB.prepare(`UPDATE topics SET fixed_at = (SELECT u.released_at FROM updates u WHERE u.id = topics.update_id)
      WHERE status = 'fixed' AND update_id IN (SELECT id FROM updates WHERE created_by = 'Discord updates')`));
    stmts.push(env.DB.prepare("INSERT INTO cursors (key, value) VALUES ('updates_seed', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(want));
    await env.DB.batch(stmts);
  }
  ready = true;
}

async function getKey(env, key) {
  const row = await env.DB.prepare('SELECT value FROM cursors WHERE key = ?').bind(key).first();
  try { return row ? JSON.parse(row.value) : null; } catch { return null; }
}
const putKey = (env, key, value) => env.DB.prepare('INSERT INTO cursors (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, JSON.stringify(value)).run();
const delKey = (env, key) => env.DB.prepare('DELETE FROM cursors WHERE key = ?').bind(key).run();

// ---------- Detectar playtests ----------
// Jueves 12:00 GMT → lunes 12:00 GMT. Una lectura por hora de un conteo por día (barato).
export function weekendOf(iso) {
  const d = new Date(iso);
  const thu = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12));
  // retrocede hasta el jueves 12:00 anterior (o este mismo si ya pasó la hora)
  while (thu.getUTCDay() !== 4 || thu > d) thu.setUTCDate(thu.getUTCDate() - 1);
  const end = new Date(thu); end.setUTCDate(end.getUTCDate() + 4);
  return d < end ? { id: thu.toISOString().slice(0, 10), start_at: thu.toISOString(), end_at: end.toISOString() } : null;
}
export function detectPlaytests(rows, min = MIN_GAME_FEEDBACK) {
  // rows: [{h: 'YYYY-MM-DDTHH', n}] feedback del juego por hora
  const found = new Map();
  for (const r of rows) {
    const w = weekendOf(`${r.h}:30:00Z`);
    if (!w) continue;
    const cur = found.get(w.id) || { ...w, n: 0 };
    cur.n += r.n; found.set(w.id, cur);
  }
  return [...found.values()].filter((w) => w.n >= min);
}
const PT_NAME = (startIso) => {
  const s = new Date(startIso), e = new Date(s); e.setUTCDate(e.getUTCDate() + 3);
  const m = (d) => d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  return `Playtest ${s.getUTCDate()}${m(s) === m(e) ? '' : ' ' + m(s)}–${e.getUTCDate()} ${m(e)}`;
};
export async function refreshPlaytests(env, { force = false } = {}) {
  const last = await getKey(env, 'pt_detect_at');
  if (!force && last && Date.now() - new Date(last) < 3600 * 1000) return null;
  const rows = await env.DB.prepare("SELECT substr(created_at, 1, 13) AS h, COUNT(*) AS n FROM items WHERE source = 'game' GROUP BY h").all();
  const found = detectPlaytests(rows.results);
  const stmts = found.map((w) => env.DB.prepare('INSERT INTO playtests (id, name, start_at, end_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING')
    .bind(w.id, PT_NAME(w.start_at), w.start_at, w.end_at));
  stmts.push(env.DB.prepare("INSERT INTO cursors (key, value) VALUES ('pt_detect_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(now())));
  await env.DB.batch(stmts);
  return { playtests: found.length };
}
export async function listPlaytests(env) {
  const r = await env.DB.prepare('SELECT * FROM playtests WHERE hidden = 0 ORDER BY start_at').all();
  return r.results;
}

// ---------- Temas por playtest ----------
function itemLine(it, max = 160) {
  const fields = JSON.parse(it.fields || '[]').filter((f) => !isStatField(f.q) && !isJunkAnswer(f.a));
  if (fields.length) return fields.map((f) => { const k = answerKind(f.q); return `${k === 'love' ? 'liked' : k === 'pain' ? 'problem' : k === 'want' ? 'wants' : 'says'}: ${String(f.a).replace(/\s+/g, ' ').slice(0, max)}`; }).join('; ');
  return `${it.title ? it.title + ': ' : ''}${String(it.content || '').replace(/\s+/g, ' ')}`.slice(0, max * 2);
}
function readJson(raw) {
  const res = typeof raw === 'string' ? raw : raw?.response ?? raw;
  if (res && typeof res === 'object') return res;
  const m = String(res ?? '').match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : null; } catch { return null; }
}
const cleanName = (s) => String(s || '').replace(/^["'\s]+|["'.\s]+$/g, '').slice(0, 60);

const NAME_RULES = `Rules for new names:
- 2 to 6 plain English words that name the specific thing AND what players say about it.
- Never use vague words like "issues", "problems", "mechanics", "options", "feedback", "improvements" or "general". Say what about it instead.
- Start request names with "Wants", like "Wants a ranked mode".
- One idea per theme. Never make a new theme that means the same as a known one: use the known one's id.`;

const PICK_PROBLEMS = (known) => `You read player feedback from one playtest of DUNK, an online 3v3 arcade basketball game, and list the problems and requests that come up the most.
The team already tracks these themes from earlier playtests:
${known.map((t) => `#${t.id} ${t.name} (${t.kind})`).join('\n') || '(none yet)'}

Reply with ONLY a JSON object, no other text:
{"themes":[{"id":12},{"name":"...","kind":"problem"}]}
- Use {"id": N} for a known theme that several players in THIS playtest talk about. Reuse known themes whenever they fit, even if the words differ.
- Use {"name": "...", "kind": "problem"|"request"} only for something several players mention that no known theme covers.
- kind "problem": something is wrong, broken, hard, confusing, unfair or annoying. kind "request": they ask for something new or more of something.
${NAME_RULES}
List 8 to 16 themes, the most mentioned first. Do not list praise here.`;

const PICK_PRAISE = (known) => `You read what players of DUNK, an online 3v3 arcade basketball game, said they ENJOYED in one playtest, and list the specific things they like.
Known praise themes from earlier playtests:
${known.map((t) => `#${t.id} ${t.name}`).join('\n') || '(none yet)'}

Reply with ONLY a JSON object, no other text:
{"themes":[{"id":3},{"name":"..."}]}
- Reuse a known theme with {"id": N} whenever it fits. New names: 2 to 5 plain English words for a SPECIFIC thing (a move, a mode, playing with friends, the feel, the look…), never "Gameplay is fun" or "Good game".
- Include a theme named exactly "Fun overall" (or its id if known) for praise that names nothing specific.
- 5 to 9 themes, only things several players mention.`;

const ASSIGN_PROMPT = (themes) => `You sort player feedback for DUNK, an online 3v3 arcade basketball game, into themes.
Themes (codes start with T):
${themes.map((t, i) => `T${i + 1}. ${t.name} (${t.kind})`).join('\n')}

You get feedbacks, each starting with a code like F1. For EACH feedback, pick the themes it is really about (0 to 3) and copy the exact words from that feedback that show it.
Rules:
- Only pick a theme when the feedback itself talks about that exact thing. If you have to guess, pick nothing.
- A problem theme fits only if the player complains about it; a praise theme only if they like it; a request theme only if they ask for it.
- Use "Fun overall" only when the praise names nothing more specific.
- The quote must be copied word for word from that same feedback (3 to 10 words).
Reply with ONLY JSON like {"F1":[{"t":"T3","q":"steals are way too easy"}],"F2":[],"F3":[{"t":"T1","q":"lag every game"},{"t":"T7","q":"want ranked mode"}]}.`;

const norm = (x) => ` ${String(x || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()} `;
// Que la cita esté de verdad en el feedback: frase igual, o casi todas sus palabras.
export function quoteFits(quote, text) {
  const q = norm(quote), t = norm(text);
  if (q.trim().length < 3) return false;
  if (t.includes(q)) return true;
  const words = q.trim().split(' ').filter((w) => w.length >= 3);
  if (words.length < 2) return false;
  return words.filter((w) => t.includes(` ${w} `)).length / words.length >= 0.75;
}

// Palabras que importan de un nombre de tema, cortadas a 5 letras ("Stealing" y "Steals" quedan iguales).
const STOP = new Set('wants want more too feels feel feeling issues issue problems problem mechanics mechanic system better easier easy the a an of in on with and to is are for feature option options unclear inconsistent difficulties difficulty hard confusing bad poor lack needs need add new'.split(' '));
export const stems = (name) => [...new Set(norm(name).trim().split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)))];
// Un tema nuevo que es casi igual a uno que ya existe (mismo tipo, comparten la palabra clave y son nombres cortos) se junta con ese.
export function similarTopic(name, kind, known) {
  const a = stems(name);
  if (!a.length) return null;
  let best = null, bestScore = 0;
  for (const t of known) {
    if ((t.kind === 'praise') !== (kind === 'praise')) continue;
    if (kind !== 'praise' && t.kind !== kind) continue;
    const b = stems(t.name);
    const shared = a.filter((x) => b.includes(x)).length;
    if (!shared) continue;
    const score = shared / new Set([...a, ...b]).size;
    if ((score >= 0.5 || (a.length <= 2 && b.length <= 2)) && score > bestScore) { best = t; bestScore = score; }
  }
  return best;
}
export function parsePicks(raw, known, kindDefault) {
  const o = readJson(raw);
  const arr = Array.isArray(o?.themes) ? o.themes : [];
  const byId = new Map(known.map((t) => [t.id, t]));
  const byName = new Map(known.map((t) => [t.name.toLowerCase(), t]));
  const ids = new Set();
  const fresh = [];
  for (const t of arr) {
    const id = Number(t?.id);
    if (id && byId.has(id)) { ids.add(id); continue; }
    const name = cleanName(t?.name);
    if (!name) continue;
    const same = byName.get(name.toLowerCase());
    if (same) { ids.add(same.id); continue; }
    if (fresh.some((f) => f.name.toLowerCase() === name.toLowerCase())) continue;
    const kind = kindDefault === 'praise' ? 'praise' : KINDS.includes(t?.kind) && t.kind !== 'praise' ? t.kind : /^wants?\b/i.test(name) ? 'request' : 'problem';
    const near = similarTopic(name, kind, known);
    if (near) { ids.add(near.id); continue; }
    if (fresh.some((f) => similarTopic(name, kind, [{ ...f, id: 0 }]))) continue;
    fresh.push({ name, kind });
  }
  return { ids: [...ids], fresh: fresh.slice(0, 12) };
}
export function parseAssign(raw, n, nThemes, texts = null, themes = null) {
  const o = readJson(raw) || {};
  const out = [];
  for (let i = 1; i <= n; i++) {
    const v = o[`F${i}`] ?? o[i] ?? o[String(i)];
    const picks = new Map();
    for (const e of Array.isArray(v) ? v : []) {
      const k = Number(String(e && typeof e === 'object' ? e.t : e).replace(/\D/g, ''));
      const q = e && typeof e === 'object' ? String(e.q || '').trim().slice(0, 160) : '';
      if (!(k >= 1 && k <= nThemes) || picks.has(k - 1)) continue;
      // Sin cita que se encuentre en el feedback, no se asigna (así la IA no inventa).
      if (texts && !quoteFits(q, texts[i - 1])) continue;
      // Una sola palabra suelta ("dribble") no alcanza, salvo que sea la palabra clave del tema.
      if (texts && themes && norm(q).trim().split(' ').length < 2 && !stems(themes[k - 1]?.name || '').some((x) => norm(q).includes(' ' + x))) continue;
      picks.set(k - 1, q);
    }
    out.push([...picks].slice(0, 3).map(([t, q]) => ({ t, q })));
  }
  return out;
}

async function knownTopics(env) {
  const r = await env.DB.prepare(`SELECT t.id, t.name, t.kind, COUNT(it.item_id) AS n FROM topics t LEFT JOIN item_topics it ON it.topic_id = t.id
    WHERE t.merged_into IS NULL GROUP BY t.id ORDER BY n DESC LIMIT 90`).all();
  return r.results;
}

// Qué playtest toca leer: primero los que nunca se leyeron (del más viejo al más nuevo), después el último si llegó harto feedback nuevo.
async function nextPlaytest(env) {
  const real = await listPlaytests(env);
  if (!real.length) return null;
  // Lo de antes del primer playtest también se lee (como un "playtest" más), para comparar con los updates viejos.
  const pts = [{ id: 'before', start_at: '0000' }, ...real];
  // Primero los que faltan, del más nuevo al más viejo (lo que el equipo mira primero se arregla primero).
  for (let i = pts.length - 1; i >= 0; i--) {
    if (!(await getKey(env, PT_KEY(pts[i].id)))) return { p: pts[i], from: pts[i].start_at, until: pts[i + 1]?.start_at || '9999' };
  }
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const until = pts[i + 1]?.start_at || '9999';
    const st = await getKey(env, PT_KEY(p.id));
    if (i === pts.length - 1 && Date.now() - new Date(st.at) > RERUN_EVERY) {
      const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE created_at > ? AND created_at < ? AND COALESCE(category, auto_category, '') != 'spam'").bind(st.upto, until).first();
      if (c.n >= RERUN_MIN_NEW) return { p, from: st.upto, until, again: true };
    }
  }
  return null;
}

// Un paso (una llamada a la IA) por corrida, para no pasarse del límite.
export async function topicsStep(env) {
  if (!env.AI) return null;
  await ensureTables(env);
  // v2 (2026-12-04): temas con cita del feedback. Se vuelve a repartir todo una vez; lo viejo queda hasta que se reemplaza.
  if ((await getKey(env, 'assign_v')) !== 2) {
    await env.DB.prepare("DELETE FROM cursors WHERE key LIKE 'pt_topics:%' OR key = ?").bind(JOB_KEY).run();
    await putKey(env, 'assign_v', 2);
  }
  let job = await getKey(env, JOB_KEY);
  if (!job) {
    // Entre playtest y playtest se cruzan los temas que ya hay con los updates, así los arreglos aparecen sin esperar a que se lea todo.
    const m = await matchStep(env);
    if (m) return m;
    const next = await nextPlaytest(env);
    if (!next) return null;
    const rows = await env.DB.prepare(`SELECT id, title, content, fields, created_at FROM items
      WHERE created_at >= ? AND created_at < ? AND COALESCE(category, auto_category, '') != 'spam' AND duplicate_of IS NULL ORDER BY created_at`).bind(next.from, next.until).all();
    const list = rows.results.map((it) => ({ id: it.id, at: it.created_at, text: itemLine(it) })).filter((x) => x.text.trim().length > 2);
    const upto = rows.results.at(-1)?.created_at || next.from;
    if (list.length < 3) { await putKey(env, PT_KEY(next.p.id), { at: now(), upto, topics: [] }); return { step: 'skip', playtest: next.p.id }; }
    const prev = (await getKey(env, PT_KEY(next.p.id)))?.topics || [];
    job = { pt: next.p.id, upto, list, next: 0, phase: 'problems', topics: prev };
    await putKey(env, JOB_KEY, job);
    return { step: 'start', playtest: next.p.id, items: list.length };
  }

  if (job.phase === 'problems' || job.phase === 'praise') {
    const known = await knownTopics(env);
    const praise = job.phase === 'praise';
    const pool = known.filter((t) => (t.kind === 'praise') === praise);
    const sample = job.list.length > NAME_ITEMS ? job.list.filter((_, i) => i % Math.ceil(job.list.length / NAME_ITEMS) === 0) : job.list;
    const lines = praise
      ? sample.map((x) => x.text.split('; ').filter((p) => p.startsWith('liked: ')).map((p) => p.slice(7)).join('; ')).filter(Boolean).map((t) => `- ${t.slice(0, 80)}`)
      : sample.map((x) => x.text.split('; ').filter((p) => !p.startsWith('liked: ')).join('; ')).filter(Boolean).map((t) => `- ${t.slice(0, 120)}`);
    if (lines.length >= 3) {
      const res = parsePicks(await run(env, praise ? PICK_PRAISE(pool) : PICK_PROBLEMS(pool), lines.join('\n'), 700), pool, praise ? 'praise' : null);
      const ids = new Set([...job.topics, ...res.ids]);
      for (const f of res.fresh) {
        const row = await env.DB.prepare('INSERT INTO topics (name, kind, created_at) VALUES (?, ?, ?) RETURNING id').bind(f.name, f.kind, now()).first();
        ids.add(row.id);
      }
      job.topics = [...ids];
    }
    job.phase = praise ? 'assign' : 'praise';
    await putKey(env, JOB_KEY, job);
    return { step: job.phase === 'assign' ? 'praise' : 'problems', topics: job.topics.length };
  }

  // Repartir los feedbacks entre los temas de este playtest.
  const all = await knownTopics(env);
  const themes = job.topics.map((id) => all.find((t) => t.id === id)).filter(Boolean);
  const part = job.list.slice(job.next, job.next + BATCH);
  if (themes.length && part.length) {
    const res = parseAssign(await run(env, ASSIGN_PROMPT(themes), part.map((x, i) => `F${i + 1}. ${x.text}`).join('\n'), 60 + part.length * 40), part.length, themes.length, part.map((x) => x.text), themes);
    // Lo que la IA había puesto antes en estos feedbacks se reemplaza; lo que puso o sacó el equipo se respeta.
    const stmts = part.map((x) => env.DB.prepare("DELETE FROM item_topics WHERE item_id = ? AND COALESCE(src, 'ai') = 'ai'").bind(x.id));
    res.forEach((ts, i) => ts.forEach(({ t, q }) => stmts.push(env.DB.prepare(`INSERT OR IGNORE INTO item_topics (item_id, topic_id, why, src) SELECT ?, ?, ?, 'ai'
      WHERE NOT EXISTS (SELECT 1 FROM item_topic_blocks b WHERE b.item_id = ? AND b.topic_id = ?)`).bind(part[i].id, themes[t].id, q || null, part[i].id, themes[t].id))));
    for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  }
  job.next += part.length;
  if (themes.length && job.next < job.list.length) { await putKey(env, JOB_KEY, job); return { step: 'assign', done: job.next, of: job.list.length }; }
  await putKey(env, PT_KEY(job.pt), { at: now(), upto: job.upto, topics: job.topics });
  await delKey(env, JOB_KEY);
  return { step: 'saved', playtest: job.pt, topics: job.topics.length };
}

// ---------- Updates: qué temas arregla cada uno ----------
// Una línea por cambio (viñetas o líneas sueltas).
export function splitChanges(body) {
  return String(body || '').split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•–>]+|\d+[.)])\s*/, '').replace(/\*\*|__/g, '').trim())
    .filter((l) => l.length > 3 && !/^#+\s*$/.test(l)).map((l) => l.replace(/^#+\s*/, '')).slice(0, 80);
}

const MATCH_PROMPT = (topics, changes, version) => `DUNK is an online 3v3 arcade basketball game. The team shipped an update${version ? ` (${version})` : ''}. Here are its changes:
${changes.map((c, i) => `C${i + 1}. ${c}`).join('\n')}

These are problems and requests players reported before the update:
${topics.map((t, i) => `T${i + 1}. ${t.name} (${t.kind})`).join('\n')}

Which of those themes does this update fix, improve, rebalance or deliver? Count a theme when a change works on that same part of the game, even partly: a change that "adjusts steals" or adds a steal cooldown addresses "Steals feel random"; new dribble moves deliver "Wants more dribble moves"; a shot clock or timer option addresses complaints about the shot timer; a new option or slider delivers a request for that option. Leave a theme out only when no change touches that part of the game.
Reply with ONLY a JSON object mapping theme numbers to the change number that addresses it, like {"T3":"C1","T7":"C4"}. Reply {} if none.`;

export function parseMatch(raw, nTopics, nChanges) {
  const o = readJson(raw) || {};
  const out = [];
  for (const [k, v] of Object.entries(o)) {
    const t = Number(String(k).replace(/\D/g, '')), c = Number(String(v).replace(/\D/g, ''));
    if (t >= 1 && t <= nTopics && c >= 1 && c <= nChanges) out.push([t - 1, c - 1]);
  }
  return out;
}

// Compara cada update con los temas abiertos que ya existían antes de que saliera. Una llamada por paso.
// Un update se vuelve a revisar cuando aparecen temas nuevos de playtests anteriores a él.
export async function matchStep(env) {
  if (!env.AI) return null;
  // Si no hay temas ni updates nuevos desde la última pasada, no se lee nada (esto corre cada 5 min).
  const sigRow = await env.DB.prepare("SELECT (SELECT MAX(id) FROM topics) AS t, (SELECT COUNT(*) || '-' || MAX(id) FROM updates) AS u").first();
  const sig = `${sigRow?.t}:${sigRow?.u}`;
  // v2: reglas más amplias para reconocer arreglos; se vuelve a revisar cada update una vez.
  if ((await getKey(env, 'match_v')) !== 2) {
    await env.DB.prepare('UPDATE updates SET matched_at = NULL').run();
    await putKey(env, 'match_v', 2);
    await delKey(env, 'match_sig');
  }
  if ((await getKey(env, 'match_sig')) === sig) return null;
  const ups = await env.DB.prepare('SELECT * FROM updates ORDER BY released_at').all();
  for (const u of ups.results) {
    const since = u.matched_at || '';
    // Temas abiertos con feedback de antes del update, creados después de la última revisión.
    const topics = (await env.DB.prepare(`SELECT DISTINCT t.id, t.name, t.kind FROM topics t JOIN item_topics x ON x.topic_id = t.id JOIN items i ON i.id = x.item_id
      WHERE t.merged_into IS NULL AND t.kind != 'praise' AND COALESCE(t.locked, 0) = 0 AND t.created_at > ? AND i.created_at < ?
        AND (t.status IN ('open', 'progress') OR (t.status = 'fixed' AND t.fix_auto = 1 AND t.fixed_at < ?
          AND EXISTS (SELECT 1 FROM item_topics y JOIN items j ON j.id = y.item_id WHERE y.topic_id = t.id AND j.created_at > t.fixed_at AND j.created_at < ?)))
      LIMIT 80`).bind(since, u.released_at, u.released_at, u.released_at).all()).results;
    if (!topics.length) continue;
    const changes = JSON.parse(u.changes || '[]');
    if (!changes.length) { await env.DB.prepare('UPDATE updates SET matched_at = ? WHERE id = ?').bind(now(), u.id).run(); continue; }
    const pairs = parseMatch(await run(env, 'Reply with JSON only.', MATCH_PROMPT(topics, changes, u.version), 400), topics.length, changes.length);
    const stmts = pairs.map(([t, c]) => env.DB.prepare(`UPDATE topics SET status = 'fixed', fixed_in = ?, fixed_at = ?, fix_note = ?, fix_auto = 1, update_id = ?, updated_at = ?, updated_by = 'AI'
      WHERE id = ? AND COALESCE(locked, 0) = 0 AND (status IN ('open', 'progress') OR fix_auto = 1)`).bind(u.version || null, u.released_at, changes[c].slice(0, 300), u.id, now(), topics[t].id));
    stmts.push(env.DB.prepare('UPDATE updates SET matched_at = ? WHERE id = ?').bind(now(), u.id));
    await env.DB.batch(stmts);
    return { step: 'match', update: u.version || u.id, fixed: pairs.length };
  }
  await putKey(env, 'match_sig', sig);
  const n = await applyFixes(env);
  return n ? { step: 'apply', items: n } : null;
}

// Los feedbacks cuyo tema (todos sus temas de problema/pedido) ya arregló un update, y que se mandaron antes de ese update,
// pasan a estado "Fixed". Solo toca los que siguen abiertos; queda anotado en el historial de cada uno.
// Correcciones del equipo (Trapo, 2026-12-03) para temas que la IA no cruzó bien con los updates.
// Se aplican a los temas que todavía no tienen estado elegido a mano, también a los que aparezcan después con nombres parecidos.
const TEAM_VERDICTS = [
  { re: /practice/i, status: 'open' },
  { re: /\bfov\b|field of view/i, status: 'fixed', note: 'There is an FOV slider in the settings' },
  { re: /alley/i, status: 'fixed', note: 'Self alley-oops are already in the game' },
  { re: /\bsteal/i, status: 'fixed', version: 'v0.6.25', note: 'Ball protected for 0.8 s after getting it, plus a steal cooldown' },
  { re: /dribble moves|more dribbl|new dribbl/i, status: 'fixed', version: 'v0.6.19', note: 'More dribble moves with Dribble Energy' },
  { re: /shot clock|shoot\w* timer|shot timer/i, status: 'fixed', version: 'v0.6.14', note: 'Shot clock length can be chosen in the lobby menu' },
  { re: /\bdunk/i, kind: 'request', status: 'fixed', note: 'Solo dunks are in the game' },
  { re: /custom/i, status: 'progress' },
  { re: /stamina/i, status: 'progress' },
  { re: /layup/i, status: 'progress', note: 'Working on it in the tutorials, with videos' },
  { re: /ping|lag|latency|server/i, status: 'open' },
  { re: /trajector/i, status: 'open' },
];
// Temas repetidos que salieron al volver a repartir (2026-12-04). Se juntan una vez, solo si el nombre calza (para no tocar otra base).
const MERGES_V1 = [
  [23, 'Wants more dribble moves', [[1, 'Wants more dribbling moves']]],
  [4, 'Stamina too short', [[24, 'Stamina too low'], [33, 'Stamina depletion issues'], [67, 'Stamina issues']]],
  [20, 'Steals too easy', [[64, 'Stealing feels too easy']]],
  [31, 'Steal mechanics issues', [[5, 'Unclear steal mechanics'], [45, 'Stealing feels inconsistent']]],
  [30, 'Layup difficulties', [[57, 'Unresponsive Layups'], [44, 'Wants easier layup mechanics']]],
  [25, 'Wants more player customization', [[43, 'Wants more customization options'], [58, 'Wants Better Character Customization'], [68, 'Wants more character customization']]],
  [21, 'Wants solo dunks', [[66, 'Wants solo dunking']]],
  [22, 'Shooting mechanics confusing', [[46, 'Shooting feels off'], [59, 'Shooting Mechanics Problems']]],
  [2, 'Inconsistent shot power', [[65, 'Shooting gauge inconsistency']]],
  [38, 'Wants voice chat in lobby', [[62, 'Wants voice chat in game']]],
  [36, 'Wants sound effects', [[51, 'Wants More Sound Effects']]],
  [16, 'Crossover move', [[63, 'Crossover juking']]],
];
async function mergeOnce(env) {
  if ((await getKey(env, 'merges_v1')) === 1) return 0;
  await putKey(env, 'merges_v1', 1);
  const all = new Map((await env.DB.prepare('SELECT id, name, merged_into FROM topics').all()).results.map((t) => [t.id, t]));
  const same = (id, name) => all.get(id)?.name === name && !all.get(id)?.merged_into;
  let n = 0;
  for (const [into, intoName, list] of MERGES_V1) {
    if (!same(into, intoName)) continue;
    for (const [id, name] of list) {
      if (!same(id, name)) continue;
      await editTopic(env, id, { merge_into: into }, { name: 'Cleanup' });
      n++;
    }
  }
  // "Wants Easier Dunking" quedó marcado como arreglado por error (la regla de "solo dunks").
  await env.DB.prepare("UPDATE topics SET status = 'open', fixed_in = NULL, fixed_at = NULL, fix_note = NULL, update_id = NULL, locked = 0, updated_by = 'Cleanup' WHERE name = 'Wants Easier Dunking' AND updated_by = 'Team'").run();
  return n;
}
// Hotfix v0.6.29 (Trapo, 2026-12-04): estos temas se arreglaron ahí. Una vez, por id y nombre exacto de producción.
const FIXES_V0629 = [
  [50, 'Hoop Shaking Too Much', 'The rim\'s wobble is softer, and hard hits bend it less.'],
  [52, 'Defending Stance Too Slow', 'The defensive stance now slows a dribbler by at most 40% (was 60%).'],
  [54, 'Pump Fake Momentum Loss', 'Faking a shot or pass in mid-air now keeps your jump\'s momentum.'],
];
async function fixesOnce(env) {
  if ((await getKey(env, 'fixes_v0629')) === 1) return 0;
  const up = await env.DB.prepare("SELECT id FROM updates WHERE version = 'v0.6.29'").first();
  if (!up) return 0;
  await putKey(env, 'fixes_v0629', 1);
  let n = 0;
  for (const [id, name, note] of FIXES_V0629) {
    const t = await env.DB.prepare('SELECT name, merged_into FROM topics WHERE id = ?').bind(id).first();
    if (t?.name !== name || t.merged_into) continue;
    await editTopic(env, id, { status: 'fixed', update_id: up.id, fix_note: note }, { name: 'Team' });
    n++;
  }
  if (n) await applyFixes(env);
  return n;
}
export async function applyTeamVerdicts(env) {
  // 2026-12-04: los enlaces viejos de la IA sin cita metían cualquier cosa en los temas (layups sin hablar de layups). Se borran una vez,
  // acá (corre en cada cron, aunque la IA esté ocupada). Se corta el playtest a medio leer para que el re-reparto parta por el más nuevo.
  if (!(await getKey(env, 'clean_noquote_v1'))) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM item_topics WHERE COALESCE(src, 'ai') = 'ai' AND (why IS NULL OR why = '')"),
      env.DB.prepare('DELETE FROM cursors WHERE key = ?').bind(JOB_KEY),
      env.DB.prepare("INSERT INTO cursors (key, value) VALUES ('clean_noquote_v1', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(now())),
    ]);
  }
  // Una vez: volver a repartir estados con las reglas nuevas (Reviewed para temas ya resueltos).
  if ((await getKey(env, 'apply_v')) !== 2) { await applyFixes(env); await putKey(env, 'apply_v', 2); }
  const last = Number((await getKey(env, 'team_verdicts_v1')) || 0);
  // Los veredictos eran para los temas que Trapo revisó; los temas nuevos no se marcan solos por el nombre.
  if (last > 0) return (await mergeOnce(env)) + (await fixesOnce(env));
  const max = (await env.DB.prepare('SELECT MAX(id) AS m FROM topics').first())?.m || 0;
  if (max <= last) return 0;
  const ts = (await env.DB.prepare("SELECT id, name, kind FROM topics WHERE id > ? AND merged_into IS NULL AND kind != 'praise' AND COALESCE(locked, 0) = 0").bind(last).all()).results;
  const ups = (await env.DB.prepare('SELECT id, version, released_at FROM updates').all()).results;
  const at = now(), stmts = [];
  for (const t of ts) {
    const v = TEAM_VERDICTS.find((r) => r.re.test(t.name) && (!r.kind || r.kind === t.kind));
    if (!v) continue;
    const up = v.version ? ups.find((u) => u.version === v.version) : null;
    if (v.status === 'fixed') {
      stmts.push(env.DB.prepare(`UPDATE topics SET status = 'fixed', fix_auto = 0, locked = 1, fixed_in = ?, fixed_at = ?, fix_note = ?, update_id = ?, updated_at = ?, updated_by = 'Team' WHERE id = ?`)
        .bind(up?.version || null, up?.released_at || at, v.note || null, up?.id || null, at, t.id));
    } else {
      stmts.push(env.DB.prepare(`UPDATE topics SET status = ?, fix_auto = 0, locked = 1, fixed_in = NULL, fixed_at = NULL, fix_note = ?, update_id = NULL, updated_at = ?, updated_by = 'Team' WHERE id = ?`)
        .bind(v.status, v.note || null, at, t.id));
    }
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  await putKey(env, 'team_verdicts_v1', max);
  if (stmts.length) await applyFixes(env);
  return stmts.length;
}

export async function applyFixes(env) {
  const rows = (await env.DB.prepare(`SELECT x.item_id, x.topic_id, t.status AS tstatus, t.kind, t.fixed_at, t.fixed_in, i.created_at, i.status
    FROM item_topics x JOIN topics t ON t.id = x.topic_id JOIN items i ON i.id = x.item_id
    WHERE i.status IN ('new', 'reviewed', 'planned', 'in_progress') AND t.kind != 'praise' AND t.merged_into IS NULL
      AND x.item_id IN (SELECT y.item_id FROM item_topics y JOIN topics u ON u.id = y.topic_id WHERE u.status = 'fixed')`).all()).results;
  const byItem = new Map();
  for (const r of rows) { if (!byItem.has(r.item_id)) byItem.set(r.item_id, []); byItem.get(r.item_id).push(r); }
  const at = now(), stmts = [], done = new Set();
  for (const [id, ts] of byItem) {
    if (!ts.every((t) => t.tstatus === 'fixed' && t.fixed_at && ts[0].created_at < t.fixed_at)) continue;
    done.add(id);
    const v = ts.map((t) => t.fixed_in).filter(Boolean).sort().at(-1);
    stmts.push(env.DB.prepare("UPDATE items SET status = 'fixed', updated_at = ?, updated_by = ? WHERE id = ?").bind(at, v ? `Update ${v}` : 'Team', id));
    stmts.push(env.DB.prepare('INSERT INTO activity (item_id, user_name, action, at) VALUES (?, ?, ?, ?)').bind(id, 'Game updates', `set status to Fixed (${v ? 'fixed in ' + v : 'already in the game'})`, at));
  }
  // Lo que el equipo marcó "Working on it": sus feedbacks nuevos pasan a In progress (salen de To review).
  const prog = (await env.DB.prepare(`SELECT x.item_id, t.status AS tstatus, t.fixed_at, i.created_at FROM item_topics x JOIN topics t ON t.id = x.topic_id JOIN items i ON i.id = x.item_id
    WHERE i.status IN ('new', 'reviewed') AND t.kind != 'praise' AND t.merged_into IS NULL
      AND x.item_id IN (SELECT y.item_id FROM item_topics y JOIN topics u ON u.id = y.topic_id WHERE u.status = 'progress' AND u.merged_into IS NULL)`).all()).results;
  const pBy = new Map();
  for (const r of prog) { if (!pBy.has(r.item_id)) pBy.set(r.item_id, []); pBy.get(r.item_id).push(r); }
  for (const [id, ts] of pBy) {
    if (!ts.every((t) => t.tstatus === 'progress' || (t.tstatus === 'fixed' && t.fixed_at && t.created_at < t.fixed_at))) continue;
    done.add(id);
    stmts.push(env.DB.prepare("UPDATE items SET status = 'in_progress', updated_at = ?, updated_by = 'Team' WHERE id = ?").bind(at, id));
    stmts.push(env.DB.prepare('INSERT INTO activity (item_id, user_name, action, at) VALUES (?, ?, ?, ?)').bind(id, 'Topics', 'set status to In progress (we are working on this topic)', at));
  }
  // El resto de lo nuevo que cae en un tema que el equipo (o un update) ya resolvió: Reviewed, para que no siga en To review.
  const seen = (await env.DB.prepare(`SELECT x.item_id, MIN(t.name) AS name FROM item_topics x JOIN topics t ON t.id = x.topic_id JOIN items i ON i.id = x.item_id
    WHERE i.status = 'new' AND t.kind != 'praise' AND t.merged_into IS NULL AND (t.status IN ('fixed', 'progress', 'wontfix') OR COALESCE(t.locked, 0) = 1)
    GROUP BY x.item_id`).all()).results;
  for (const r of seen) {
    if (done.has(r.item_id)) continue;
    stmts.push(env.DB.prepare("UPDATE items SET status = 'reviewed', updated_at = ?, updated_by = 'Topics' WHERE id = ? AND status = 'new'").bind(at, r.item_id));
    stmts.push(env.DB.prepare('INSERT INTO activity (item_id, user_name, action, at) VALUES (?, ?, ?, ?)').bind(r.item_id, 'Topics', `set status to Reviewed (topic "${String(r.name).slice(0, 80)}" is already handled)`, at));
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return stmts.length / 2;
}

// "Update now": varios pasos seguidos.
export async function topicsNow(env, max = 14) {
  await refreshPlaytests(env, { force: true });
  let r, last = null;
  for (let i = 0; i < max; i++) { r = await topicsStep(env); if (!r || r.error) break; last = r; }
  return r?.error ? r : last;
}

// ---------- API ----------
export async function playtestData(env) {
  await ensureTables(env);
  const [pts, topics, links, ups, job] = await Promise.all([
    listPlaytests(env),
    env.DB.prepare('SELECT * FROM topics ORDER BY id').all(),
    env.DB.prepare("SELECT item_id, topic_id, why, COALESCE(src, 'ai') AS src FROM item_topics").all(),
    env.DB.prepare('SELECT id, version, released_at, body, changes, created_by FROM updates ORDER BY released_at DESC').all(),
    getKey(env, JOB_KEY),
  ]);
  return {
    playtests: pts,
    topics: topics.results,
    links: links.results.map((l) => [l.item_id, l.topic_id, l.why || '', l.src]),
    updates: ups.results.map((u) => ({ ...u, changes: JSON.parse(u.changes || '[]') })),
    working: job ? { playtest: job.pt, done: job.next, of: job.list.length, phase: job.phase } : null,
  };
}

// El equipo agrega o saca un tema de un feedback. Lo que se saca queda bloqueado: la IA no lo vuelve a poner.
export async function setItemTopics(env, itemId, body) {
  await ensureTables(env);
  const stmts = [];
  for (const tid of (body.remove || []).map(Number).filter(Boolean)) {
    stmts.push(env.DB.prepare('DELETE FROM item_topics WHERE item_id = ? AND topic_id = ?').bind(itemId, tid));
    stmts.push(env.DB.prepare('INSERT OR IGNORE INTO item_topic_blocks (item_id, topic_id) VALUES (?, ?)').bind(itemId, tid));
  }
  for (const tid of (body.add || []).map(Number).filter(Boolean)) {
    stmts.push(env.DB.prepare('DELETE FROM item_topic_blocks WHERE item_id = ? AND topic_id = ?').bind(itemId, tid));
    stmts.push(env.DB.prepare("INSERT INTO item_topics (item_id, topic_id, why, src) VALUES (?, ?, NULL, 'team') ON CONFLICT(item_id, topic_id) DO UPDATE SET src = 'team'").bind(itemId, tid));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return { ok: true };
}

export async function editTopic(env, id, body, user) {
  await ensureTables(env);
  const t = await env.DB.prepare('SELECT * FROM topics WHERE id = ?').bind(id).first();
  if (!t) return { error: 'not found' };
  const at = now();
  if (body.merge_into) {
    const into = await env.DB.prepare('SELECT id, merged_into FROM topics WHERE id = ?').bind(Number(body.merge_into)).first();
    if (!into || into.id === t.id || into.merged_into) return { error: 'Pick another topic' };
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO item_topics (item_id, topic_id) SELECT item_id, ? FROM item_topics WHERE topic_id = ?').bind(into.id, t.id),
      env.DB.prepare('DELETE FROM item_topics WHERE topic_id = ?').bind(t.id),
      env.DB.prepare('UPDATE topics SET merged_into = ?, updated_at = ?, updated_by = ? WHERE id = ?').bind(into.id, at, user.name, t.id),
      env.DB.prepare('UPDATE topics SET merged_into = ? WHERE merged_into = ?').bind(into.id, t.id),
    ]);
    return { ok: true };
  }
  const sets = [], vals = [];
  if (typeof body.name === 'string' && cleanName(body.name)) { sets.push('name = ?'); vals.push(cleanName(body.name)); }
  if (KINDS.includes(body.kind)) { sets.push('kind = ?'); vals.push(body.kind); }
  if (['open', 'progress', 'fixed', 'wontfix'].includes(body.status)) {
    sets.push('status = ?', 'fix_auto = 0', 'locked = 1'); vals.push(body.status);
    if (body.status === 'fixed') {
      let up = null;
      if (body.update_id) up = await env.DB.prepare('SELECT * FROM updates WHERE id = ?').bind(Number(body.update_id)).first();
      sets.push('fixed_in = ?', 'fixed_at = ?', 'fix_note = ?', 'update_id = ?');
      vals.push(up?.version || String(body.fixed_in || '').slice(0, 30) || null, up?.released_at || (body.fixed_at && !isNaN(new Date(body.fixed_at)) ? new Date(body.fixed_at).toISOString() : at), String(body.fix_note || '').slice(0, 300) || null, up?.id || null);
    } else { sets.push('fixed_in = NULL', 'fixed_at = NULL', 'fix_note = NULL', 'update_id = NULL'); }
  }
  if (!sets.length) return { ok: true };
  sets.push('updated_at = ?', 'updated_by = ?'); vals.push(at, user.name);
  await env.DB.prepare(`UPDATE topics SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, t.id).run();
  const applied = body.status === 'fixed' || body.status === 'progress' ? await applyFixes(env) : 0;
  return { ok: true, applied };
}

export async function addUpdate(env, body, user) {
  await ensureTables(env);
  const text = String(body.body || '').trim().slice(0, 20000);
  if (text.length < 5) return { error: 'Paste the update text first' };
  const when = body.released_at && !isNaN(new Date(body.released_at)) ? new Date(body.released_at).toISOString() : now();
  const changes = splitChanges(text);
  const row = await env.DB.prepare('INSERT INTO updates (version, released_at, body, changes, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(String(body.version || '').trim().slice(0, 30) || null, when, text, JSON.stringify(changes), now(), user.name).first();
  let match = null;
  try { match = await matchStep(env); } catch (e) { match = { error: String(e.message || e) }; }
  return { ok: true, id: row.id, changes: changes.length, match };
}

export async function deleteUpdate(env, id) {
  await ensureTables(env);
  await env.DB.batch([
    env.DB.prepare("UPDATE topics SET status = 'open', fixed_in = NULL, fixed_at = NULL, fix_note = NULL, update_id = NULL, fix_auto = 0 WHERE update_id = ? AND fix_auto = 1").bind(id),
    env.DB.prepare('DELETE FROM updates WHERE id = ?').bind(id),
  ]);
  return { ok: true };
}

export async function editPlaytest(env, id, body) {
  await ensureTables(env);
  const sets = ['by_team = 1'], vals = [];
  if (typeof body.name === 'string' && body.name.trim()) { sets.push('name = ?'); vals.push(body.name.trim().slice(0, 60)); }
  if (body.hidden !== undefined) { sets.push('hidden = ?'); vals.push(body.hidden ? 1 : 0); }
  await env.DB.prepare(`UPDATE playtests SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
  return { ok: true };
}
