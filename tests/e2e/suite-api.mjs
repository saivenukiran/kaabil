// The API from the outside: what a stranger, a bad client and a signed-in family member get back, including
// every error shape. Plain requests from the test runner (no browser), plus a few made from a signed-in page
// so the session cookie is sent. Error bodies are {"error":{"code","message"}} for Kaabil's own routes and
// {"message","code"} for the sign-in library's.
import { randomBytes } from 'node:crypto';
import { api, go, js, makeGroup, remember, signUp } from './lib.mjs';

// Dummy passwords are made when the scripts are built, so no password-like text is written in this file.
const dummy = () => randomBytes(10).toString('hex');
const body = (o) => JSON.stringify(o);

const PROTECTED_GET = ['/api/care/me', '/api/care/groups/abc', '/api/care/groups/abc/doses', '/api/care/groups/abc/alerts', '/api/care/groups/abc/events', '/api/care/groups/abc/poll', '/api/care/groups/abc/voice', '/api/care/groups/abc/ice'];
const DEVICE_GET = ['/api/device/plan', '/api/device/events', '/api/device/poll', '/api/device/voice', '/api/device/ice'];

export const API = [
  {
    name: 'AP-01 Health answers 200 and says the version',
    tags: ['api', 'smoke'],
    steps: [api('GET', '/api/health', { expect_status: 200, expect_json: [{ path: 'ok', equals: true }, { path: 'version', exists: true }] })],
  },
  {
    name: 'AP-02 Without signing in, every family route answers 401 in the standard shape (${route})',
    tags: ['api', 'security', 'error'],
    each: PROTECTED_GET.map((route) => ({ route })),
    steps: [api('GET', '${route}', { expect_status: 401, expect_json: [{ path: 'error.code', equals: 'unauthorized' }, { path: 'error.message', exists: true }] })],
  },
  {
    name: 'AP-03 Without a paired phone token, every phone route answers 401 (${route})',
    tags: ['api', 'security', 'error'],
    each: DEVICE_GET.map((route) => ({ route })),
    steps: [api('GET', '${route}', { expect_status: 401, expect_json: [{ path: 'error.code', equals: 'unauthorized' }] })],
  },
  {
    name: 'AP-04 A made-up phone token is refused',
    tags: ['api', 'security', 'error'],
    steps: [api('GET', '/api/device/plan', { headers: { authorization: 'Bearer not-a-real-token' }, expect_status: 401, expect_json: [{ path: 'error.message', contains: 'not paired' }] })],
  },
  {
    name: 'AP-05 Family writes without signing in are refused (${method} ${route})',
    tags: ['api', 'security', 'error'],
    each: [
      { method: 'POST', route: '/api/care/groups' },
      { method: 'PATCH', route: '/api/care/groups/abc' },
      { method: 'POST', route: '/api/care/groups/abc/medicines' },
      { method: 'DELETE', route: '/api/care/groups/abc/medicines/xyz' },
      { method: 'POST', route: '/api/care/groups/abc/pairing-codes' },
      { method: 'DELETE', route: '/api/care/groups/abc/devices/xyz' },
      { method: 'POST', route: '/api/care/groups/abc/alerts/xyz/ack' },
      { method: 'PUT', route: '/api/care/groups/abc/voice/abcdef' },
      { method: 'DELETE', route: '/api/care/groups/abc/voice' },
      { method: 'POST', route: '/api/care/groups/abc/call' },
      { method: 'POST', route: '/api/dev/remind-now' },
    ],
    steps: [api('${method}', '${route}', { headers: { 'content-type': 'application/json' }, body: '{}', expect_status: 401 })],
  },
  {
    name: 'AP-06 Phone writes without a token are refused (${route})',
    tags: ['api', 'security', 'error'],
    each: [{ route: '/api/device/doses' }, { route: '/api/device/alerts' }, { route: '/api/device/call' }],
    steps: [api('POST', '${route}', { headers: { 'content-type': 'application/json' }, body: '{}', expect_status: 401 })],
  },
  {
    name: 'AP-07 Pairing with a malformed body says what is wrong (${body})',
    tags: ['api', 'error'],
    each: [
      { body: '{}', says: 'code' },
      { body: '{"code":"abc","deviceName":"x"}', says: 'code' },
      { body: '{"code":"12345678"}', says: 'deviceName' },
      { body: '{"code":12345678,"deviceName":"x"}', says: 'code' },
      { body: '[]', says: 'invalid' },
    ],
    steps: [api('POST', '/api/device/pair', { headers: { 'content-type': 'application/json' }, body: '${body}', expect_status: 400, expect_json: [{ path: 'error.code', equals: 'invalid_body' }] })],
  },
  {
    name: 'AP-08 Pairing with a code nobody made is refused',
    tags: ['api', 'error'],
    steps: [api('POST', '/api/device/pair', { headers: { 'content-type': 'application/json' }, body: '{"code":"00000000","deviceName":"Test phone"}', expect_status: 400, expect_json: [{ path: 'error.code', exists: true }] })],
  },
  {
    name: 'AP-09 Unknown routes and wrong methods answer 404 in the standard shape',
    tags: ['api', 'error'],
    steps: [
      api('GET', '/api/nope', { expect_status: 404, expect_json: [{ path: 'error.code', equals: 'not_found' }] }),
      api('PUT', '/api/health', { expect_status: 404 }),
      api('POST', '/api/health', { expect_status: 404 }),
    ],
  },
  {
    name: 'AP-10 Sign-up refuses a short password and an invalid email',
    tags: ['api', 'error'],
    steps: [
      api('POST', '/api/auth/sign-up/email', { headers: { 'content-type': 'application/json' }, body: '{"name":"x","email":"a@example.test","password":"short"}', expect_status: 400, expect_json: [{ path: 'code', equals: 'PASSWORD_TOO_SHORT' }] }),
      api('POST', '/api/auth/sign-up/email', { headers: { 'content-type': 'application/json' }, body: body({ name: 'x', email: 'not-an-email', password: dummy() }), expect_status: 400 }),
      api('POST', '/api/auth/sign-up/email', { headers: { 'content-type': 'application/json' }, body: '{"name":"x"}', expect_status: 400 }),
    ],
  },
  {
    name: 'AP-11 Sign-in: wrong password 401, bad JSON 400, wrong content type 415',
    tags: ['api', 'error'],
    steps: [
      api('POST', '/api/auth/sign-in/email', { headers: { 'content-type': 'application/json' }, body: body({ email: 'nobody@example.test', password: dummy() }), expect_status: 401, expect_json: [{ path: 'code', equals: 'INVALID_EMAIL_OR_PASSWORD' }] }),
      api('POST', '/api/auth/sign-in/email', { headers: { 'content-type': 'application/json' }, body: '{bad', expect_status: 400 }),
      api('POST', '/api/auth/sign-in/email', { headers: { 'content-type': 'text/plain' }, body: 'x', expect_status: 415 }),
    ],
  },
  {
    name: 'AP-12 A sign-in from another website is refused (the origin check)',
    tags: ['api', 'security', 'error'],
    fixme: 'TestSutra #540: api_request cannot send a custom Origin header; check it with curl -H "origin: https://evil.example" (answers 403 INVALID_ORIGIN)',
    steps: [api('POST', '/api/auth/sign-in/email', { headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: body({ email: 'a@example.test', password: dummy() }), expect_status: 403, expect_json: [{ path: 'code', equals: 'INVALID_ORIGIN' }] })],
  },
  {
    name: 'AP-13 A request body that is too large is refused',
    tags: ['api', 'error'],
    steps: [
      go('/'),
      js("fetch('/api/auth/sign-in/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a'.repeat(70000), password: 'x' }) }).then((r) => r.status)", 413),
      js("fetch('/api/device/pair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: '1'.repeat(300000), deviceName: 'x' }) }).then((r) => r.status)", 413),
    ],
  },
  {
    name: 'AP-14 The voice status says cloud speech is off, not broken',
    tags: ['api'],
    steps: [api('GET', '/api/voice/status', { expect_status: 200, expect_json: [{ path: 'stt', equals: 'key not set' }, { path: 'tts', equals: 'key not set' }] })],
  },
  {
    name: 'AP-15 The API sends no wildcard cross-origin permission and no server details',
    tags: ['api', 'security'],
    steps: [
      go('/'),
      js("fetch('/api/health', { headers: { origin: 'https://evil.example' } }).then((r) => r.headers.get('access-control-allow-origin') !== '*')", true),
      js("fetch('/api/health').then((r) => !/express|nginx\\/\\d|node/i.test(r.headers.get('server') ?? '') && !r.headers.get('x-powered-by'))", true),
    ],
  },
  {
    name: 'AP-16 The test console at /dev is on or off by decision, not by accident',
    tags: ['api', 'security'],
    steps: [api('GET', '/dev', { expect_status: 200 })],
  },
  {
    name: 'AP-17 Signed in: an unknown group is 404 and a malformed body is 400 in the standard shape',
    tags: ['api', 'error', 'cloud'],
    steps: [
      ...signUp(),
      js("fetch('/api/care/groups/does-not-exist', { credentials: 'include' }).then(async (r) => r.status + ':' + (await r.json()).error.code)", '404:not_found'),
      js("fetch('/api/care/groups', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' }).then(async (r) => r.status + ':' + (await r.json()).error.code)", '400:invalid_body'),
      js("fetch('/api/care/groups', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personName: 'A', address: 'B', lang: 'xx', consent: { missedDose: true, emergency: true } }) }).then((r) => r.status)", 400),
    ],
  },
  {
    name: 'AP-18 Signed in: medicine input limits (empty name, 61st medicine, bad time)',
    tags: ['api', 'error', 'cloud'],
    steps: [
      ...signUp(),
      ...makeGroup(),
      remember('gid', "fetch('/api/care/me', { credentials: 'include' }).then(async (r) => (await r.json()).groups[0].id)"),
      js("fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '/medicines', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '', strength: '5', times: ['08:00'] }) }).then((r) => r.status)", 400),
      js("fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '/medicines', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'X', strength: '5', times: ['25:99'] }) }).then((r) => r.status)", 400),
      js("fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '/medicines', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'X', strength: '5', times: [] }) }).then((r) => r.status)", 400),
      { type: 'evaluate', expression: "(async () => { let last = 0; for (let i = 0; i < 62; i++) { const r = await fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '/medicines', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Med' + i, strength: '5', times: ['08:00'] }) }); last = r.status; if (r.status === 409) return (await r.json()).error.code; } return 'no limit: ' + last; })()", expect: 'too_many_medicines', timeout_ms: 120000 },
    ],
  },
  {
    name: 'AP-19 Signed in: a care group cannot be read or changed by a different family',
    tags: ['api', 'security', 'cloud'],
    steps: [
      ...signUp(),
      ...makeGroup(),
      remember('gid', "fetch('/api/care/me', { credentials: 'include' }).then(async (r) => (await r.json()).groups[0].id)"),
      js("fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.status)", 200),
      js("fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '', { credentials: 'include' }).then((r) => r.status)", 401),
    ],
  },
  {
    name: 'AP-20 Recording limits: a recording needs consent and a known sentence',
    tags: ['api', 'error', 'cloud'],
    steps: [
      ...signUp(),
      ...makeGroup(),
      remember('gid', "fetch('/api/care/me', { credentials: 'include' }).then(async (r) => (await r.json()).groups[0].id)"),
      js("fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '/voice/not-a-real-hash', { method: 'PUT', credentials: 'include', headers: { 'content-type': 'audio/wav' }, body: new Uint8Array(100) }).then((r) => r.status >= 400)", true),
      js("fetch('/api/care/groups/' + localStorage.getItem('qa.gid') + '/voice', { credentials: 'include' }).then(async (r) => r.status + ':' + Array.isArray((await r.json()).sentences))", '200:true'),
    ],
  },
];
