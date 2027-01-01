import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/auth.js';
import adRoutes from './routes/ads.js';
import tradeRoutes from './routes/trades.js';
import disputeRoutes from './routes/disputes.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get('/', (req, res) => {
  res.json({ message: 'MubaP2P API is running!' });
});

app.use('/api/auth', authRoutes);
app.use('/api/ads', adRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/disputes', disputeRoutes);

const PORT = process.env.PORT || 10000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`MubaP2P server running on port ${PORT}`);
});
