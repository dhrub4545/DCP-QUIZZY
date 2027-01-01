/**
 * Ultra-fast in-memory per-user usage & anti-scraping guard (0 extra DB queries).
 * Protects against bulk question dumping while allowing normal student usage freely.
 */

const WINDOW_15M = 15 * 60 * 1000;
const WINDOW_1H = 60 * 60 * 1000;
const WINDOW_24H = 24 * 60 * 60 * 1000;

const MAX_API_REQS_PER_15M = parseInt(process.env.USER_API_LIMIT_15M, 10) || 240;
const MAX_FULL_QUIZ_PER_15M = parseInt(process.env.USER_FULL_QUIZ_LIMIT_15M, 10) || 12;
const MAX_FULL_QUIZ_PER_24H = parseInt(process.env.USER_FULL_QUIZ_LIMIT_24H, 10) || 35;
const MAX_QUESTIONS_PER_1H = parseInt(process.env.USER_QUESTION_QUOTA_1H, 10) || 3500;

// Maps userId -> array of timestamps / { t, n }
const apiHits = new Map();
const fullQuizHits = new Map();
const questionHits = new Map();

let lastCleanup = Date.now();
function maybeCleanup() {
  const now = Date.now();
  if (now - lastCleanup < 10 * 60 * 1000) return;
  lastCleanup = now;

  for (const [k, list] of apiHits.entries()) {
    const filtered = list.filter((t) => now - t < WINDOW_15M);
    if (filtered.length === 0) apiHits.delete(k);
    else apiHits.set(k, filtered);
  }
  for (const [k, list] of fullQuizHits.entries()) {
    const filtered = list.filter((t) => now - t < WINDOW_24H);
    if (filtered.length === 0) fullQuizHits.delete(k);
    else fullQuizHits.set(k, filtered);
  }
  for (const [k, list] of questionHits.entries()) {
    const filtered = list.filter((e) => now - e.t < WINDOW_1H);
    if (filtered.length === 0) questionHits.delete(k);
    else questionHits.set(k, filtered);
  }
}

function getRequesterKey(req) {
  return req.user?.id ? `u:${req.user.id}` : `ip:${req.ip || 'unknown'}`;
}

/**
 * Express middleware: per-user request rate limiter (avoids blocking shared college/hostel Wi-Fi IPs).
 */
function userApiLimiter(req, res, next) {
  const url = req.originalUrl || req.path || '';
  if (url === '/health' || url.includes('/api/auth/login') || url.includes('/api/auth/register')) {
    return next();
  }

  maybeCleanup();
  const key = getRequesterKey(req);
  const now = Date.now();
  const recent = (apiHits.get(key) || []).filter((t) => now - t < WINDOW_15M);

  if (recent.length >= MAX_API_REQS_PER_15M) {
    console.warn(`[SECURITY] Per-user API limit exceeded for ${key}`);
    return res.status(429).json({
      success: false,
      message: 'Too many requests for this account. Please wait a few minutes and try again.',
    });
  }

  recent.push(now);
  apiHits.set(key, recent);
  next();
}

/**
 * Checks whether a user may request a full unchunked quiz payload.
 * Returns { allowed: boolean, message?: string }.
 */
function checkAndRecordFullQuizAccess(userId) {
  maybeCleanup();
  const key = `u:${userId || 'unknown'}`;
  const now = Date.now();
  const list = (fullQuizHits.get(key) || []).filter((t) => now - t < WINDOW_24H);
  const last15m = list.filter((t) => now - t < WINDOW_15M);

  if (last15m.length >= MAX_FULL_QUIZ_PER_15M) {
    console.warn(`[SECURITY ALERT] Full-quiz 15m limit exceeded by ${key} (${last15m.length})`);
    return {
      allowed: false,
      message: 'Quiz download limit reached. Please wait a few minutes before opening more full tests.',
    };
  }
  if (list.length >= MAX_FULL_QUIZ_PER_24H) {
    console.warn(`[SECURITY ALERT] Full-quiz 24h limit exceeded by ${key} (${list.length})`);
    return {
      allowed: false,
      message: 'Daily full-quiz limit reached for this account. Please try again tomorrow.',
    };
  }

  list.push(now);
  fullQuizHits.set(key, list);
  return { allowed: true };
}

/**
 * Checks & records total question objects served to a user in the last hour.
 * Stops automated account-level scraping of the full DB.
 */
function checkAndRecordQuestionQuota(userId, questionCount) {
  maybeCleanup();
  const count = Math.max(0, Number(questionCount) || 0);
  if (count === 0) return { allowed: true };

  const key = `u:${userId || 'unknown'}`;
  const now = Date.now();
  const list = (questionHits.get(key) || []).filter((e) => now - e.t < WINDOW_1H);
  const used = list.reduce((sum, e) => sum + e.n, 0);

  if (used + count > MAX_QUESTIONS_PER_1H) {
    console.warn(`[SECURITY ALERT] Hourly question quota exceeded by ${key} (used=${used}, req=${count}, max=${MAX_QUESTIONS_PER_1H})`);
    return {
      allowed: false,
      message: 'Hourly question access limit reached to protect content. Please try again shortly.',
    };
  }

  list.push({ t: now, n: count });
  questionHits.set(key, list);
  return { allowed: true, used: used + count };
}

module.exports = {
  userApiLimiter,
  checkAndRecordFullQuizAccess,
  checkAndRecordQuestionQuota,
};
