import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth, requireModerator } from '../middleware/auth.js';
const router = Router();

router.post('/', requireAuth, async (req,res) => {
  const p = z.object({ tradeId:z.number().int().positive(), reason:z.enum(['SELLER_NOT_RELEASED','PAYMENT_NOT_RECEIVED','OTHER']), details:z.string().trim().min(10).max(4000), evidenceUrl:z.string().url().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({error:'Invalid dispute details.'});
  const c=await pool.connect();
  try {
    await c.query('BEGIN');
    const tr=await c.query('SELECT * FROM trades WHERE id=$1 FOR UPDATE',[p.data.tradeId]);
    const t=tr.rows[0];
    if(!t || ![Number(t.buyer_id),Number(t.seller_id)].includes(Number(req.user.id))) { await c.query('ROLLBACK'); return res.status(404).json({error:'Trade not found.'}); }
    if(!['AWAITING_PAYMENT','PAID'].includes(t.status)) { await c.query('ROLLBACK'); return res.status(409).json({error:'Trade cannot be disputed in its current state.'}); }
    const d=await c.query(`INSERT INTO disputes(trade_id,opened_by,reason,details,evidence_url) VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [t.id,req.user.id,p.data.reason,p.data.details,p.data.evidenceUrl||null]);
    await c.query("UPDATE trades SET status='DISPUTED',updated_at=NOW() WHERE id=$1",[t.id]);
    await c.query('INSERT INTO audit_events(actor_id,event_type,entity_type,entity_id) VALUES($1,$2,$3,$4)',[req.user.id,'DISPUTE_OPENED','trade',t.id]);
    await c.query('COMMIT');
    res.status(201).json({dispute:d, escrow:'Existing escrow must remain locked by the on-chain contract.'});
  } catch(e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
});

router.get('/queue', requireAuth, requireModerator, async (_req,res) => {
  const r=await pool.query(`SELECT d.*,t.amount_usdt,t.amount_etb,t.buyer_id,t.seller_id
    FROM disputes d JOIN trades t ON t.id=d.trade_id WHERE d.status IN ('OPEN','UNDER_REVIEW') ORDER BY d.created_at`);
  res.json({disputes:r.rows});
});

// Deliberately does not release/refund crypto. Moderator decision must be executed
// through the audited escrow contract and then reconciled with its confirmed event.
router.post('/:id/decision', requireAuth, requireModerator, async (req,res) => {
  const p=z.object({decision:z.enum(['BUYER','SELLER']),note:z.string().trim().min(10).max(4000),txHash:z.string().regex(/^0x[0-9a-fA-F]{64}$/)}).safeParse(req.body);
  if(!p.success) return res.status(400).json({error:'Decision, written reason and confirmed chain transaction hash are required.'});
  const r=await pool.query(`UPDATE disputes SET status='RESOLVED',decision=$1,moderator_id=$2,moderator_note=$3,resolved_at=NOW()
    WHERE id=$4 AND status IN ('OPEN','UNDER_REVIEW') RETURNING *`,
    [p.data.decision,req.user.id,p.data.note,req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:'Open dispute not found.'});
  await pool.query('INSERT INTO audit_events(actor_id,event_type,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [req.user.id,'DISPUTE_DECISION_RECORDED','dispute',r.rows[0].id,JSON.stringify({decision:p.data.decision,txHash:p.data.txHash})]);
  res.json({dispute:r.rows[0],note:'Decision recorded. Verify the escrow contract event independently before changing trade status.'});
});
export default router;
