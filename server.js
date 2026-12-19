import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const MODEL_CANDIDATES = [PRIMARY_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const OPENROUTER_MODELS = [
  'openai/gpt-4o-mini',
  'openrouter/auto',
];
const MAX_RAW_TEXT_LENGTH = 20000;
const ATTEMPT_TIMEOUT_MS = 25000;
const MAX_RETRIES_PER_MODEL = 2;

// Platform type presets selected in the workspace input. Their details are
// injected into the analysis prompt automatically so the UI can stay simple.
const PLATFORM_PRESETS = {
  'web-app': {
    label: 'Web App / MVP',
    deliverables: [
      'Discovery workshop and agreed success criteria',
      'Clickable core-flow wireframes',
      'User accounts, sign-in and role rules',
      'Core MVP feature build for agreed user stories',
      'Admin view for core data and records',
      'QA pass on supported browsers and devices',
      'Launch handover, documentation and training notes',
    ],
    prompts: [
      'Which user roles need different permissions at launch?',
      'Which features are must-have for the first release rather than later phases?',
      'What data must be stored, imported or exported?',
      'Which third-party services, payments or integrations are required?',
      'What measurable acceptance criteria define a finished launch?',
    ],
  },
  landing: {
    label: 'Landing Page',
    deliverables: [
      'Single-page layout and copy structure',
      'Responsive mobile and desktop design',
      'Lead capture form with agreed submission destination',
      'SEO metadata, sitemap and social preview setup',
      'Analytics and conversion event tracking',
      'Cross-browser QA and launch',
    ],
    prompts: [
      'What is the one primary conversion action for visitors?',
      'Do final copy, brand assets and logo files exist today?',
      'Where should form submissions be sent and who follows up?',
      'Which sections or pages are in scope now versus later?',
      'Will content be edited by your team or through a developer?',
    ],
  },
  mobile: {
    label: 'Mobile App',
    deliverables: [
      'Platform scope confirmed (iOS, Android or both)',
      'Core screen flows and navigation map',
      'Account and sign-in approach (if required)',
      'Core feature build for agreed platforms',
      'Push notification or messaging setup',
      'Device QA, store assets and submission support',
    ],
    prompts: [
      'Which platforms and minimum OS versions are required?',
      'Do users need accounts, or can the app work without login?',
      'Which device permissions and offline behaviours are needed?',
      'How will the app be tested and distributed (store, TestFlight, internal)?',
      'What launch date and store-review buffer should we plan for?',
    ],
  },
  'design-sprint': {
    label: 'UI / Design Sprint',
    deliverables: [
      'Discovery and design brief alignment',
      'Low-fidelity flows and wireframes',
      'High-fidelity UI screens for agreed key flows',
      'Reusable component and style tokens',
      'Interactive prototype for stakeholder review',
      'Handoff file with specs and assets',
    ],
    prompts: [
      'Which key screens or user flows must be designed in this sprint?',
      'What brand assets, content and reference examples exist today?',
      'How many revision rounds are included in the engagement?',
      'What deliverable format is expected (Figma, prototype, specs)?',
      'Which decisions need client feedback, and by when?',
    ],
  },
};

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const ACCOUNTS_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const SESSION_COOKIE = 'br_session';
const OAUTH_STATE_COOKIE = 'br_oauth_state';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_DAYS = 30;

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  next();
});
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  setHeaders(res, filePath) {
    if (/\.min\.(js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    } else if (/\.html$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

// ---------------------------------------------------------------
// Account storage (Postgres via PostgREST RPC)
// Passwords are hashed with bcrypt inside the database; the browser
// only ever holds an opaque, HttpOnly session cookie.
// ---------------------------------------------------------------

async function callRpc(fn, args) {
  if (!ACCOUNTS_CONFIGURED) {
    const err = new Error('ACCOUNTS_NOT_CONFIGURED');
    err.status = 503;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(args || {}),
    });

    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const err = new Error(payload?.message || payload?.error || `Storage request failed (${response.status})`);
      err.status = response.status;
      err.dbCode = payload?.code;
      throw err;
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

const ACCOUNT_ERRORS = {
  USERNAME_INVALID: [400, 'Username must be 3–32 characters using letters, numbers, dot, dash or underscore, and start with a letter or number.'],
  PASSWORD_TOO_SHORT: [400, 'Password must be at least 8 characters.'],
  PASSWORD_TOO_LONG: [400, 'Password is too long (maximum 128 characters).'],
  USERNAME_TAKEN: [409, 'That username is already taken. Pick another one, or sign in instead.'],
  INVALID_CREDENTIALS: [401, 'Username or password is incorrect.'],
  ACCOUNT_LOCKED: [429, 'Too many failed attempts. Please wait 15 minutes and try again.'],
  UNAUTHENTICATED: [401, 'Your session has expired. Please sign in again.'],
  INVALID_PROJECT: [400, 'That project could not be saved.'],
  PROJECT_TOO_LARGE: [413, 'This project is too large to sync.'],
  INVALID_SETTINGS: [400, 'Those settings could not be saved.'],
  ACCOUNTS_NOT_CONFIGURED: [503, 'Account storage is not configured on this server yet.'],
};

function respondAccountError(res, err) {
  const raw = String(err?.message || '');
  const key = Object.keys(ACCOUNT_ERRORS).find((code) => raw.includes(code));
  if (key) {
    const [status, message] = ACCOUNT_ERRORS[key];
    if (key === 'UNAUTHENTICATED') res.clearCookie(SESSION_COOKIE, { path: '/' });
    return res.status(status).json({ error: message, code: key });
  }
  if (err?.name === 'AbortError') {
    return res.status(504).json({ error: 'Account storage timed out. Please try again.', code: 'TIMEOUT' });
  }
  console.error('Account storage error:', err);
  return res.status(502).json({ error: 'Account storage is temporarily unavailable. Please try again.', code: 'STORAGE_ERROR' });
}

function parseCookies(header) {
  const jar = {};
  if (!header) return jar;
  for (const part of String(header).split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (!name) continue;
    try {
      jar[name] = decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      jar[name] = part.slice(eq + 1).trim();
    }
  }
  return jar;
}

function sessionCookie(req, remember = true) {
  const cookie = {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
    path: '/',
  };
  // "Remember me" keeps the cookie across browser restarts; otherwise it is a
  // session cookie that disappears when the browser closes.
  if (remember) cookie.maxAge = SESSION_DAYS * 24 * 60 * 60 * 1000;
  return cookie;
}

function wantsRemember(req) {
  return req.body?.remember !== false;
}

function readSessionToken(req) {
  return parseCookies(req.headers.cookie)[SESSION_COOKIE] || '';
}

const authAttempts = new Map();
function throttleAuth(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  let record = authAttempts.get(key);
  if (!record || now > record.resetAt) {
    record = { count: 0, resetAt: now + windowMs };
  }
  if (record.count >= 40) {
    return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
  }
  record.count += 1;
  authAttempts.set(key, record);
  if (authAttempts.size > 5000) authAttempts.clear();
  next();
}

function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// ---------------------------------------------------------------
// Google sign-in (Supabase Auth OAuth, PKCE)
// The browser never sees a Supabase token: the server exchanges the
// one-time code, links the verified identity to an app account, and
// issues the same opaque HttpOnly session cookie used by password
// sign-in.
// ---------------------------------------------------------------

function base64Url(buffer) {
  return Buffer.from(buffer).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function requestOrigin(req) {
  const configured = (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, '');
  if (configured) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  return `${proto}://${host}`;
}

function safeNextPath(value) {
  const next = typeof value === 'string' ? value : '';
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/#workspace';
  return next;
}

function oauthCookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
    maxAge: OAUTH_STATE_TTL_MS,
    path: '/',
  };
}

function readOauthState(req) {
  const raw = parseCookies(req.headers.cookie)[OAUTH_STATE_COOKIE];
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function authErrorRedirect(req, res, message) {
  const origin = requestOrigin(req);
  return res.redirect(`${origin}/?authError=${encodeURIComponent(message)}#workspace`);
}

app.get(['/api/auth/google', '/api/auth/google/start'], throttleAuth, (req, res) => {
  if (!ACCOUNTS_CONFIGURED) {
    return authErrorRedirect(req, res, 'Google sign-in is not configured on this server yet.');
  }

  const state = base64Url(crypto.randomBytes(24));
  const verifier = base64Url(crypto.randomBytes(48));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
  const next = safeNextPath(req.query.next);

  res.cookie(OAUTH_STATE_COOKIE, JSON.stringify({ state, verifier, next }), oauthCookieOptions(req));

  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: `${requestOrigin(req)}/api/auth/google/callback`,
    code_challenge: challenge,
    code_challenge_method: 's256',
  });
  return res.redirect(`${SUPABASE_URL}/auth/v1/authorize?${params.toString()}`);
});

async function exchangeGoogleCode(code, verifier) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=pkce`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok || !payload?.user) {
    const reason = payload?.msg || payload?.error_description || payload?.error || `OAuth exchange failed (${response.status})`;
    const error = new Error(reason);
    error.status = response.status;
    throw error;
  }
  return payload.user;
}

async function completeGoogleLogin(req, res, code, verifier) {
  const user = await exchangeGoogleCode(code, verifier);
  const email = String(user.email || '').trim();
  const subject = String(user.id || '').trim();
  const metadataProvider = String(user.app_metadata?.provider || '');
  const providers = Array.isArray(user.app_metadata?.providers) ? user.app_metadata.providers.map(String) : [];
  const identities = Array.isArray(user.identities) ? user.identities : [];
  const signedInWithGoogle = metadataProvider === 'google'
    || providers.includes('google')
    || identities.some((identity) => identity && String(identity.provider || '') === 'google');
  if (!email || !subject || !signedInWithGoogle) {
    console.warn('Google login rejected:', {
      hasEmail: Boolean(email),
      hasSubject: Boolean(subject),
      provider: metadataProvider,
      providers,
    });
    return { ok: false, message: 'Google did not return a usable account. Please try another Google account or sign in with your username.' };
  }
  const result = await callRpc('br_oauth_login', {
    p_provider: 'google',
    p_subject: subject,
    p_email: email,
    p_name: String(user.user_metadata?.full_name || user.user_metadata?.name || '').trim(),
  });
  res.cookie(SESSION_COOKIE, result.token, sessionCookie(req, true));
  return { ok: true, token: result.token };
}

app.get('/api/auth/google/callback', async (req, res) => {
  if (!ACCOUNTS_CONFIGURED) {
    return authErrorRedirect(req, res, 'Google sign-in is not configured on this server yet.');
  }

  const saved = readOauthState(req);
  res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });

  if (req.query.error) {
    return authErrorRedirect(req, res, 'Google sign-in was cancelled. You can try again or use your username.');
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  if (!saved?.verifier || !saved?.state) {
    return authErrorRedirect(req, res, 'Google sign-in expired. Please try again.');
  }
  // Supabase Auth returns only the one-time code in PKCE mode, so the HttpOnly
  // state cookie (which holds the verifier) is the binding secret. If a state is
  // present, it must match the one we started with.
  if (state && state !== saved.state) {
    return authErrorRedirect(req, res, 'Google sign-in expired. Please try again.');
  }
  if (!code) {
    return authErrorRedirect(req, res, 'Google did not return a sign-in code. Please try again.');
  }

  try {
    const done = await completeGoogleLogin(req, res, code, saved.verifier);
    if (!done.ok) return authErrorRedirect(req, res, done.message);

    const target = new URL(safeNextPath(saved.next), requestOrigin(req));
    target.searchParams.set('auth', 'google');
    return res.redirect(target.toString());
  } catch (err) {
    console.error('Google sign-in failed:', err?.status || '', err?.message || err);
    return authErrorRedirect(req, res, 'Google sign-in could not be completed. Please try again.');
  }
});

// Safety net: when Supabase returns the one-time code to the site root instead of
// the callback (for example when only the Site URL is configured), the frontend
// forwards it here and the server completes the exchange with the cookie verifier.
app.post('/api/auth/google/exchange', throttleAuth, async (req, res) => {
  if (!ACCOUNTS_CONFIGURED) {
    return res.status(503).json({ error: 'Google sign-in is not configured on this server yet.', code: 'NOT_CONFIGURED' });
  }
  const saved = readOauthState(req);
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });
  if (!saved?.verifier) {
    return res.status(400).json({ error: 'Google sign-in expired. Please try again.', code: 'OAUTH_EXPIRED' });
  }
  if (!code) {
    return res.status(400).json({ error: 'Google did not return a sign-in code. Please try again.', code: 'OAUTH_NO_CODE' });
  }
  try {
    const done = await completeGoogleLogin(req, res, code, saved.verifier);
    if (!done.ok) return res.status(400).json({ error: done.message, code: 'OAUTH_EMAIL' });
    const user = await callRpc('br_me', { p_token: done.token });
    return res.json({ user });
  } catch (err) {
    console.error('Google sign-in exchange failed:', err?.status || '', err?.message || err);
    return res.status(400).json({ error: 'Google sign-in could not be completed. Please try again.', code: 'OAUTH_EXCHANGE' });
  }
});

app.get('/api/auth/session', async (req, res) => {
  if (!ACCOUNTS_CONFIGURED) return res.json({ user: null, configured: false });
  const token = readSessionToken(req);
  if (!token) return res.json({ user: null, configured: true });
  try {
    const user = await callRpc('br_me', { p_token: token });
    return res.json({ user, configured: true });
  } catch {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return res.json({ user: null, configured: true });
  }
});

app.post('/api/auth/signup', throttleAuth, async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    return res.status(400).json({ error: 'Enter a username and password.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  try {
    const result = await callRpc('br_signup', { p_username: username, p_password: password });
    res.cookie(SESSION_COOKIE, result.token, sessionCookie(req, wantsRemember(req)));
    return res.status(201).json({ user: result.user });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.post('/api/auth/login', throttleAuth, async (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    return res.status(400).json({ error: 'Enter your username and password.' });
  }
  try {
    const result = await callRpc('br_login', { p_username: username, p_password: password });
    res.cookie(SESSION_COOKIE, result.token, sessionCookie(req, wantsRemember(req)));
    return res.json({ user: result.user });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = readSessionToken(req);
  try {
    if (token) await callRpc('br_logout', { p_token: token });
  } catch (err) {
    console.error('Logout error:', err?.message || err);
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  return res.json({ ok: true });
});

function requireSession(req, res, next) {
  if (!ACCOUNTS_CONFIGURED) {
    return res.status(503).json({ error: ACCOUNT_ERRORS.ACCOUNTS_NOT_CONFIGURED[1], code: 'ACCOUNTS_NOT_CONFIGURED' });
  }
  if (!readSessionToken(req)) {
    return res.status(401).json({ error: ACCOUNT_ERRORS.UNAUTHENTICATED[1], code: 'UNAUTHENTICATED' });
  }
  next();
}

app.get('/api/data', requireSession, async (req, res) => {
  try {
    const state = await callRpc('br_state', { p_token: readSessionToken(req) });
    return res.json({
      projects: Array.isArray(state?.projects) ? state.projects : [],
      settings: state?.settings && typeof state.settings === 'object' ? state.settings : {},
    });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.post('/api/data/project', requireSession, async (req, res) => {
  const project = req.body?.project;
  if (!project || typeof project !== 'object' || Array.isArray(project)) {
    return res.status(400).json({ error: 'A project object is required.' });
  }
  try {
    await callRpc('br_project_put', { p_token: readSessionToken(req), p_entry: project });
    return res.json({ ok: true });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.delete('/api/data/project/:clientId', requireSession, async (req, res) => {
  try {
    await callRpc('br_project_delete', {
      p_token: readSessionToken(req),
      p_client_id: String(req.params.clientId || '').slice(0, 120),
    });
    return res.json({ ok: true });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.delete('/api/data/projects', requireSession, async (req, res) => {
  try {
    await callRpc('br_projects_clear', { p_token: readSessionToken(req) });
    return res.json({ ok: true });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.post('/api/data/settings', requireSession, async (req, res) => {
  const settings = req.body?.settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return res.status(400).json({ error: 'A settings object is required.' });
  }
  try {
    await callRpc('br_settings_put', { p_token: readSessionToken(req), p_settings: settings });
    return res.json({ ok: true });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

// ---------------------------------------------------------------
// Shareable client review links & approval portal
// A share is an immutable snapshot of the brief at publish time.
// Clients read it through /s/:token without an account, answer the
// open questions and sign off the deliverables checklist.
// ---------------------------------------------------------------

const SHARE_TOKEN_RE = /^[a-f0-9]{32}$/;

function validShareToken(value) {
  return typeof value === 'string' && SHARE_TOKEN_RE.test(value);
}

const shareSubmitAttempts = new Map();
function throttleShareSubmit(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  let record = shareSubmitAttempts.get(key);
  if (!record || now > record.resetAt) record = { count: 0, resetAt: now + windowMs };
  if (record.count >= 60) {
    return res.status(429).json({ error: 'Too many responses submitted. Please wait a few minutes and try again.' });
  }
  record.count += 1;
  shareSubmitAttempts.set(key, record);
  if (shareSubmitAttempts.size > 5000) shareSubmitAttempts.clear();
  next();
}

function cleanShareReview(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const checklist = Array.isArray(src.checklist)
    ? src.checklist.slice(0, 100).map((item) => Boolean(item))
    : [];
  return {
    name: typeof src.name === 'string' ? src.name.trim().slice(0, 80) : '',
    note: typeof src.note === 'string' ? src.note.trim().slice(0, 2000) : '',
    checklist,
    approvedAt: new Date().toISOString(),
  };
}

function cleanShareAnswers(raw, payload) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const questions = Array.isArray(payload?.questions) ? payload.questions : [];
  const answers = {};
  questions.forEach((_question, index) => {
    const value = src[index] ?? src[String(index)];
    if (typeof value === 'string' && value.trim()) {
      answers[index] = value.trim().slice(0, 2000);
    }
  });
  return answers;
}

app.post('/api/share', requireSession, async (req, res) => {
  const clientId = String(req.body?.clientId || '').trim().slice(0, 120);
  const payload = req.body?.payload;
  if (!clientId || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'A project id and brief payload are required.' });
  }
  try {
    const encoded = JSON.stringify(payload);
    if (encoded.length > 600000) {
      return res.status(413).json({ error: 'This brief is too large to share.' });
    }
    const result = await callRpc('br_share_create', {
      p_token: readSessionToken(req),
      p_client_id: clientId,
      p_payload: payload,
    });
    const token = result?.token;
    if (!validShareToken(token)) {
      return res.status(502).json({ error: 'The review link could not be created. Please try again.' });
    }
    return res.json({
      ok: true,
      token,
      url: `${requestOrigin(req)}/s/${token}`,
      createdAt: result?.createdAt || new Date().toISOString(),
    });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.get('/api/shares', requireSession, async (req, res) => {
  try {
    const shares = await callRpc('br_share_list', { p_token: readSessionToken(req) });
    return res.json({ shares: Array.isArray(shares) ? shares : [] });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.get('/api/share/:token', async (req, res) => {
  const token = String(req.params.token || '');
  if (!validShareToken(token)) return res.status(404).json({ error: 'This review link is not valid.' });
  try {
    const share = await callRpc('br_share_get', { p_token: token });
    if (!share) return res.status(404).json({ error: 'This review link has expired or was replaced.' });
    return res.json({ share });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.post('/api/share/:token/submit', throttleShareSubmit, async (req, res) => {
  const token = String(req.params.token || '');
  if (!validShareToken(token)) return res.status(404).json({ error: 'This review link is not valid.' });
  try {
    const share = await callRpc('br_share_get', { p_token: token });
    if (!share) return res.status(404).json({ error: 'This review link has expired or was replaced.' });
    if (share.status === 'approved' && share.review?.approvedAt) {
      return res.status(409).json({ error: 'This scope has already been approved.' });
    }
    const payload = share.payload || {};
    const answers = cleanShareAnswers(req.body?.answers, payload);
    const review = cleanShareReview(req.body?.review);
    const questionCount = Array.isArray(payload.questions) ? payload.questions.length : 0;
    const checklistCount = Array.isArray(payload.checklist) ? payload.checklist.length : 0;
    const answeredCount = Object.keys(answers).length;
    const approvedCount = review.checklist.filter(Boolean).length;
    const approve = Boolean(req.body?.approve);
    if (approve) {
      if (answeredCount < questionCount) {
        return res.status(400).json({ error: 'Please answer every open question before approving.' });
      }
      if (checklistCount && approvedCount < checklistCount) {
        return res.status(400).json({ error: 'Please confirm every deliverable before approving.' });
      }
    } else if (!answeredCount && !review.note) {
      return res.status(400).json({ error: 'Answer a question or leave a note so the team knows what to change.' });
    }
    const result = await callRpc('br_share_submit', {
      p_token: token,
      p_answers: answers,
      p_review: review,
      p_approve: approve,
    });
    if (!result) return res.status(404).json({ error: 'This review link has expired or was replaced.' });
    return res.json({ ok: true, status: result.status, updatedAt: result.updatedAt });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

app.delete('/api/share/:token', requireSession, async (req, res) => {
  const token = String(req.params.token || '');
  if (!validShareToken(token)) return res.status(404).json({ error: 'This review link is not valid.' });
  try {
    await callRpc('br_share_delete', {
      p_token: readSessionToken(req),
      p_share_token: token,
    });
    return res.json({ ok: true });
  } catch (err) {
    return respondAccountError(res, err);
  }
});

// Public review portal. The page reads the token from the URL and
// fetches the snapshot through /api/share/:token.
app.get('/s/:token', (_req, res) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.sendFile(path.join(__dirname, 'public', 'share.html'));
});

const SYSTEM_INSTRUCTION = `You are BriefReady, a principal technical producer and solutions architect who transforms informal, messy, or incomplete client project requests into a comprehensive, realistic, actionable 6-part project brief.

Analyze the user's raw project request thoroughly and return strictly valid JSON matching the schema. Be detailed, specific, and exhaustive—avoid generic filler:
1. domain: A concise, tailored project category (e.g., "Mobile App", "E-Commerce Store", "AI / SaaS App", "UI/UX & Portfolio", "Marketing Website", "Internal Tooling", "API & Backend Platform").
2. clarityPct: An integer from 0 to 100 scoring how clear and actionable the request is across scope, features, timeline, assets, and completion criteria.
3. confirmed: Thorough list of all explicitly stated requirements, platforms, features, integrations, target users, and constraints (never invent or assume unstated facts).
4. unclear: Every ambiguous word, vague phrase, or subjective term formatted strictly as: "\\"<phrase>\\" — <why it needs clarification and what concrete options exist>".
5. missing: 5 to 8+ high-impact missing technical, architecture, authentication, data privacy, integration, timeline, budget, content, testing, or deployment decisions needed before kickoff.
6. quotes: Verbatim sentences or key clauses copied directly from the request.
7. checklist: 6 to 10 concrete, tailored, end-to-end project deliverables (covering discovery, design, core build, integrations, QA/security, and launch) as { "text": string, "done": false }.
8. questions: 6 to 8 specific, polite, high-leverage clarification questions grouped around scope, UX, tech/data, timeline, and budget to send directly to the client.`;

const REVISION_INSTRUCTION = `You are BriefReady, a principal technical producer evaluating a mid-project client follow-up or scope change request against an existing project brief.

Compare the new client update against the existing brief and return strictly valid JSON with:
1. All standard brief fields updated to reflect the revised scope: domain, clarityPct (0-100), confirmed, unclear, missing, quotes, checklist, questions.
2. revisionSummary:
   - addedOrChanged: string[] (newly added or modified requirements)
   - unchanged: string[] (existing scope items that remain intact)
   - scopeCreepFlags: string[] (changes that expand timeline, budget, or architecture beyond original scope)
   - impactNotes: string[] (concise impact notes on delivery, dependencies, or risk)
   - revisedClarityPct: integer (0-100)`;

const BRIEF_PROPERTIES = {
  domain: {
    type: Type.STRING,
    description: 'Tailored project category such as Mobile App, E-Commerce Store, AI / SaaS App, UI/UX & Portfolio.',
  },
  clarityPct: {
    type: Type.INTEGER,
    description: 'Clarity score from 0 to 100 based on scope, features, timeline, assets, and completion criteria.',
  },
  confirmed: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: 'Explicitly stated requirements only—no invented facts.',
  },
  unclear: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: 'Ambiguous words/phrases formatted as "<phrase>" — <why it needs clarification>.',
  },
  missing: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: 'High-impact missing technical, timeline, content, or business decisions.',
  },
  quotes: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: 'Verbatim sentences from the request.',
  },
  checklist: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING },
        done: { type: Type.BOOLEAN },
      },
      required: ['text', 'done'],
    },
    description: 'Tailored project deliverables.',
  },
  questions: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: 'Specific client clarification questions.',
  },
};

const BRIEF_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: BRIEF_PROPERTIES,
  required: ['domain', 'clarityPct', 'confirmed', 'unclear', 'missing', 'quotes', 'checklist', 'questions'],
};

const REVISION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    ...BRIEF_PROPERTIES,
    revisionSummary: {
      type: Type.OBJECT,
      properties: {
        addedOrChanged: { type: Type.ARRAY, items: { type: Type.STRING } },
        unchanged: { type: Type.ARRAY, items: { type: Type.STRING } },
        scopeCreepFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
        impactNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
        revisedClarityPct: { type: Type.INTEGER },
      },
      required: ['addedOrChanged', 'unchanged', 'scopeCreepFlags', 'impactNotes', 'revisedClarityPct'],
    },
  },
  required: [...BRIEF_RESPONSE_SCHEMA.required, 'revisionSummary'],
};

function isPlaceholderKey(value) {
  return /^(your[_-]|sk-or-v1-xxxx|xxx)/i.test(value) || /placeholder|_here$/i.test(value);
}

function getApiConfig() {
  const pickKey = (raw) => {
    const value = raw?.trim() || '';
    return value && !isPlaceholderKey(value) ? value : '';
  };
  const openRouterEnv = pickKey(process.env.OPENROUTER_API_KEY);
  const geminiEnv = pickKey(process.env.GEMINI_API_KEY);

  if (openRouterEnv) {
    return { provider: 'openrouter', apiKey: openRouterEnv };
  }

  if (geminiEnv) {
    if (geminiEnv.startsWith('sk-or-')) {
      return { provider: 'openrouter', apiKey: geminiEnv };
    }
    return { provider: 'gemini', apiKey: geminiEnv };
  }

  return { provider: null, apiKey: '' };
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 60)
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, 2000) : ''))
    .filter(Boolean);
}

function clampPct(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeBrief(raw) {
  const clarity = clampPct(raw?.clarityPct, 0);

  const checklist = Array.isArray(raw?.checklist)
    ? raw.checklist
        .slice(0, 60)
        .map((item) => {
          if (typeof item === 'string') {
            return { text: item.trim().slice(0, 2000), done: false };
          }
          return {
            text: typeof item?.text === 'string' ? item.text.trim().slice(0, 2000) : '',
            done: Boolean(item?.done),
          };
        })
        .filter((item) => item.text.length > 0)
    : [];

  return {
    domain: typeof raw?.domain === 'string' && raw.domain.trim() ? raw.domain.trim() : 'General Project',
    clarityPct: clarity,
    confirmed: normalizeStringArray(raw?.confirmed),
    unclear: normalizeStringArray(raw?.unclear),
    missing: normalizeStringArray(raw?.missing),
    quotes: normalizeStringArray(raw?.quotes),
    checklist,
    questions: normalizeStringArray(raw?.questions),
  };
}

function ensureUsableBrief(brief) {
  const hasContent = ['confirmed', 'unclear', 'missing', 'quotes', 'checklist', 'questions']
    .some((key) => Array.isArray(brief[key]) && brief[key].length > 0);
  if (!hasContent) {
    const err = new Error('Model returned an empty brief.');
    err.status = 502;
    throw err;
  }
  return brief;
}

function normalizeRevisionSummary(raw, fallbackClarity) {
  const src = raw?.revisionSummary || {};
  return {
    addedOrChanged: normalizeStringArray(src.addedOrChanged),
    unchanged: normalizeStringArray(src.unchanged),
    scopeCreepFlags: normalizeStringArray(src.scopeCreepFlags),
    impactNotes: normalizeStringArray(src.impactNotes),
    revisedClarityPct: clampPct(src.revisedClarityPct, fallbackClarity),
  };
}

function extractJsonObject(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    throw new Error('Model returned an empty response.');
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Model returned malformed JSON.');
  }
}

function isTransientError(err) {
  const status = Number(err?.status || err?.code || 0);
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  if (err?.name === 'AbortError') return true;
  const msg = String(err?.message || '');
  return /timeout|timed out|high demand|UNAVAILABLE|rate limit|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg);
}

function isAuthError(err) {
  const status = Number(err?.status || 0);
  const msg = String(err?.message || '');
  return status === 401 || status === 403 || /API key not valid|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED/i.test(msg);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout(promiseFactory, timeoutMs) {
  const controller = new AbortController();
  let timer = null;
  try {
    return await Promise.race([
      promiseFactory(controller.signal),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          const err = new Error(`Request timed out after ${timeoutMs}ms`);
          err.name = 'AbortError';
          err.status = 504;
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildUserPrompt({ rawText, mode, existingBrief, followUpText, projectMeta, preset }) {
  const parts = [];

  if (projectMeta && typeof projectMeta === 'object') {
    const metaLines = [];
    const metaValue = (v) => String(v ?? '').trim().slice(0, 300);
    if (projectMeta.title) metaLines.push(`Project Title: ${metaValue(projectMeta.title)}`);
    if (projectMeta.domainHint) metaLines.push(`Domain Hint: ${metaValue(projectMeta.domainHint)}`);
    if (projectMeta.timelineHint) metaLines.push(`Timeline Hint: ${metaValue(projectMeta.timelineHint)}`);
    if (projectMeta.budgetHint) metaLines.push(`Budget Hint: ${metaValue(projectMeta.budgetHint)}`);
    if (projectMeta.audience) metaLines.push(`Target Audience: ${metaValue(projectMeta.audience)}`);
    if (metaLines.length > 0) {
      parts.push(`Project Context:\n${metaLines.join('\n')}`);
    }
  }

  if (preset && typeof preset === 'object' && preset.label) {
    const deliverables = Array.isArray(preset.deliverables) ? preset.deliverables : [];
    const prompts = Array.isArray(preset.prompts) ? preset.prompts : [];
    parts.push(
      [
        `Platform Type: ${preset.label}`,
        `The user selected the ${preset.label} platform type for this brief. Weave the relevant details below into the analysis: include relevant typical deliverables in "checklist" and relevant ambiguity prompts in "questions" when they fit the request. Never invent client facts — if the request states something that differs from a typical item, follow the request and treat the rest as prompts to confirm.`,
        'Typical deliverables:',
        ...deliverables.map((item) => `- ${item}`),
        'Common ambiguity prompts:',
        ...prompts.map((item) => `- ${item}`),
      ].join('\n')
    );
  }

  if (mode === 'revision') {
    if (existingBrief && typeof existingBrief === 'object') {
      parts.push(`Existing Brief JSON:\n${JSON.stringify(normalizeBrief(existingBrief))}`);
    }
    if (rawText) {
      parts.push(`Original / Base Request:\n${rawText}`);
    }
    if (followUpText) {
      parts.push(`New Client Follow-Up / Scope Change:\n${followUpText}`);
    }
  } else {
    parts.push(rawText);
  }

  return parts.join('\n\n');
}

async function generateBriefWithGemini(ai, model, prompt, isRevision) {
  const systemInstruction = isRevision ? REVISION_INSTRUCTION : SYSTEM_INSTRUCTION;
  const responseSchema = isRevision ? REVISION_RESPONSE_SCHEMA : BRIEF_RESPONSE_SCHEMA;

  const response = await withTimeout(
    (signal) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          abortSignal: signal,
        },
      }),
    ATTEMPT_TIMEOUT_MS
  );

  const text = response?.text;
  if (!text) {
    throw new Error(`Empty response returned by ${model}.`);
  }

  const parsed = extractJsonObject(text);
  const brief = ensureUsableBrief(normalizeBrief(parsed));
  return {
    brief,
    revisionSummary: isRevision ? normalizeRevisionSummary(parsed, brief.clarityPct) : undefined,
  };
}

async function generateBriefWithOpenRouter(apiKey, model, prompt, isRevision) {
  const baseInstr = isRevision ? REVISION_INSTRUCTION : SYSTEM_INSTRUCTION;
  const revisionBlock = isRevision
    ? `,
  "revisionSummary": {
    "addedOrChanged": string[],
    "unchanged": string[],
    "scopeCreepFlags": string[],
    "impactNotes": string[],
    "revisedClarityPct": integer (0-100)
  }`
    : '';

  const schemaPrompt = `${baseInstr}

Return ONLY a single valid JSON object with these exact keys:
{
  "domain": string,
  "clarityPct": integer (0-100),
  "confirmed": string[],
  "unclear": string[],
  "missing": string[],
  "quotes": string[],
  "checklist": [{ "text": string, "done": false }],
  "questions": string[]${revisionBlock}
}`;

  const data = await withTimeout(async (signal) => {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'BriefReady',
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: schemaPrompt },
          { role: 'user', content: prompt },
        ],
      }),
    });

    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(json?.error?.message || `OpenRouter error (${response.status})`);
      err.status = response.status;
      throw err;
    }
    return json;
  }, ATTEMPT_TIMEOUT_MS);

  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error(`Empty response returned by ${model}.`);
  }

  const parsed = extractJsonObject(content);
  const brief = ensureUsableBrief(normalizeBrief(parsed));
  return {
    brief,
    revisionSummary: isRevision ? normalizeRevisionSummary(parsed, brief.clarityPct) : undefined,
  };
}

app.get('/api/health', (_req, res) => {
  const { provider, apiKey } = getApiConfig();
  res.json({
    ok: true,
    hasServerApiKey: Boolean(apiKey),
    provider: provider || 'unconfigured',
    model: provider === 'openrouter' ? OPENROUTER_MODELS[0] : PRIMARY_MODEL,
    accountsConfigured: ACCOUNTS_CONFIGURED,
  });
});

app.post('/api/analyze', async (req, res) => {
  const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
  const followUpText = typeof req.body?.followUpText === 'string' ? req.body.followUpText.trim() : '';
  const mode = req.body?.mode === 'revision' ? 'revision' : 'standard';
  const existingBrief = req.body?.existingBrief || null;
  const projectMeta = req.body?.projectMeta || null;
  const presetKey = typeof req.body?.preset === 'string' && PLATFORM_PRESETS[req.body.preset] ? req.body.preset : '';
  const preset = presetKey ? { key: presetKey, ...PLATFORM_PRESETS[presetKey] } : null;

  if (!rawText && !followUpText) {
    return res.status(400).json({
      error: 'Request body must include a non-empty "rawText" (or "followUpText" for revisions) string.',
    });
  }

  if (rawText.length > MAX_RAW_TEXT_LENGTH) {
    return res.status(400).json({
      error: `"rawText" exceeds the maximum length of ${MAX_RAW_TEXT_LENGTH} characters.`,
    });
  }

  if (followUpText.length > MAX_RAW_TEXT_LENGTH) {
    return res.status(400).json({
      error: `"followUpText" exceeds the maximum length of ${MAX_RAW_TEXT_LENGTH} characters.`,
    });
  }

  const { provider, apiKey } = getApiConfig();
  if (!apiKey) {
    return res.status(500).json({
      error: 'Server API key is not configured.',
    });
  }

  const prompt = buildUserPrompt({ rawText, mode, existingBrief, followUpText, projectMeta, preset });
  const isRevision = mode === 'revision';
  const models = provider === 'openrouter' ? OPENROUTER_MODELS : MODEL_CANDIDATES;
  const ai = provider === 'gemini' ? new GoogleGenAI({ apiKey }) : null;

  const attempts = [];
  let lastError = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    for (let retry = 0; retry < MAX_RETRIES_PER_MODEL; retry++) {
      try {
        const result =
          provider === 'openrouter'
            ? await generateBriefWithOpenRouter(apiKey, model, prompt, isRevision)
            : await generateBriefWithGemini(ai, model, prompt, isRevision);

        attempts.push({ model, attempt: retry + 1, ok: true });
        const rateLimitedAttempts = attempts.some((entry) => Number(entry.status) === 429);
        return res.json({
          brief: result.brief,
          modelUsed: model,
          provider,
          fallbackUsed: mIdx > 0,
          rateLimited: rateLimitedAttempts,
          attempts,
          ...(result.revisionSummary ? { revisionSummary: result.revisionSummary } : {}),
        });
      } catch (err) {
        lastError = err;
        attempts.push({ model, attempt: retry + 1, ok: false, status: Number(err?.status || 0) || 502 });

        if (isAuthError(err)) {
          return res.status(401).json({
            error:
              provider === 'openrouter'
                ? 'Invalid OpenRouter API key. Update GEMINI_API_KEY (or OPENROUTER_API_KEY) in .env and restart the server.'
                : 'Invalid GEMINI_API_KEY. Update GEMINI_API_KEY in .env with an active key and restart the server.',
          });
        }

        if (isTransientError(err) && retry + 1 < MAX_RETRIES_PER_MODEL) {
          const jitter = Math.floor(Math.random() * 250);
          await sleep(450 * (retry + 1) + jitter);
          continue;
        }
        break;
      }
    }
  }

  console.error('All AI models failed:', lastError?.message || lastError);
  const busy = isTransientError(lastError);
  const rateLimited = attempts.some((entry) => Number(entry.status) === 429);
  return res.status(busy ? 503 : 502).json({
    error: rateLimited
      ? 'The AI provider is rate-limiting requests right now. Wait a few seconds and try again — or use the offline demo flow.'
      : busy
        ? 'AI models are temporarily busy or timed out. Please try again in a moment.'
        : 'Failed to analyze project request.',
    rateLimited,
    attempts,
  });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// JSON error responses for malformed bodies etc. (no HTML/stack leaks to API clients)
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, next) => {
  const isJsonParseError = err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err);
  const status = isJsonParseError ? 400 : Number(err?.status) || 500;
  if (status >= 500) console.error('Unhandled server error:', err);
  res.status(status).json({
    error: isJsonParseError
      ? 'Invalid JSON in request body.'
      : status === 413
        ? 'Request body is too large.'
        : status >= 500
          ? 'Internal server error.'
          : 'Request failed.',
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`BriefReady server listening on http://localhost:${PORT}`);
  });
}

export default app;
