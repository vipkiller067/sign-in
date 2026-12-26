# Sign-in

A learning project: sign up, log in and log out with an email and password, built with Express and MongoDB.

I made it to learn how password hashing and session cookies work. It is not meant for production use.

## How it works

- Passwords are hashed with bcrypt before they are saved.
- The session ID is kept in an HTTP-only cookie and replaced at every login.
- The server checks all form input, and a unique index in MongoDB prevents duplicate accounts.
- The session secret, database address and port come from environment variables.

## Run

You need Node.js 20.19 or newer and a running MongoDB server.

```bash
git clone https://github.com/vipkiller067/sign-in.git
cd sign-in/app
npm install
cp .env.example .env
```

Set `SESSION_SECRET` in `.env` to a long random value. This command prints one:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Then start the app and open <http://localhost:3000>:

```bash
npm start
```

| Variable | Required | Default |
| --- | --- | --- |
| `SESSION_SECRET` | Yes | none, and the app will not start without it |
| `MONGODB_URI` | No | `mongodb://127.0.0.1:27017/authdb` |
| `PORT` | No | `3000` |

Setting `NODE_ENV=production` makes the session cookie HTTPS-only.

## Tests

```bash
npm test
```

The tests use an in-memory stand-in for the user model, so they do not need MongoDB.

## Limitations

- Sessions are kept in memory, so restarting the server logs everyone out.
- There is no email verification, password reset or login rate limiting.
- There are no CSRF tokens. The app relies on the cookie's `SameSite=Lax` setting, and logout is a plain link.
- The pages are unstyled HTML.
