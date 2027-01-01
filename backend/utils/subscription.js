const crypto = require('crypto');
const Quiz = require('../models/Quiz');

const FREE_QUIZ_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedFreeQuizId = null;
let cachedFreeQuizAt = 0;

function normalizePromoCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function hashPromoCode(raw) {
  const normalized = normalizePromoCode(raw);
  const pepper = process.env.PROMO_CODE_PEPPER || process.env.JWT_SECRET_KEY || process.env.JWT_SECRET || 'quizzy-promo';
  return crypto
    .createHash('sha256')
    .update(`${normalized}::${pepper}`)
    .digest('hex');
}

function addMonthsUtc(baseDate, months) {
  const d = new Date(baseDate.getTime());
  const targetDay = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // Handle month-end rollover (e.g., Aug 31 + 6m -> Feb 28)
  if (d.getUTCDate() !== targetDay) {
    d.setUTCDate(0);
  }
  return d;
}

function getSubscriptionState(user) {
  const now = Date.now();
  const plan = user?.subscriptionPlan || 'none';
  const startedAt = user?.subscriptionStartedAt ? new Date(user.subscriptionStartedAt) : null;
  const expiresAt = user?.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt) : null;
  const expiresMs = expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt.getTime() : 0;

  const isActive = Boolean(plan !== 'none' && expiresMs > now);
  const daysRemaining = isActive ? Math.max(1, Math.ceil((expiresMs - now) / (24 * 60 * 60 * 1000))) : 0;

  return {
    isActive,
    plan: isActive ? plan : 'none',
    label:
      isActive && plan === '6m'
        ? '6 Months Plan'
        : isActive && plan === '3m'
        ? '3 Months Plan'
        : 'Free Plan',
    startedAt: startedAt && !isNaN(startedAt.getTime()) ? startedAt.toISOString() : null,
    expiresAt: expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null,
    daysRemaining,
  };
}

/**
 * Returns the single quiz ID unlocked for free (non-subscribed) users.
 * Deterministic: prefers a quiz explicitly flagged `isFree: true`, otherwise earliest standard quiz.
 */
async function getFreeQuizId() {
  const now = Date.now();
  if (cachedFreeQuizId && now - cachedFreeQuizAt < FREE_QUIZ_CACHE_TTL_MS) {
    return cachedFreeQuizId;
  }

  let freeQuiz = await Quiz.findOne({ isFree: true }, '_id').lean();
  if (!freeQuiz) {
    freeQuiz = await Quiz.findOne({ isCustom: { $ne: true } }, '_id')
      .sort({ createdAt: 1 })
      .lean();
  }
  if (!freeQuiz) {
    freeQuiz = await Quiz.findOne({}, '_id').sort({ createdAt: 1 }).lean();
  }

  cachedFreeQuizId = freeQuiz ? String(freeQuiz._id) : null;
  cachedFreeQuizAt = now;
  return cachedFreeQuizId;
}

function invalidateFreeQuizCache() {
  cachedFreeQuizId = null;
  cachedFreeQuizAt = 0;
}

function isQuizUnlocked(quizId, subscriptionState, freeQuizId) {
  if (subscriptionState?.isActive) return true;
  if (!freeQuizId || !quizId) return false;
  return String(quizId) === String(freeQuizId);
}

function sendSubscriptionRequired(res, message) {
  return res.status(403).json({
    success: false,
    code: 'SUBSCRIPTION_REQUIRED',
    message:
      message ||
      'This content is locked. Activate a 3-month or 6-month subscription using a promo code to unlock all quizzes & study materials.',
  });
}

module.exports = {
  normalizePromoCode,
  hashPromoCode,
  addMonthsUtc,
  getSubscriptionState,
  getFreeQuizId,
  invalidateFreeQuizCache,
  isQuizUnlocked,
  sendSubscriptionRequired,
};
