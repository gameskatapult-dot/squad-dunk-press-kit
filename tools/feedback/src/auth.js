// Login con Discord: solo entran miembros del servidor con alguno de los roles permitidos.

const enc = new TextEncoder();
const SESSION_HOURS = 12;

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
function b64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

export async function sign(payload, secret) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}
export async function verify(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromB64url(sig), enc.encode(body));
  if (!ok) return null;
  const data = JSON.parse(new TextDecoder().decode(fromB64url(body)));
  if (data.exp && Date.now() > data.exp) return null;
  return data;
}

function cookie(req, name) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? m[1] : null;
}
function setCookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export async function currentUser(req, env) {
  if (env.DEV_NO_AUTH === '1') return { id: 'dev', name: 'Dev local' };
  return verify(cookie(req, 'fb_session'), env.SESSION_SECRET);
}

function redirectUri(req) {
  return `${new URL(req.url).origin}/auth/callback`;
}

export async function login(req, env) {
  const state = crypto.randomUUID();
  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', env.DISCORD_CLIENT_ID);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', redirectUri(req));
  url.searchParams.set('scope', 'identify guilds.members.read');
  url.searchParams.set('state', state);
  url.searchParams.set('prompt', 'none');
  return new Response(null, {
    status: 302,
    headers: { Location: url.toString(), 'Set-Cookie': setCookie('fb_state', state, 600) },
  });
}

