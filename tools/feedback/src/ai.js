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
export const MOODS = ['positive', 'mostly_positive', 'mostly_negative', 'negative', 'neutral'];
// Reglas del ánimo (sentimiento): se usan en el prompt principal y en el relleno del histórico.
const MOOD_RULES = `mood: how the player feels about the game OVERALL, exactly one of positive, mostly_positive, mostly_negative, negative, neutral.
- positive: they enjoy the game. A small suggestion or a minor complaint next to clear enjoyment is still positive ("fun game, add more maps").
- negative: frustrated, disappointed, angry, bored or quitting, or the complaints clearly outweigh anything good.
- mostly_positive: real praise AND a real complaint, but overall they like it (the good part is stronger, warmer or comes first; the complaint is about one thing).
- mostly_negative: real praise AND a real complaint, but overall the complaint weighs more (it is strong, about several things, or the praise is short and dry like "the match" or "dunks").
- neutral: no feeling shown: a plain bug report, a plain request, a question, or spam.
The in-game survey ALWAYS asks for something they enjoyed AND something frustrating, so answering both is NOT automatically mostly_positive or mostly_negative: judge the tone and how strong each part is. "Not answered", "nothing" or "no" to the frustrating question is a good sign. Reporting a bug calmly is neutral, not negative.`;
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
{"title": "...", "topic": "...", "systems": ["..."], "voice": {"love": [], "pain": [], "want": []}, "mood": "...", "spam": false}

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

${MOOD_RULES}

spam: true only when topic is spam.
Forum posts may say "Tags chosen by the player": use them as a strong hint (Settings -> ui, Customisation -> cosmetics, Bug -> bug), but the text decides if it says something more specific.
The answer to "What did you enjoy most?" is praise, not a problem: use it for systems but do not let it decide the topic if there are other answers.

