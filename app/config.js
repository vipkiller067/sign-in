function loadConfig(env) {
    if (!env.SESSION_SECRET) {
        throw new Error('SESSION_SECRET is not set. Copy .env.example to .env and add a long random value.');
    }

    const port = Number(env.PORT || 3000);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw new Error('PORT must be a whole number between 0 and 65535.');
    }

    return {
        sessionSecret: env.SESSION_SECRET,
        mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/authdb',
        port,
        isProduction: env.NODE_ENV === 'production',
    };
}

module.exports = { loadConfig };
