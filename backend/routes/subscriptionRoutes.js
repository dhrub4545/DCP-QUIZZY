const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { getSubscriptionStatus, redeemPromoCode } = require('../controllers/subscriptionController');

// Strict anti-brute-force rate limit for promo code redemption (per user OR IP)
const redeemLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `promo:${req.user?.id || req.ip}`,
  message: {
    success: false,
    message: 'Too many promo code attempts. Please wait 15 minutes before trying again.',
  },
});

router.get('/status', getSubscriptionStatus);
router.post('/redeem', redeemLimiter, redeemPromoCode);

module.exports = router;
