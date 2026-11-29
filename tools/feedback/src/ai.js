// Clasificación con IA (Workers AI de Cloudflare, gratis dentro del límite diario).
// Lee cada feedback y decide el tema, las partes del juego que menciona y si es spam.
// Lo que el equipo confirma a mano (columna category) nunca se toca: la IA solo llena auto_category y systems.

import { CATEGORIES, SYSTEMS, VOICES, answerKind, guessSystems, systemsFromTags, isStatField, isJunkAnswer, fixTopic, fixSystems } from './parse.js';

// Palabras que casi nunca se usan en otro sentido.
const SURE = ['dunk', 'layup', 'steal', 'dribble', 'stamina', 'shooting', 'camera'];
// Modelo grande: mucho más preciso que el 8B (que confundía todo con UI). Gasta más cuota diaria gratis.
// Se puede cambiar con la variable AI_MODEL (wrangler.toml).
const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const TOPICS = [...Object.keys(CATEGORIES), 'praise', 'other', 'spam'];
const SYSTEM_HELP = {
  shooting: 'shooting, throwing, shot meter, aiming',
  layup: 'layups',
  dunk: 'dunking, alley-oops',
  steal: 'stealing, poking, swiping, blocking, taking the ball',
  dribble: 'dribbling, ball handling, crossovers',
  passing: 'passing, teammates, plays, setting a screen or pick and roll',
  movement: 'running, jumping, diving, pushing, character movement',
  stamina: 'stamina, energy',
  camera: 'the in-game camera, camera angle, field of view',
  tutorial: 'ONLY when the player talks about the tutorial or wants the game to teach/explain how to play',
  lobby: 'lobby, waiting area, queue, matchmaking, parties',
  social: 'friends, chat, emotes, voice',
  network: 'lag, ping, disconnects, servers',
  ui: 'ONLY menus, HUD, on-screen indicators, settings screens, scoreboard',
  audio: 'sound, music',
  bots: 'bots, solo play, playing alone',
  maps: 'maps, courts',
  cosmetics: 'shop, skins, clothes, cosmetics',
};

const PROMPT = `You sort player feedback for DUNK, an online 3v3 arcade basketball game.
Reply with ONLY a JSON object, no other text:
{"title": "...", "topic": "...", "systems": ["..."], "voice": {"love": [], "pain": [], "want": []}, "spam": false}

title: a short English headline of 3 to 8 words that says what the feedback is about, like "Steals feel random" or "Disconnected mid match" or "Wants a 1v1 mode". No quotes, no period.

topic: exactly one of ${TOPICS.join(', ')}. Pick the MAIN point of the feedback.
- bug: something is broken or glitchy (stuck, falls through, crash, wrong behaviour).
- performance: low fps, stutter, freezes. network: lag, ping, disconnects, servers, matchmaking.
- controls: input, keybinds, controller support, sensitivity, how buttons map to actions.
- balance: something is too strong, too weak, too easy, too hard or unfair (a mechanic, a player, a team size).
- gameplay: how a mechanic feels or works (shooting, dunking, steals, movement, stamina, ball physics), including when a mechanic is confusing or hard to understand.
- idea: a request for something new (feature, mode, content, customization, more moves).
- ui: ONLY about menus, HUD, on-screen indicators, settings screens or the scoreboard. A confusing MECHANIC is gameplay, not ui. "The game is unclear" without naming a screen is gameplay.
- audio: sound or music. maps: courts and maps.
- praise: only positive comments with no request or problem.
- other: useful but none of the above.
- spam: nonsense, a random word or name, keyboard mash, a joke, or says nothing about the game.

systems: the parts of the game the player EXPLICITLY talks about, from this list (can be empty, usually 0 to 2):
${Object.entries(SYSTEM_HELP).map(([k, v]) => `- ${k}: ${v}`).join('\n')}
Do not guess: if a part is not named or clearly described, leave it out. Never add ui or tutorial unless menus/HUD/settings or the tutorial are mentioned.
"Set a screen" or "screens" in basketball is a play (passing), not ui.
"Not answered" means the player skipped that question: ignore it.

voice: only for the in-game survey, which has 3 questions: "What did you enjoy most?" (love), "Was anything frustrating or confusing?" (pain) and "If you could add one thing, what would it be?" (want). For EACH answer, list the parts of the game (same list as systems) that THAT answer talks about. An answer that names no part gets []. For any other feedback, voice is {}.

spam: true only when topic is spam.
Forum posts may say "Tags chosen by the player": use them as a strong hint (Settings -> ui, Customisation -> cosmetics, Bug -> bug), but the text decides if it says something more specific.
The answer to "What did you enjoy most?" is praise, not a problem: use it for systems but do not let it decide the topic if there are other answers.

Examples:
"steals are confusing, sometimes i press and nothing happens" -> {"title":"Steals feel unresponsive","topic":"gameplay","systems":["steal"],"voice":{},"spam":false}
"cant find where to change sensitivity in the menu" -> {"title":"Sensitivity setting hard to find","topic":"ui","systems":["ui"],"spam":false}
"let us dunk without a teammate" -> {"title":"Wants solo dunks","topic":"idea","systems":["dunk","bots"],"spam":false}
"shooting from far is way too easy" -> {"title":"Long shots too easy","topic":"balance","systems":["shooting"],"spam":false}
"i didnt understand how to play at first" -> {"title":"Hard to learn how to play","topic":"gameplay","systems":["tutorial"],"spam":false}
"What did you enjoy most?: BAMSKETBALL / Was anything frustrating or confusing?: layups were not explained / If you could add one thing?: diving" -> {"title":"Layups not explained, wants diving","topic":"gameplay","systems":["layup","tutorial","movement"],"voice":{"love":[],"pain":["layup","tutorial"],"want":["movement"]},"spam":false}
"fun game" -> {"title":"Fun game","topic":"praise","systems":[],"voice":{},"spam":false}`;

