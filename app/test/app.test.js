const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { createApp } = require('../app');
const { loadConfig } = require('../config');

const EMAIL = 'student@example.com';
const PASSWORD = 'correct horse';

let users, User, server, base;

async function listen(options = {}) {
    const app = createApp({ User, sessionSecret: 'test-secret', ...options });
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
}

beforeEach(async () => {
    users = [];
    User = {
        findOne: async ({ email }) => users.find((u) => u.email === email) ?? null,
        create: async (doc) => { users.push({ _id: `id-${users.length + 1}`, ...doc }); },
    };
    await listen();
});

afterEach(() => {
    server.close();
    server.closeAllConnections();
});

function send(path, { body, cookie, headers } = {}) {
    return fetch(base + path, {
        method: body ? 'POST' : 'GET',
        body: body && new URLSearchParams(body),
        headers: { ...(cookie && { cookie }), ...headers },
        redirect: 'manual',
    });
}

const cookieFrom = (res) => res.headers.get('set-cookie')?.split(';')[0];
const signup = (email = EMAIL, password = PASSWORD) => send('/signup', { body: { email, password } });
const login = (options) => send('/login', { body: { email: EMAIL, password: PASSWORD }, ...options });

test('config fails clearly without a session secret', () => {
    assert.throws(() => loadConfig({}), /SESSION_SECRET is not set/);
});

test('config rejects an invalid port', () => {
    assert.throws(() => loadConfig({ SESSION_SECRET: 'x', PORT: 'abc' }), /PORT/);
});

test('visitors who are not logged in get no session cookie', async () => {
    assert.equal((await send('/')).headers.get('set-cookie'), null);
});

test('signup stores a normalised email and a hashed password', async () => {
    const res = await signup('  Student@Example.com ');
    assert.equal(res.headers.get('location'), '/login');
    assert.equal(users[0].email, EMAIL);
    assert.notEqual(users[0].password, PASSWORD);
    assert.ok(await bcrypt.compare(PASSWORD, users[0].password));
});

test('signup rejects invalid input', async () => {
    const bad = [
        { email: 'not-an-email', password: PASSWORD },
        { email: EMAIL, password: 'short' },
        { email: EMAIL, password: 'x'.repeat(73) },
        { email: EMAIL },
        { 'email[$ne]': 'x', password: PASSWORD },
    ];
    for (const body of bad) {
        assert.equal((await send('/signup', { body })).status, 400, JSON.stringify(body));
    }
    assert.equal(users.length, 0);
});

test('signup rejects an email that is already registered', async () => {
    await signup();
    assert.equal((await signup(EMAIL.toUpperCase())).status, 409);
    assert.equal(users.length, 1);
});

test('signup handles a duplicate caught only by the database', async () => {
    User.create = async () => { throw Object.assign(new Error('E11000'), { code: 11000 }); };
    assert.equal((await signup()).status, 409);
});

test('database errors return 500 without leaking details', async (t) => {
    t.mock.method(console, 'error', () => {});
    User.findOne = async () => { throw new Error('db-host-details'); };
    for (const res of [await signup(), await login()]) {
        assert.equal(res.status, 500);
        assert.doesNotMatch(await res.text(), /db-host-details/);
    }
});

test('login opens the dashboard and sets safe cookie flags', async () => {
    await signup();
    const res = await login();
    assert.equal(res.headers.get('location'), '/dashboard');
    assert.match(res.headers.get('set-cookie'), /HttpOnly/);
    assert.match(res.headers.get('set-cookie'), /SameSite=Lax/);
    assert.equal((await send('/dashboard', { cookie: cookieFrom(res) })).status, 200);
});

test('session cookies are Secure in production', async () => {
    server.close();
    server.closeAllConnections();
    await listen({ isProduction: true });
    await signup();
    const res = await login({ headers: { 'x-forwarded-proto': 'https' } });
    assert.match(res.headers.get('set-cookie'), /Secure/);
});

test('login replaces an existing session ID', async () => {
    await signup();
    const oldCookie = cookieFrom(await login());
    const newCookie = cookieFrom(await login({ cookie: oldCookie }));
    assert.ok(newCookie);
    assert.notEqual(newCookie, oldCookie);
    assert.equal((await send('/dashboard', { cookie: oldCookie })).headers.get('location'), '/login');
});

test('a wrong password and an unknown email get the same response', async () => {
    await signup();
    const wrong = await send('/login', { body: { email: EMAIL, password: 'wrong password' } });
    const unknown = await send('/login', { body: { email: 'nobody@example.com', password: PASSWORD } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(await wrong.text(), await unknown.text());
});

test('the dashboard needs a login, and logout ends the session', async () => {
    assert.equal((await send('/dashboard')).headers.get('location'), '/login');
    await signup();
    const cookie = cookieFrom(await login());
    await send('/logout', { cookie });
    assert.equal((await send('/dashboard', { cookie })).headers.get('location'), '/login');
});
