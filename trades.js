import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
const router = Router();

router.get('/', requireAuth, async (req,res) => {
  const r = await pool.query(
    `SELECT * FROM trades WHERE buyer_id=$1 OR seller_id=$1 ORDER BY created_at DESC LIMIT 100`,
    [req.user.id]
  );
  res.json({ trades: r.rows });
});

// This endpoint creates an order record only. It does NOT lock USDT.
// A production order must be created only after a verified escrow-contract event.
router.post('/', requireAuth, async (req,res) => {
  const parsed = z.object({
    adId: z.number().int().positive(),
    amountEtb: z.number().positive(),
    paymentMethod: z.string().min(2).max(40)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid trade request.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ares = await client.query('SELECT * FROM ads WHERE id=$1 AND active=TRUE FOR UPDATE',[parsed.data.adId]);
    const ad = ares.rows[0];
    if (!ad) { await client.query('ROLLBACK'); return res.status(404).json({ error:'Ad not found.' }); }
    if (Number(parsed.data.amountEtb) < Number(ad.min_etb) || Number(parsed.data.amountEtb) > Number(ad.max_etb)) {
      await client.query('ROLLBACK'); return res.status(400).json({ error:'Amount outside ad limits.' });
    }
    if (!ad.payment_methods.includes(parsed.data.paymentMethod)) {
      await client.query('ROLLBACK'); return res.status(400).json({ error:'Payment method not offered by ad.' });
    }
    if (Number(ad.owner_id) === Number(req.user.id)) {
      await client.query('ROLLBACK'); return res.status(400).json({ error:'You cannot trade with your own ad.' });
    }
    const usdt = Number(parsed.data.amountEtb) / Number(ad.rate_etb);
    if (usdt > Number(ad.available_usdt)) {
      await client.query('ROLLBACK'); return res.status(409).json({ error:'Ad availability is insufficient.' });
    }
    const buyerId = ad.side === 'SELL' ? ad.owner_id : req.user.id;
    const sellerId = ad.side === 'SELL' ? req.user.id : ad.owner_id;
    const updated = await client.query('UPDATE ads SET available_usdt=available_usdt-$1 WHERE id=$2 RETURNING id',[usdt,ad.id]);
    const trade = await client.query(
      `INSERT INTO trades(ad_id,buyer_id,seller_id,amount_usdt,amount_etb,rate_etb,payment_method)
       VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [ad.id,buyerId,sellerId,usdt,parsed.data.amountEtb,ad.rate_etb,parsed.data.paymentMethod]
    );
    await client.query('INSERT INTO audit_events(actor_id,event_type,entity_type,entity_id) VALUES($1,$2,$3,$4)',
      [req.user.id,'TRADE_CREATED','trade',trade.rows[0].id]);
    await client.query('COMMIT');
    res.status(201).json({ trade: trade.rows[0], escrow: 'NOT_LOCKED — testnet escrow integration required' });
  } catch(e) {
    await client.query('ROLLBACK'); throw e;
  } finally { client.release(); }
});

router.post('/:id/messages', requireAuth, async (req,res) => {
  const parsed = z.object({ body:z.string().trim().min(1).max(3000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({error:'Message is invalid.'});
  const access = await pool.query('SELECT id FROM trades WHERE id=$1 AND (buyer_id=$2 OR seller_id=$2)',[req.params.id,req.user.id]);
  if (!access.rowCount) return res.status(404).json({error:'Trade not found.'});
  const r = await pool.query('INSERT INTO trade_messages(trade_id,sender_id,body) VALUES($1,$2,$3) RETURNING *',[req.params.id,req.user.id,parsed.data.body]);
  res.status(201).json({message:r.rows[0]});
});
export default router;
