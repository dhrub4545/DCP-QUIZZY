const express = require('express');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;
const router = express.Router();
const { getSubscriptionStatus, redeemPromoCode } = require('../controllers/subscriptionController');

// Strict anti-brute-force rate limit for promo code redemption (per user OR normalized IP)
const redeemLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?.id ? `promo:${req.user.id}` : `promo:${ipKeyGenerator(req.ip)}`),
  message: {
    success: false,
    message: 'Too many promo code attempts. Please wait 15 minutes before trying again.',
  },
});

router.get('/status', getSubscriptionStatus);
router.post('/redeem', redeemLimiter, redeemPromoCode);

module.exports = router;
