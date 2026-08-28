import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = process.env.PORT || 3000;
const jwtSecret = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'development-only-secret');
const databaseDirectory = process.env.DATA_DIR || path.join(__dirname, 'data');

if (!jwtSecret) throw new Error('JWT_SECRET must be set in production.');

fs.mkdirSync(databaseDirectory, { recursive: true });
const database = new DatabaseSync(path.join(databaseDirectory, 'budget.sqlite'));
database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        income REAL NOT NULL DEFAULT 230,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        cost REAL NOT NULL CHECK (cost >= 0),
        priority INTEGER NOT NULL CHECK (priority BETWEEN 1 AND 3),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
`);

app.use(express.json());
app.use(express.static(__dirname));
app.get('/health', (request, response) => response.json({ status: 'ok' }));

function readCookies(request) {
    return Object.fromEntries((request.headers.cookie || '').split(';').filter(Boolean).map((part) => {
        const separator = part.indexOf('=');
        return [part.slice(0, separator).trim(), decodeURIComponent(part.slice(separator + 1).trim())];
    }));
}

function getUser(request) {
    try {
        const token = readCookies(request).token;
        return token ? jwt.verify(token, jwtSecret) : null;
    } catch {
        return null;
    }
}

function requireUser(request, response, next) {
    const user = getUser(request);
    if (!user) return response.status(401).json({ error: 'Please log in first.' });
    request.user = user;
    next();
}

function setToken(response, userId) {
    const token = jwt.sign({ id: userId }, jwtSecret, { expiresIn: '7d' });
    response.setHeader('Set-Cookie', `token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
}

function userResponse(user) {
    return { id: user.id, email: user.email, income: user.income };
}

app.post('/api/auth/register', async (request, response) => {
    const email = String(request.body.email || '').trim().toLowerCase();
    const password = String(request.body.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
        return response.status(400).json({ error: 'Use a valid email and a password of at least 8 characters.' });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 12);
        const result = database.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, passwordHash);
        setToken(response, Number(result.lastInsertRowid));
        return response.status(201).json({ user: { email, income: 230 } });
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return response.status(409).json({ error: 'That email is already registered.' });
        return response.status(500).json({ error: 'Unable to create the account.' });
    }
});

app.post('/api/auth/login', async (request, response) => {
    const email = String(request.body.email || '').trim().toLowerCase();
    const password = String(request.body.password || '');
    const user = database.prepare('SELECT id, email, income, password_hash FROM users WHERE email = ?').get(email);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return response.status(401).json({ error: 'Email or password is incorrect.' });
    }
    setToken(response, user.id);
    response.json({ user: userResponse(user) });
});

app.post('/api/auth/logout', (request, response) => {
    response.setHeader('Set-Cookie', 'token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    response.status(204).end();
});

app.get('/api/me', requireUser, (request, response) => {
    const user = database.prepare('SELECT id, email, income FROM users WHERE id = ?').get(request.user.id);
    if (!user) return response.status(401).json({ error: 'Account not found.' });
    const items = database.prepare('SELECT id, name, cost, priority FROM items WHERE user_id = ? ORDER BY priority, id').all(user.id);
    response.json({ user: userResponse(user), items });
});

app.put('/api/me/income', requireUser, (request, response) => {
    const income = Number(request.body.income);
    if (!Number.isFinite(income) || income < 0) return response.status(400).json({ error: 'Income must be a non-negative number.' });
    database.prepare('UPDATE users SET income = ? WHERE id = ?').run(income, request.user.id);
    response.json({ income });
});

app.post('/api/items', requireUser, (request, response) => {
    const name = String(request.body.name || '').trim();
    const cost = Number(request.body.cost);
    const priority = Number(request.body.priority);
    if (!name || name.length > 120 || !Number.isFinite(cost) || cost < 0 || !Number.isInteger(priority) || priority < 1 || priority > 3) {
        return response.status(400).json({ error: 'Enter a valid item, cost, and priority.' });
    }
    const result = database.prepare('INSERT INTO items (user_id, name, cost, priority) VALUES (?, ?, ?, ?)').run(request.user.id, name, cost, priority);
    response.status(201).json(database.prepare('SELECT id, name, cost, priority FROM items WHERE id = ?').get(result.lastInsertRowid));
});

app.delete('/api/items/:id', requireUser, (request, response) => {
    const result = database.prepare('DELETE FROM items WHERE id = ? AND user_id = ?').run(Number(request.params.id), request.user.id);
    if (result.changes === 0) return response.status(404).json({ error: 'Item not found.' });
    response.status(204).end();
});

app.listen(port, '0.0.0.0', () => console.log(`Budget planner running on port ${port}`));