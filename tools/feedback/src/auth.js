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
// Las cuentas van en el secreto TEAM_LOGINS ("nombre:clave,nombre2:clave2"), nunca en el código. TEAM_LOGINS_EXTRA suma cuentas sin tocar las de TEAM_LOGINS.
// Tras 8 intentos fallidos, ese usuario queda bloqueado 15 minutos.
function teamLogins(env) {
  const out = new Map();
  for (const pair of [env.TEAM_LOGINS, env.TEAM_LOGINS_EXTRA].filter(Boolean).join(',').split(',')) {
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
  const isErr = status >= 400;
  const note = `<p class="msg${isErr ? ' err' : ''}">${msg}</p>`;
  const discordIcon = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.7.1 18.2a20 20 0 0 0 6 3l1.3-2.1a13 13 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.9 19.9 0 0 0 6-3c.5-5.2-.9-9.8-3.6-13.8ZM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>`;
  const form = `<form method="post" action="/auth/password" class="form">
<label>Username<input name="user" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus></label>
<label>Password<input name="pass" type="password" autocomplete="current-password" required></label>
<button type="submit" class="primary">Sign in</button></form>`;
  const discord = `<a class="discord${passwords ? '' : ' big'}" href="/auth/login">${discordIcon}${passwords ? 'Continue with Discord' : 'Sign in with Discord'}</a>`;
  const body = passwords
    ? `${note}${form}<div class="or"><span>or</span></div>${discord}`
    : `${note}${discord}`;
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>DUNK Feedback</title>
<style>
:root{--bg:#f4f2ee;--card:#fff;--text:#1b1b1a;--muted:#6b6a65;--line:#e4e2dc;--field:#faf9f7;--accent:#eb6834;--glow:rgba(235,104,52,.16)}
@media (prefers-color-scheme:dark){:root{--bg:#0f0f0e;--card:#1a1a19;--text:#f0efec;--muted:#a3a29b;--line:#2e2e2b;--field:#141413;--glow:rgba(235,104,52,.22)}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;
background:radial-gradient(900px 500px at 50% -10%,var(--glow),transparent 70%),var(--bg)}
.card{width:100%;max-width:380px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:34px 28px 26px;box-shadow:0 1px 2px rgba(0,0,0,.04),0 12px 40px rgba(0,0,0,.06)}
.logo{width:52px;height:52px;margin:0 auto 14px;border-radius:14px;background:var(--accent);display:grid;place-items:center;color:#fff;font-weight:800;font-size:24px;letter-spacing:-.5px;box-shadow:0 6px 18px var(--glow)}
h1{font-size:22px;margin:0;text-align:center;letter-spacing:-.2px}h1 b{color:var(--accent)}
.msg{color:var(--muted);margin:6px 0 22px;text-align:center}
.msg.err{color:#c23b22;background:rgba(194,59,34,.08);border-radius:10px;padding:9px 12px;margin-top:16px}
@media (prefers-color-scheme:dark){.msg.err{color:#ff8a70;background:rgba(255,138,112,.1)}}
.form{display:grid;gap:14px}
label{display:grid;gap:6px;font-size:13px;font-weight:600;color:var(--muted)}
input{font:inherit;font-weight:400;color:var(--text);padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--field);outline:none;transition:border-color .15s,box-shadow .15s}
input:focus{border-color:var(--accent);box-shadow:0 0 0 4px var(--glow)}
.primary{margin-top:4px;font:inherit;font-weight:700;font-size:15.5px;padding:13px;border:0;border-radius:12px;background:var(--accent);color:#fff;cursor:pointer;transition:filter .15s,transform .05s}
.primary:hover{filter:brightness(1.07)}.primary:active{transform:translateY(1px)}
.or{display:flex;align-items:center;gap:12px;margin:22px 0;color:var(--muted);font-size:12.5px;text-transform:uppercase;letter-spacing:.08em}
.or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
.discord{display:flex;gap:10px;align-items:center;justify-content:center;padding:12px;border-radius:12px;text-decoration:none;font-weight:600;color:var(--text);border:1px solid var(--line);background:transparent;transition:background .15s,border-color .15s}
.discord svg{color:#5865f2}.discord:hover{background:var(--field);border-color:#5865f2}
.discord.big{background:#5865f2;color:#fff;border-color:#5865f2;padding:13px}.discord.big svg{color:#fff}.discord.big:hover{filter:brightness(1.07);background:#5865f2}
.safe{margin:16px 0 0;font-size:12.5px;color:var(--muted)}
.safe summary{cursor:pointer;text-align:center;list-style:none}.safe summary::-webkit-details-marker{display:none}.safe summary:hover{color:var(--text)}
.safe ul{margin:10px 0 0;padding:12px 14px 12px 30px;border:1px solid var(--line);border-radius:12px;text-align:left}.safe li{margin:3px 0}.safe b{color:var(--text)}
.foot{margin:18px 0 0;padding-top:14px;border-top:1px solid var(--line);text-align:center;font-size:12px;color:var(--muted)}
</style>
<main class="card"><div class="logo">D</div><h1><b>DUNK</b> Feedback</h1>
${body}
<details class="safe"><summary>Is signing in with Discord safe?</summary><ul>
<li>Discord only tells us your <b>username, avatar and roles</b> in the DUNK server, to check you're on the team.</li>
<li>We can't see your password, messages, DMs or other servers, and we can't post as you.</li>
<li>You can remove access anytime: Discord › User Settings › Authorized Apps.</li></ul></details>
<p class="foot">Internal tool for the DUNK team</p></main>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
}
