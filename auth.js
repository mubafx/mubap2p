import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const credentials = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(10).max(200)
});

router.post('/register', async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Username or password does not meet requirements.' });
  const { username, password } = parsed.data;
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      'INSERT INTO users(username,password_hash) VALUES($1,$2) RETURNING id,username,role,status,created_at',
      [username, hash]
    );
    res.status(201).json({ user: result.rows[0], note: 'Email/phone verification must be enabled before public launch.' });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Username already exists.' });
    throw e;
  }
});

router.post('/login', async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid credentials.' });
  const { username, password } = parsed.data;
  const result = await pool.query('SELECT * FROM users WHERE username=$1', [username]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Incorrect username or password.' });
  }
  if (user.status !== 'active') return res.status(403).json({ error: 'Account access is restricted.' });
  const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, process.env.JWT_SECRET, { expiresIn: '12h' });
  res.cookie('muba_session', token, {
    httpOnly: true, sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: 12 * 60 * 60 * 1000
  });
  res.json({ user: { id: user.id, username: user.username, role: user.role } });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('muba_session');
  res.status(204).end();
});

router.get('/me', requireAuth, async (req, res) => {
  const result = await pool.query('SELECT id,username,role,status,strikes,created_at FROM users WHERE id=$1', [req.user.id]);
  res.json({ user: result.rows[0] });
});
export default router;