export async function callback(req, env) {
  const u = new URL(req.url);
  const code = u.searchParams.get('code');
  if (!code || u.searchParams.get('state') !== cookie(req, 'fb_state')) return page("Couldn't sign you in. Please try again.", 400);

  const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(req),
    }),
  });
  if (!tokenRes.ok) return page('Discord rejected the sign-in. Check the Redirect URL in the Discord developer portal.', 400);
  const { access_token } = await tokenRes.json();

  const memberRes = await fetch(`https://discord.com/api/v10/users/@me/guilds/${env.GUILD_ID}/member`, {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!memberRes.ok) return page("This Discord account isn't in the DUNK server.", 403);
  const member = await memberRes.json();
  const allowed = String(env.ALLOWED_ROLE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!member.roles?.some((r) => allowed.includes(r))) return page("Your account doesn't have the role needed to see this.", 403);

  const user = member.user;
  const session = await sign(
    {
      id: user.id,
      name: member.nick || user.global_name || user.username,
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64` : null,
      exp: Date.now() + SESSION_HOURS * 3600 * 1000,
    },
    env.SESSION_SECRET,
  );
  const headers = new Headers({ Location: '/' });
  headers.append('Set-Cookie', setCookie('fb_session', session, SESSION_HOURS * 3600));
  headers.append('Set-Cookie', setCookie('fb_state', '', 0));
  return new Response(null, { status: 302, headers });
}

// Usuario y clave para quien no quiere entrar con Discord.
// Las cuentas van en el secreto TEAM_LOGINS ("nombre:clave,nombre2:clave2"), nunca en el código.
// Tras 8 intentos fallidos, ese usuario queda bloqueado 15 minutos.
function teamLogins(env) {
  const out = new Map();
  for (const pair of String(env.TEAM_LOGINS || '').split(',')) {
    const i = pair.indexOf(':');
    if (i > 0) out.set(pair.slice(0, i).trim().toLowerCase(), pair.slice(i + 1).trim());
  }
  return out;
}
export const hasTeamLogins = (env) => teamLogins(env).size > 0;
async function sameText(a, b) {
  const [x, y] = await Promise.all([a, b].map((t) => crypto.subtle.digest('SHA-256', enc.encode(String(t)))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0; for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}
export async function passwordLogin(req, env) {
  const opts = { passwords: hasTeamLogins(env) };
  if (req.method !== 'POST' || !opts.passwords) return page('Sign in with your Discord account.', 400, opts);
  const form = await req.formData();
  const name = String(form.get('user') || '').trim().toLowerCase().slice(0, 40);
  const pass = String(form.get('pass') || '');
  const key = `pwfail:${name}`;
  const fail = await env.DB.prepare('SELECT value FROM cursors WHERE key = ?').bind(key).first();
  let f = { n: 0, until: 0 };
  try { if (fail) f = JSON.parse(fail.value); } catch {}
  if (f.until > Date.now()) return page('Too many wrong tries. Wait 15 minutes and try again.', 429, opts);
  const logins = teamLogins(env);
  const ok = logins.has(name) && pass && (await sameText(pass, logins.get(name)));
  if (!ok) {
    f.n = (f.n || 0) + 1;
    if (f.n >= 8) f = { n: 0, until: Date.now() + 15 * 60 * 1000 };
    await env.DB.prepare('INSERT INTO cursors (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, JSON.stringify(f)).run();
    return page('Wrong username or password.', 401, opts);
  }
  if (fail) await env.DB.prepare('DELETE FROM cursors WHERE key = ?').bind(key).run();
  const session = await sign({ id: `pw:${name}`, name: name.charAt(0).toUpperCase() + name.slice(1), avatar: null, exp: Date.now() + SESSION_HOURS * 3600 * 1000 }, env.SESSION_SECRET);
  return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': setCookie('fb_session', session, SESSION_HOURS * 3600) } });
}

export function logout() {
  return new Response(null, { status: 302, headers: { Location: '/', 'Set-Cookie': setCookie('fb_session', '', 0) } });
}

export function page(msg, status = 200, { passwords = false } = {}) {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>DUNK Feedback</title>
<style>
:root{--bg:#f6f5f2;--card:#fff;--text:#1b1b1a;--muted:#6b6a65;--line:#e4e2dc}
@media (prefers-color-scheme:dark){:root{--bg:#121211;--card:#1a1a19;--text:#f0efec;--muted:#a3a29b;--line:#2c2c2a}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:32px 28px;max-width:400px;margin:16px;text-align:center}
h1{font-size:22px;margin:0 0 6px}h1 b{color:#eb6834}p{color:var(--muted);margin:0 0 20px}
a{display:inline-flex;gap:8px;align-items:center;background:#5865f2;color:#fff;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:600}
.pw{margin:16px 0 0;text-align:left}.pw summary{cursor:pointer;color:var(--muted);font-size:13.5px;text-align:center;list-style:none}.pw summary::-webkit-details-marker{display:none}.pw summary:hover{color:var(--text)}
.pw form{display:grid;gap:8px;margin-top:12px}.pw input{font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--text)}
.pw button{font:inherit;font-weight:600;padding:10px;border:0;border-radius:10px;background:#eb6834;color:#fff;cursor:pointer}
.safe{margin:22px 0 0;padding:14px 16px;border:1px solid var(--line);border-radius:12px;text-align:left;font-size:13px;color:var(--muted)}
.safe b{color:var(--text);display:block;margin-bottom:6px;font-size:13.5px}.safe ul{margin:0;padding-left:18px}.safe li{margin:3px 0}
</style>
<div class="card"><h1><b>DUNK</b> Feedback</h1><p>${msg}</p><a href="/auth/login">Sign in with Discord</a>
${passwords ? `<details class="pw"${status === 401 || status === 429 ? ' open' : ''}><summary>Or sign in with a username and password</summary>
<form method="post" action="/auth/password"><input name="user" placeholder="Username" autocomplete="username" required><input name="pass" type="password" placeholder="Password" autocomplete="current-password" required><button type="submit">Sign in</button></form></details>` : ''}
<div class="safe"><b>🔒 Why Discord, and is it safe?</b><ul>
<li>Discord only tells us your <b style="display:inline;margin:0">username, avatar and roles</b> in the DUNK server, to check you're on the team.</li>
<li>We can't see your password, your messages, your DMs or your other servers, and we can't post as you.</li>
<li>You can remove access anytime: Discord › User Settings › Authorized Apps.</li></ul></div></div>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
}
