const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'your_secret_key',
    resave: false,
    saveUninitialized: true,
}));

mongoose.connect('mongodb://127.0.0.1:27017/authdb', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
}).then(() => console.log("MongoDB Connected"));

app.get('/', (req, res) => {
  res.send('<h1>Welcome to the Auth App!</h1><p><a href="/signup">Go to Signup</a></p>');
});

app.listen(3000, () => {
    console.log('Server running on http://localhost:3000');
});
app.get('/signup', (req, res) => {
    res.send(`
        <form method="POST" action="/signup">
            Email: <input name="email" type="email" /><br/>
            Password: <input name="password" type="password" /><br/>
            <button type="submit">Sign Up</button>
        </form>
    `);
});

app.post('/signup', async (req, res) => {
    const { email, password } = req.body;
    const hashed = await bcrypt.hash(password, 10);
    const existingUser = await User.findOne({ email });

    if (existingUser) return res.send("User already exists");

    await User.create({ email, password: hashed });
    res.redirect('/login');
});
app.get('/login', (req, res) => {
    res.send(`
        <form method="POST" action="/login">
            Email: <input name="email" type="email" /><br/>
            Password: <input name="password" type="password" /><br/>
            <button type="submit">Login</button>
        </form>
    `);
});

app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.send("Invalid email or password");
    }

    req.session.userId = user._id;
    res.redirect('/dashboard');
});
app.get('/dashboard', (req, res) => {
    if (!req.session.userId) return res.redirect('/login');
    res.send(`Welcome user! <a href="/logout">Logout</a>`);
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login');
    });
});

