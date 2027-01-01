import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pool } from './db.js';
import authRoutes from './routes/auth.js';
import adRoutes from './routes/ads.js';
import tradeRoutes from './routes/trades.js';
import disputeRoutes from './routes/disputes.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters.');
}
const app=express();
app.disable('x-powered-by');
app.use(helmet({contentSecurityPolicy:false}));
app.use(cors({origin:process.env.FRONTEND_ORIGIN,credentials:true}));
app.use(express.json({limit:'100kb'}));
app.use(cookieParser());
app.use('/api',rateLimit({windowMs:60_000,limit:120,standardHeaders:true,legacyHeaders:false}));
app.use('/api/auth',rateLimit({windowMs:15*60_000,limit:15,standardHeaders:true,legacyHeaders:false}),authRoutes);
app.use('/api/ads',adRoutes);
app.use('/api/trades',tradeRoutes);
app.use('/api/disputes',disputeRoutes);
app.get('/api/health',async(_req,res)=>{
  try { await pool.query('SELECT 1'); res.json({ok:true,service:'MubaP2P API',mode:'starter — escrow not enabled'}); }
  catch { res.status(503).json({ok:false}); }
});
app.use(express.static('public'));
app.use((err,_req,res,_next)=>{
  console.error(err);
  res.status(500).json({error:'Internal server error.'});
});
const port=Number(process.env.PORT||8080);
app.listen(port,()=>console.log(`MubaP2P listening on ${port}`));
