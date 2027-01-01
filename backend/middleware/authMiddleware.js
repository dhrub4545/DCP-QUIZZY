const User = require('../models/User');
const { verifyToken } = require('../utils/jwt');
const { getSubscriptionState } = require('../utils/subscription');

// Rolling idle timeout (matches authController.js; default 30 min)
const SESSION_IDLE_TIMEOUT_MS = Number(process.env.SESSION_IDLE_TIMEOUT_MS) || 30 * 60 * 1000;
const HEARTBEAT_WRITE_INTERVAL_MS = 2 * 60 * 1000; // Write lastSeen to MongoDB at most once per 2 min
const SESSION_CACHE_TTL_MS = 30 * 1000; // Short per-instance cache to reduce Atlas reads on burst requests
const MAX_CACHE_SIZE = 5000;

const sessionCache = new Map();

function pruneCache(now) {
  if (sessionCache.size < MAX_CACHE_SIZE) return;
  for (const [k, v] of sessionCache.entries()) {
    if (now - v.cachedAt >= SESSION_CACHE_TTL_MS) {
      sessionCache.delete(k);
    }
  }
  while (sessionCache.size >= MAX_CACHE_SIZE) {
    const oldest = sessionCache.keys().next().value;
    if (oldest === undefined) break;
    sessionCache.delete(oldest);
  }
}

function invalidateSessionCache(userId) {
  if (userId) {
    sessionCache.delete(String(userId));
  }
}

async function authMiddleware(req, res, next) {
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

  // Require session ID claim so untracked legacy tokens cannot bypass single-device lock
  if (!decoded.sid) {
    return res.status(401).json({
      success: false,
      code: 'SESSION_UPGRADE_REQUIRED',
      message: 'Your session needs to be refreshed. Please log in again.',
    });
  }

  const userId = String(decoded.id);
  const now = Date.now();
  const cached = sessionCache.get(userId);

  try {
    let activeSid = null;
    let expiresAtMs = 0;
    let lastDbWriteMs = 0;
    let subscription = null;

    if (cached && now - cached.cachedAt < SESSION_CACHE_TTL_MS && cached.sid === decoded.sid && cached.expiresAtMs > now) {
      activeSid = cached.sid;
      expiresAtMs = cached.expiresAtMs;
      lastDbWriteMs = cached.lastDbWriteMs;
      subscription = getSubscriptionState(cached.subFields);
    } else {
      const user = await User.findById(userId)
        .select('activeSessionId activeSessionExpiresAt activeLastSeenAt subscriptionPlan subscriptionStartedAt subscriptionExpiresAt')
        .lean();

      if (!user || !user.activeSessionId || user.activeSessionId !== decoded.sid) {
        sessionCache.delete(userId);
        return res.status(401).json({
          success: false,
          code: 'SESSION_INACTIVE',
          message: 'Your session has ended. Please log in again.',
        });
      }

      expiresAtMs = user.activeSessionExpiresAt ? new Date(user.activeSessionExpiresAt).getTime() : 0;
      if (!expiresAtMs || expiresAtMs <= now) {
        sessionCache.delete(userId);
        return res.status(401).json({
          success: false,
          code: 'SESSION_EXPIRED',
          message: 'Your session expired due to inactivity. Please log in again.',
        });
      }

      activeSid = user.activeSessionId;
      lastDbWriteMs = user.activeLastSeenAt ? new Date(user.activeLastSeenAt).getTime() : 0;
      const subFields = {
        subscriptionPlan: user.subscriptionPlan || 'none',
        subscriptionStartedAt: user.subscriptionStartedAt || null,
        subscriptionExpiresAt: user.subscriptionExpiresAt || null,
      };
      subscription = getSubscriptionState(subFields);

      pruneCache(now);
      sessionCache.set(userId, {
        sid: activeSid,
        expiresAtMs,
        lastDbWriteMs,
        subFields,
        cachedAt: now,
      });
    }

    // Rolling idle TTL extension (throttled to 1 DB write every 2 minutes per active user)
    if (now - lastDbWriteMs >= HEARTBEAT_WRITE_INTERVAL_MS) {
      const nextExpiry = new Date(now + SESSION_IDLE_TIMEOUT_MS);
      User.updateOne(
        { _id: userId, activeSessionId: activeSid },
        { $set: { activeLastSeenAt: new Date(now), activeSessionExpiresAt: nextExpiry } }
      ).catch(() => {});

      const existing = sessionCache.get(userId);
      if (existing && existing.sid === activeSid) {
        existing.lastDbWriteMs = now;
        existing.expiresAtMs = nextExpiry.getTime();
      }
    }

    req.user = decoded;
    req.subscription = subscription;
    return next();
  } catch (err) {
    console.error('[AuthMiddleware] Session check error:', err.message);
    return res.status(503).json({
      success: false,
      message: 'Unable to verify active session. Please try again.',
    });
  }
}

authMiddleware.invalidateSessionCache = invalidateSessionCache;
authMiddleware.SESSION_IDLE_TIMEOUT_MS = SESSION_IDLE_TIMEOUT_MS;

module.exports = authMiddleware;
