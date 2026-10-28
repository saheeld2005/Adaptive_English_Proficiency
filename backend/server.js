// Entry point for the LinguaPro API server.
import 'express-async-errors'; // lets async routes throw straight to the error handler
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/auth.js';
import testRoutes from './routes/tests.js';
import questionRoutes from './routes/questions.js';
import statsRoutes from './routes/stats.js';
import learnRoutes from './routes/learn.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// When deployed behind a host's proxy (e.g. Render), this makes req.ip the visitor's
// real IP instead of the proxy's, which the rate limiter below relies on.
app.set('trust proxy', 1);

// In production CLIENT_URL is the deployed frontend, so only it may call the API.
// Locally it is unset and any origin is allowed.
app.use(cors({ origin: process.env.CLIENT_URL || true }));
app.use(express.json());

// Slow down password guessing: at most 20 login / sign-up attempts per IP every 15 minutes.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again in a few minutes' },
});

// Quick check that the server is alive: http://localhost:5000/api/health
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/learn', learnRoutes);
app.use('/api', testRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api', statsRoutes);

// Anything a route threw (including failed database queries) ends up here.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

app.listen(PORT, () => {
  console.log(`API server running on http://localhost:${PORT}`);
});
