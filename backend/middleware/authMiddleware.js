const { verifyToken } = require('../utils/jwt');

module.exports = function authMiddleware(req, res, next) {
  const url = req.originalUrl || req.path || '';

  // Allow root health metadata, health check, and login/register without token
  if (
    url === '/' ||
    url === '/health' ||
    url.startsWith('/api/auth/login') ||
    url.startsWith('/api/auth/register')
  ) {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please log in to access Quizzy.',
    });
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);

  if (!decoded || !decoded.id || decoded.id === 'guest') {
    return res.status(401).json({
      success: false,
      message: 'Access denied. Invalid or expired session token.',
    });
  }

  req.user = decoded;
  next();
};
