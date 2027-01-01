import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
const router = Router();

router.get('/', async (req, res) => {
  const side = String(req.query.side || '').toUpperCase();
  if (side && !['BUY','SELL'].includes(side)) return res.status(400).json({ error: 'side must be BUY or SELL' });
  const args = [];
  let where = 'active=TRUE';
  if (side) { args.push(side); where += ` AND side=$${args.length}`; }
  const result = await pool.query(
    `SELECT a.id,a.side,a.rate_etb,a.available_usdt,a.min_etb,a.max_etb,a.payment_methods,a.created_at,u.username
     FROM ads a JOIN users u ON u.id=a.owner_id WHERE ${where} ORDER BY a.rate_etb ASC LIMIT 100`, args
  );
  res.json({ ads: result.rows });
});

router.post('/', requireAuth, async (req, res) => {
  const schema = z.object({
    side: z.enum(['BUY','SELL']),
    rateEtb: z.number().positive(),
    availableUsdt: z.number().positive(),
    minEtb: z.number().positive(),
    maxEtb: z.number().positive(),
    paymentMethods: z.array(z.string().min(2).max(40)).min(1).max(8)
  }).refine(x => x.maxEtb >= x.minEtb);
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid ad fields.' });
  const a = parsed.data;
  const result = await pool.query(
    `INSERT INTO ads(owner_id,side,rate_etb,available_usdt,min_etb,max_etb,payment_methods)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [req.user.id,a.side,a.rateEtb,a.availableUsdt,a.minEtb,a.maxEtb,a.paymentMethods]
  );
  res.status(201).json({ ad: result.rows[0] });
});
export default router;