Examples:
"steals are confusing, sometimes i press and nothing happens" -> {"title":"Steals feel unresponsive","topic":"gameplay","systems":["steal"],"voice":{},"mood":"negative","spam":false}
"cant find where to change sensitivity in the menu" -> {"title":"Sensitivity setting hard to find","topic":"ui","systems":["ui"],"mood":"neutral","spam":false}
"let us dunk without a teammate" -> {"title":"Wants solo dunks","topic":"idea","systems":["dunk","bots"],"mood":"neutral","spam":false}
"shooting from far is way too easy" -> {"title":"Long shots too easy","topic":"balance","systems":["shooting"],"mood":"neutral","spam":false}
"i didnt understand how to play at first" -> {"title":"Hard to learn how to play","topic":"gameplay","systems":["tutorial"],"mood":"neutral","spam":false}
"What did you enjoy most?: BAMSKETBALL / Was anything frustrating or confusing?: layups were not explained / If you could add one thing?: diving" -> {"title":"Layups not explained, wants diving","topic":"gameplay","systems":["layup","tutorial","movement"],"voice":{"love":[],"pain":["layup","tutorial"],"want":["movement"]},"mood":"mostly_positive","spam":false}
"What did you enjoy most?: nothing, the game is broken / Was anything frustrating or confusing?: everything, lag and i fall through the floor" -> {"title":"Lag and falling through floor","topic":"bug","systems":["network"],"voice":{"love":[],"pain":["network"],"want":[]},"mood":"negative","spam":false}
"What did you enjoy most?: dunk super cool / Was anything frustrating or confusing?: you understand nothing about dribbling when someone is on you, and shot power is not precise" -> {"title":"Dribbling and shot power unclear","topic":"gameplay","systems":["dribble","shooting"],"voice":{"love":["dunk"],"pain":["dribble","shooting"],"want":[]},"mood":"mostly_negative","spam":false}
"fun game" -> {"title":"Fun game","topic":"praise","systems":[],"voice":{},"mood":"positive","spam":false}`;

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
  return { topic, systems, title, voice, mood: normMood(o.mood ?? o.sentiment) };
}

export function normMood(m) {
  m = String(m || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  return MOODS.includes(m) ? m : null;
}

export async function classify(env, it) {
  const text = itemText(it);
  if (!text.trim()) return { topic: 'spam', systems: [], title: null };
  const raw = await env.AI.run(env.AI_MODEL || DEFAULT_MODEL, {
    messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text }],
    max_tokens: 180,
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
    if (!r) { failed++; r = { topic: null, systems: null, title: null, mood: null }; }
    if (r.topic === 'spam') r.mood = 'neutral';
    // Un feedback con imagen o tag del foro nunca es spam.
    const hasStuff = JSON.parse(it.attachments || '[]').length || JSON.parse(it.forum_tags || '[]').length;
    if (r.topic === 'spam' && hasStuff) r.topic = 'other';
    if (r.topic) r.topic = fixTopic(it, r.topic);
    if (r.systems) r.systems = fixSystems(itemText(it), r.systems);
    // La IA a veces se olvida de un sistema obvio; se suman los que se nombran literalmente.
    const tagSystems = systemsFromTags(JSON.parse(it.forum_tags || '[]'));
    const systems = it.systems_by_team ? null : r.systems ? [...new Set([...r.systems, ...guessSystems(itemText(it)).filter((s) => SURE.includes(s)), ...tagSystems])] : null;
    const voice = surveyVoice(it, r.voice);
    await env.DB.prepare(`UPDATE items SET ai_at = ?, auto_category = COALESCE(?, auto_category), systems = COALESCE(?, systems), ai_title = ?, voice = COALESCE(?, voice), sentiment = COALESCE(sentiment, ?) WHERE id = ?`)
      .bind(now, r.topic, systems ? JSON.stringify(systems) : null, r.topic === 'spam' ? null : r.title, voice ? JSON.stringify(voice) : null, r.mood || null, it.id).run();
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

// Relleno del histórico: los feedbacks que la IA leyó antes de que existiera el ánimo.
// Manda varios por llamada (el prompt corto se paga una sola vez) y escribe todo junto.
const BACKFILL_PROMPT = `You read player feedback for DUNK, an online 3v3 arcade basketball game, and say how each player feels.
${MOOD_RULES}
You get several numbered feedbacks separated by "=====". Reply with ONLY a JSON object mapping each number to its mood, like {"1":"positive","2":"mostly_negative","3":"neutral"}.`;
export async function backfillMood(env, calls = 1, per = 12) {
  if (!env.AI || calls <= 0) return null;
  let done = 0;
  let error;
  for (let c = 0; c < calls; c++) {
    const rows = await env.DB.prepare("SELECT id, title, content, fields, forum_tags, auto_category, category FROM items WHERE sentiment IS NULL AND ai_at IS NOT NULL ORDER BY created_at DESC LIMIT ?").bind(per).all();
    const list = rows.results;
    if (!list.length) { if (!c) return { filled: 0, left: 0 }; break; }
    const out = {};
    const ask = [];
    list.forEach((it) => {
      const text = itemText(it).slice(0, 700);
      if ((it.category || it.auto_category) === 'spam' || !text.trim()) out[it.id] = 'neutral';
      else ask.push([it.id, text]);
    });
    if (ask.length) {
      let raw;
      try {
        raw = await env.AI.run(env.AI_MODEL || DEFAULT_MODEL, {
          messages: [{ role: 'system', content: BACKFILL_PROMPT }, { role: 'user', content: ask.map(([, t], i) => `${i + 1}.\n${t}`).join('\n=====\n') }],
          max_tokens: 20 + ask.length * 10,
          temperature: 0,
        });
      } catch (e) { error = String(e.message || e); break; } // sin cuota: sigue la próxima vez
      const res = typeof raw === 'string' ? raw : raw?.response ?? raw;
      let o = res && typeof res === 'object' ? res : null;
      if (!o) { const m = String(res ?? '').match(/\{[\s\S]*\}/); try { o = m ? JSON.parse(m[0]) : {}; } catch { o = {}; } }
      // Si la IA no contestó alguno, queda "neutral" para no volver a pedirlo para siempre.
      ask.forEach(([id], i) => { out[id] = normMood(o[i + 1] ?? o[String(i + 1)]) || 'neutral'; });
    }
    await env.DB.batch(Object.entries(out).map(([id, m]) => env.DB.prepare('UPDATE items SET sentiment = ? WHERE id = ? AND sentiment IS NULL').bind(m, id)));
    done += Object.keys(out).length;
  }
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM items WHERE sentiment IS NULL AND ai_at IS NOT NULL').first();
  return { filled: done, left: left?.n ?? null, ...(error ? { error } : {}) };
}
