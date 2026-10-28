// Sign up / log in / current user.
import express from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { createToken, requireLogin } from '../auth.js';

const router = express.Router();

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.length > 0) {
    return res.status(400).json({ error: 'That email is already registered' });
  }

  // Never store the plain password - hash it first.
  const hashed = await bcrypt.hash(password, 10);
  const [user] = await query(
    'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email, role',
    [name, email, hashed]
  );

  res.status(201).json({ token: createToken(user), user });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  const [user] = await query('SELECT * FROM users WHERE email = $1', [email]);
  if (!user) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  const passwordMatches = await bcrypt.compare(password, user.password);
  if (!passwordMatches) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  res.json({ token: createToken(safeUser), user: safeUser });
});

router.get('/me', requireLogin, async (req, res) => {
  const [user] = await query(
    'SELECT id, name, email, role FROM users WHERE id = $1',
    [req.user.id]
  );
  res.json(user);
});

export default router;