export function itemText(it) {
  const fields = typeof it.fields === 'string' ? JSON.parse(it.fields || '[]') : it.fields || [];
  const parts = [];
  if (it.title) parts.push(`Title: ${it.title}`);
  const tags = typeof it.forum_tags === 'string' ? JSON.parse(it.forum_tags || '[]') : it.forum_tags || [];
  if (tags.length) parts.push(`Tags chosen by the player: ${tags.join(', ')}`);
  if (fields.length) for (const f of fields) { if (!isStatField(f.q)) parts.push(`${f.q}: ${f.a}`); }
  else if (it.content) parts.push(it.content);
  return parts.join('\n').slice(0, 1500);
}

export function parseAnswer(raw) {
  const res = typeof raw === 'string' ? raw : raw?.response ?? raw;
  let o = res && typeof res === 'object' ? res : null; // algunos modelos devuelven el JSON ya armado
  if (!o) {
    const m = String(res ?? '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { o = JSON.parse(m[0]); } catch { return null; }
  }
  let topic = String(o.topic || o.category || '').toLowerCase().trim();
  if (o.spam === true) topic = 'spam';
  if (!TOPICS.includes(topic)) topic = 'other';
  const systems = [...new Set((Array.isArray(o.systems) ? o.systems : []).map((x) => String(x).toLowerCase().trim()).filter((x) => x in SYSTEMS))];
  let voice = null;
  if (o.voice && typeof o.voice === 'object' && !Array.isArray(o.voice)) {
    voice = {};
    for (const k of VOICES) if (Array.isArray(o.voice[k])) voice[k] = [...new Set(o.voice[k].map((x) => String(x).toLowerCase().trim()).filter((x) => x in SYSTEMS))];
  }
  const title = String(o.title || '').replace(/^["'\s]+|["'.\s]+$/g, '').slice(0, 90) || null;
  return { topic, systems, title, voice };
}

export async function classify(env, it) {
  const text = itemText(it);
  if (!text.trim()) return { topic: 'spam', systems: [], title: null };
  const raw = await env.AI.run(env.AI_MODEL || DEFAULT_MODEL, {
    messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text }],
    max_tokens: 160,
    temperature: 0,
  });
  return parseAnswer(raw);
}

// Solo las preguntas que el envío trae de verdad; si la IA no contestó una, queda lo que encontraron las palabras clave.
function surveyVoice(it, aiVoice) {
  const fields = JSON.parse(it.fields || '[]');
  const kinds = [...new Set(fields.map((f) => answerKind(f.q)).filter(Boolean))];
  if (!kinds.length) return null;
  const kw = JSON.parse(it.voice || '{}');
  const out = {};
  for (const k of kinds) {
    const ai = aiVoice && Array.isArray(aiVoice[k]) ? aiVoice[k] : null;
    out[k] = ai ? [...new Set([...ai, ...(kw[k] || []).filter((x) => SURE.includes(x))])] : kw[k] || [];
  }
  return out;
}

// Clasifica los feedbacks que todavía no pasó por la IA, los más nuevos primero.
export async function classifyPending(env, limit = 10) {
  if (!env.AI || limit <= 0) return { classified: 0, skipped: 'no AI binding' };
  const rows = await env.DB.prepare('SELECT id, title, content, fields, attachments, forum_tags, systems_by_team, voice FROM items WHERE ai_at IS NULL ORDER BY created_at DESC LIMIT ?').bind(limit).all();
  let done = 0;
  let failed = 0;
  let error;
  const now = new Date().toISOString();
  for (const it of rows.results) {
    let r;
    try { r = await classify(env, it); } catch (e) { error = String(e.message || e); break; } // sin cuota o caído: sigue la próxima vez
    if (!r) { failed++; r = { topic: null, systems: null, title: null }; }
    // Un feedback con imagen o tag del foro nunca es spam.
    const hasStuff = JSON.parse(it.attachments || '[]').length || JSON.parse(it.forum_tags || '[]').length;
    if (r.topic === 'spam' && hasStuff) r.topic = 'other';
    if (r.topic) r.topic = fixTopic(it, r.topic);
    if (r.systems) r.systems = fixSystems(itemText(it), r.systems);
    // La IA a veces se olvida de un sistema obvio; se suman los que se nombran literalmente.
    const tagSystems = systemsFromTags(JSON.parse(it.forum_tags || '[]'));
    const systems = it.systems_by_team ? null : r.systems ? [...new Set([...r.systems, ...guessSystems(itemText(it)).filter((s) => SURE.includes(s)), ...tagSystems])] : null;
    const voice = surveyVoice(it, r.voice);
    await env.DB.prepare(`UPDATE items SET ai_at = ?, auto_category = COALESCE(?, auto_category), systems = COALESCE(?, systems), ai_title = ?, voice = COALESCE(?, voice) WHERE id = ?`)
      .bind(now, r.topic, systems ? JSON.stringify(systems) : null, r.topic === 'spam' ? null : r.title, voice ? JSON.stringify(voice) : null, it.id).run();
    done++;
  }
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM items WHERE ai_at IS NULL').first();
  return { classified: done, unreadable: failed, left: left?.n ?? null, ...(error ? { error } : {}) };
}

// Arreglo de una sola vez (sin IA) de las etiquetas que la IA ya puso con los errores de antes:
// encuestas "praise" con quejas, spam marcado "other", tags de gravedad del foro, "set a screen" como UI
// y "Not answered" guardado como lo que le gustó. Lee la tabla una vez y escribe solo lo que cambia.
const RELABEL_KEY = 'relabel_v1';
export async function relabelOnce(env) {
  const done = await env.DB.prepare('SELECT value FROM cursors WHERE key = ?').bind(RELABEL_KEY).first();
  if (done) return null;
  const rows = await env.DB.prepare('SELECT id, title, content, fields, attachments, forum_tags, auto_category, systems, systems_by_team, liked FROM items WHERE ai_at IS NOT NULL').all();
  const stmts = [];
  const changed = { topic: 0, systems: 0, liked: 0 };
  for (const it of rows.results) {
    const topic = it.auto_category ? fixTopic(it, it.auto_category) : it.auto_category;
    const sys = JSON.parse(it.systems || '[]');
    const newSys = it.systems_by_team ? sys : fixSystems(itemText(it), sys);
    const liked = it.liked && isJunkAnswer(it.liked) ? null : it.liked;
    const sysChanged = JSON.stringify(newSys) !== JSON.stringify(sys);
    if (topic === it.auto_category && !sysChanged && liked === it.liked) continue;
    if (topic !== it.auto_category) changed.topic++;
    if (sysChanged) changed.systems++;
    if (liked !== it.liked) changed.liked++;
    stmts.push(env.DB.prepare('UPDATE items SET auto_category = ?, systems = ?, liked = ? WHERE id = ?').bind(topic, JSON.stringify(newSys), liked, it.id));
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  await env.DB.prepare('INSERT INTO cursors (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(RELABEL_KEY, new Date().toISOString()).run();
  return changed;
}

// ---------- Temas de la semana ----------
// En dos pasos, porque una sola llamada no sabe repartir 300 feedbacks (dejaba temas con pocos y nombres vagos):
// 1) la IA lee todo lo de los últimos 7 días y propone los temas (solo nombres);
// 2) en tandas de 50, la IA dice a qué temas pertenece cada feedback. Contamos nosotros.
// Cada corrida (cada 5 min) hace un paso, así no pasa el límite de llamadas; "Update now" hace todos seguidos.
// Se rehace cada 12 horas. El resultado queda en cursors (themes_v1) y el trabajo a medias en themes_job.
const THEMES_KEY = 'themes_v1';
const JOB_KEY = 'themes_job';
const THEMES_EVERY = 12 * 3600 * 1000;
const THEMES_MAX_ITEMS = 300;
const BATCH = 50;
const KINDS = ['problem', 'request', 'praise'];
const THEMES_V = 3; // los guardados con otra versión se rehacen enseguida

const NAMES_PROMPT = `You read player feedback for DUNK, an online 3v3 arcade basketball game, and list the problems and requests that come up the most, so the team knows what to look at this week.
Reply with ONLY a JSON object, no other text:
{"themes":[{"name":"...","kind":"problem"}]}

kind is one of:
- "problem": something is wrong, broken, hard, confusing, unfair or annoying.
- "request": they ask for something new or more of something. Start request names with "Wants", like "Wants a ranked mode".

Rules for names:
- 2 to 6 plain English words that name the specific thing AND what players say about it. A good name says what is wrong, wanted or liked.
- Never use vague words like "issues", "problems", "mechanics", "options", "feedback", "improvements" or "general". Bad: "Dribbling issues", "Shooting mechanics", "Game performance", "Customization options". Say what about it instead.
- One idea per theme. Do not make two themes that mean the same thing.

Make 7 to 10 problem themes and 7 to 10 request themes, starting with the ones that come up most. Only themes that several players mention. Do not list praise here.`;

// Lo que les gusta va aparte y solo con las partes buenas: si no, la IA lo junta todo en "el juego es divertido".
const PRAISE_PROMPT = `You read what players of DUNK, an online 3v3 arcade basketball game, said they ENJOYED, and list the specific things they like, so the team knows what to protect.
Reply with ONLY a JSON object, no other text:
{"themes":[{"name":"...","kind":"praise"}]}

- Make 6 to 9 themes, each one a SPECIFIC thing they enjoy: a move or mechanic, a mode, playing with other people, the feel, the style or look, the voice chat, the physics, the competition… whatever they actually name.
- 2 to 5 plain English words, like "Playing with friends" or "Smooth movement". Never generic names like "Gameplay is fun", "Good game" or "Everything".
- Add ONE last theme named exactly "Fun overall" for praise that names nothing specific.
- Only themes that several players mention.`;

const ASSIGN_PROMPT = (themes) => `You sort player feedback for DUNK, an online 3v3 arcade basketball game, into themes.
Themes:
${themes.map((t, i) => `${i + 1}. ${t.name} (${t.kind})`).join('\n')}

You get numbered feedbacks, one per line. For EACH feedback, list the numbers of the themes it clearly talks about (0 to 4 themes; [] when none fits). A problem theme only fits if the player complains about that; a praise theme only if they like that (the "liked:" part or clear praise); a request theme only if they ask for that. Use "Fun overall" only when the praise names nothing more specific.
Reply with ONLY a JSON object mapping each feedback number to its theme numbers, like {"1":[2],"2":[],"3":[1,7]}.`;

export async function getThemes(env) {
  const row = await env.DB.prepare('SELECT value FROM cursors WHERE key = ?').bind(THEMES_KEY).first();
  try { const t = row ? JSON.parse(row.value) : null; return t && t.v === THEMES_V ? t : null; } catch { return null; }
}
async function getKey(env, key) {
  const row = await env.DB.prepare('SELECT value FROM cursors WHERE key = ?').bind(key).first();
  try { return row ? JSON.parse(row.value) : null; } catch { return null; }
}
const putKey = (env, key, value) => env.DB.prepare('INSERT INTO cursors (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, JSON.stringify(value)).run();

function themeLine(it, max = 75) {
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
const run = (env, system, user, max_tokens) => env.AI.run(env.AI_MODEL || DEFAULT_MODEL, { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens, temperature: 0 });

export function parseNames(raw) {
  const o = readJson(raw);
  const arr = Array.isArray(o?.themes) ? o.themes : [];
  const seen = new Set();
  const out = [];
  for (const t of arr) {
    const name = String(t?.name || '').replace(/^["'\s]+|["'.\s]+$/g, '').slice(0, 60);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, kind: KINDS.includes(t?.kind) ? t.kind : 'problem' });
  }
  return out.slice(0, 30);
}
export function parseAssign(raw, n, nThemes) {
  const o = readJson(raw) || {};
  const out = [];
  for (let i = 1; i <= n; i++) {
    const v = o[i] ?? o[String(i)];
    out.push([...new Set((Array.isArray(v) ? v : []).map(Number).filter((x) => x >= 1 && x <= nThemes).map((x) => x - 1))].slice(0, 4));
  }
  return out;
}

// Un paso del trabajo. Devuelve qué hizo (o null si no había nada que hacer).
export async function themesStep(env, { force = false } = {}) {
  if (!env.AI) return null;
  let job = await getKey(env, JOB_KEY);
  if (!job) {
    const cur = await getThemes(env);
    if (!force && cur && Date.now() - new Date(cur.at) < THEMES_EVERY) return null;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const rows = await env.DB.prepare(`SELECT id, title, content, fields FROM items
      WHERE created_at >= ? AND COALESCE(category, auto_category, '') != 'spam' ORDER BY created_at DESC LIMIT ?`).bind(since, THEMES_MAX_ITEMS).all();
    const list = rows.results.map((it) => ({ id: it.id, text: themeLine(it) })).filter((x) => x.text.trim().length > 2);
    if (list.length < 5) return null;
    const bad = list.map((x) => x.text.split('; ').filter((p) => !p.startsWith('liked: ')).join('; ')).filter(Boolean);
    const good = list.map((x) => x.text.split('; ').filter((p) => p.startsWith('liked: ')).map((p) => p.slice(7)).join('; ')).filter(Boolean);
    const named = parseNames(await run(env, NAMES_PROMPT, bad.map((t) => `- ${t.slice(0, 120)}`).join('\n'), 700)).filter((t) => t.kind !== 'praise');
    const praise = good.length >= 5 ? parseNames(await run(env, PRAISE_PROMPT, good.map((t) => `- ${t.slice(0, 80)}`).join('\n'), 400)).map((t) => ({ ...t, kind: 'praise' })) : [];
    const themes = [...named, ...praise];
    if (named.length < 3) return { error: 'the AI answer could not be read' };
    job = { since, started: new Date().toISOString(), themes, list, next: 0, hits: themes.map(() => []) };
    await putKey(env, JOB_KEY, job);
    return { step: 'names', themes: themes.length, items: list.length };
  }
  const part = job.list.slice(job.next, job.next + BATCH);
  const res = parseAssign(await run(env, ASSIGN_PROMPT(job.themes), part.map((x, i) => `${i + 1}. ${x.text}`).join('\n'), 40 + part.length * 9), part.length, job.themes.length);
  res.forEach((ts, i) => ts.forEach((t) => job.hits[t].push(part[i].id)));
  job.next += part.length;
  if (job.next < job.list.length) { await putKey(env, JOB_KEY, job); return { step: 'assign', done: job.next, of: job.list.length }; }
  const themes = job.themes.map((t, i) => ({ ...t, items: job.hits[i] })).filter((t) => t.items.length >= 2).sort((a, b) => b.items.length - a.items.length);
  await putKey(env, THEMES_KEY, { v: THEMES_V, at: new Date().toISOString(), since: job.since, total: job.list.length, themes });
  await env.DB.prepare('DELETE FROM cursors WHERE key = ?').bind(JOB_KEY).run();
  return { step: 'saved', themes: themes.length };
}

// "Update now": todos los pasos seguidos (unas 7 llamadas a la IA).
export async function buildThemesNow(env) {
  await env.DB.prepare('DELETE FROM cursors WHERE key = ?').bind(JOB_KEY).run();
  let r = await themesStep(env, { force: true });
  for (let i = 0; i < 12 && r && !r.error && r.step !== 'saved'; i++) r = await themesStep(env);
  return r;
}
