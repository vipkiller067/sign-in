const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { createApp } = require('./app');
const { loadConfig } = require('./config');
const User = require('./models/User');

async function start() {
    const envFile = path.join(__dirname, '.env');
    if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
    const config = loadConfig(process.env);

    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
    await User.init(); // make sure the unique email index exists
    console.log('MongoDB connected');

    const server = createApp({ User, ...config }).listen(config.port, (err) => {
        if (err) return fail(err);
        console.log(`Server running on http://localhost:${server.address().port}`);
    });
}

function fail(err) {
    console.error(`Could not start: ${err.message}`);
    process.exit(1);
}

start().catch(fail);
