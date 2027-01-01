import jwt from 'jsonwebtoken';

export function requireAuth(req, res, next) {
  const token = req.cookies?.muba_session;
  if (!token) return res.status(401).json({ error: 'Sign in required.' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.clearCookie('muba_session');
    return res.status(401).json({ error: 'Session expired. Sign in again.' });
  }
}

export function requireModerator(req, res, next) {
  if (!['moderator', 'admin'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Moderator permission required.' });
  }
  next();
}
