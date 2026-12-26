const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { normaliseEmail, validateSignup } = require('./validation');

const COOKIE_NAME = 'sid';
const ONE_HOUR = 60 * 60 * 1000;
const DUPLICATE_KEY = 11000;

function page(title, body) {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title></head>
<body><h1>${title}</h1>${body}</body>
</html>`;
}

function form(action, button, passwordHint) {
    return `
        <form method="POST" action="${action}">
            <label>Email: <input name="email" type="email" required /></label><br/>
            <label>Password: <input name="password" type="password" autocomplete="${passwordHint}" required /></label><br/>
            <button type="submit">${button}</button>
        </form>`;
}

function errorPage(message, backTo) {
    return page('Something went wrong', `<p>${message}</p><p><a href="${backTo}">Go back</a></p>`);
}

function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((err) => (err ? reject(err) : resolve()));
    });
}

// The user model is passed in so tests can run without a database.
function createApp({ User, sessionSecret, isProduction = false }) {
    const app = express();
    app.disable('x-powered-by');
    // Secure cookies need this when HTTPS is handled by a proxy in front of the app.
    if (isProduction) app.set('trust proxy', 1);

    app.use(express.urlencoded({ extended: false, limit: '10kb' }));
    app.use(session({
        name: COOKIE_NAME,
        secret: sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: ONE_HOUR },
    }));

    app.get('/', (req, res) => {
        res.send(page('Welcome to the Auth App!', '<p><a href="/signup">Sign up</a> or <a href="/login">log in</a></p>'));
    });

    app.get('/signup', (req, res) => {
        res.send(page('Sign up', form('/signup', 'Sign Up', 'new-password')));
    });

    app.post('/signup', async (req, res) => {
        const { password } = req.body ?? {};
        const email = normaliseEmail(req.body?.email);

        const problem = validateSignup({ email, password });
        if (problem) return res.status(400).send(errorPage(problem, '/signup'));

        const alreadyExists = () => res.status(409).send(errorPage('User already exists.', '/signup'));
        if (await User.findOne({ email })) return alreadyExists();

        try {
            await User.create({ email, password: await bcrypt.hash(password, 10) });
        } catch (err) {
            // Two sign-ups can pass the check above at once. The unique index stops the second.
            if (err.code === DUPLICATE_KEY) return alreadyExists();
            throw err;
        }
        res.redirect('/login');
    });

    app.get('/login', (req, res) => {
        res.send(page('Log in', form('/login', 'Login', 'current-password')));
    });

    app.post('/login', async (req, res) => {
        const { password } = req.body ?? {};
        const email = normaliseEmail(req.body?.email);
        if (!email || typeof password !== 'string' || !password) {
            return res.status(400).send(errorPage('Enter your email and password.', '/login'));
        }

        const user = await User.findOne({ email });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).send(errorPage('Invalid email or password.', '/login'));
        }

        // A new session ID on login prevents session fixation.
        await regenerateSession(req);
        req.session.userId = String(user._id);
        res.redirect('/dashboard');
    });

    app.get('/dashboard', (req, res) => {
        if (!req.session.userId) return res.redirect('/login');
        res.send(page('Dashboard', '<p>Welcome user! <a href="/logout">Logout</a></p>'));
    });

    app.get('/logout', (req, res, next) => {
        req.session.destroy((err) => {
            if (err) return next(err);
            res.clearCookie(COOKIE_NAME);
            res.redirect('/login');
        });
    });

    // Express 5 sends errors from async routes here.
    app.use((err, req, res, next) => {
        if (res.headersSent) return next(err);
        const isClientError = err.status >= 400 && err.status < 500;
        if (!isClientError) console.error(err);
        res.status(isClientError ? err.status : 500)
            .send(errorPage(isClientError ? 'Bad request.' : 'Please try again later.', '/'));
    });

    return app;
}

module.exports = { createApp };
