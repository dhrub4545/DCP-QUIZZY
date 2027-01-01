const mongoose = require('mongoose');
const User = require('../models/User');
const PromoCode = require('../models/PromoCode');
const authMiddleware = require('../middleware/authMiddleware');
const {
  normalizePromoCode,
  hashPromoCode,
  addMonthsUtc,
  getSubscriptionState,
  getFreeQuizId,
} = require('../utils/subscription');

// GET /api/subscription/status - Returns current authenticated user's verified subscription state
const getSubscriptionStatus = async (req, res) => {
  try {
    const userId = req.user?.id;
    const user = await User.findById(userId)
      .select('subscriptionPlan subscriptionStartedAt subscriptionExpiresAt')
      .lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const freeQuizId = await getFreeQuizId();
    const subscription = getSubscriptionState(user);

    return res.status(200).json({
      success: true,
      subscription,
      freeQuizId,
      plans: [
        { id: '3m', name: '3 Months Plan', durationMonths: 3, activation: 'promo_code' },
        { id: '6m', name: '6 Months Plan', durationMonths: 6, activation: 'promo_code' },
      ],
    });
  } catch (err) {
    console.error('[Subscription] Status error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to check subscription status.' });
  }
};

// POST /api/subscription/redeem - Atomically redeem a 3m or 6m promo code (race-proof)
const redeemPromoCode = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const normalized = normalizePromoCode(req.body?.code || '');
    if (!normalized || normalized.length < 6 || normalized.length > 48) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid promo code.',
      });
    }

    const codeHash = hashPromoCode(normalized);
    const now = new Date();
    const userObjId = new mongoose.Types.ObjectId(String(userId));

    // Step 1: Atomic, race-proof claim of the promo code
    const claimed = await PromoCode.findOneAndUpdate(
      {
        codeHash,
        isActive: true,
        $and: [
          { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
          { $expr: { $lt: ['$usedCount', '$maxUses'] } },
        ],
        'redeemedBy.userId': { $ne: userObjId },
      },
      {
        $inc: { usedCount: 1 },
        $push: { redeemedBy: { userId: userObjId, redeemedAt: now } },
      },
      { new: true }
    );

    if (!claimed) {
      // Give a clear message without leaking whether a code exists for others
      const existing = await PromoCode.findOne({ codeHash }, 'isActive usedCount maxUses expiresAt redeemedBy.userId').lean();
      if (existing) {
        if (existing.redeemedBy?.some((r) => String(r.userId) === String(userId))) {
          return res.status(409).json({
            success: false,
            message: 'You have already redeemed this promo code.',
          });
        }
        if (!existing.isActive) {
          return res.status(400).json({
            success: false,
            message: 'This promo code has been deactivated.',
          });
        }
        if (existing.expiresAt && new Date(existing.expiresAt) <= now) {
          return res.status(400).json({
            success: false,
            message: 'This promo code has expired.',
          });
        }
        if (existing.usedCount >= existing.maxUses) {
          return res.status(400).json({
            success: false,
            message: 'This promo code has already reached its usage limit.',
          });
        }
      }
      return res.status(404).json({
        success: false,
        message: 'Invalid promo code. Please check the code and try again.',
      });
    }

    // Step 2: Apply / stack the subscription onto the user document
    const user = await User.findById(userObjId);
    if (!user) {
      // Roll back claim if user vanished unexpectedly
      await PromoCode.updateOne(
        { _id: claimed._id },
        {
          $inc: { usedCount: -1 },
          $pull: { redeemedBy: { userId: userObjId } },
        }
      );
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    const currentExpiry = user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt) : null;
    const isCurrentlyActive = Boolean(
      user.subscriptionPlan && user.subscriptionPlan !== 'none' && currentExpiry && currentExpiry > now
    );

    const startBase = isCurrentlyActive ? currentExpiry : now;
    const durationMonths = Number(claimed.durationMonths) === 6 ? 6 : 3;
    const newPlan = durationMonths === 6 ? '6m' : '3m';
    const nextExpiry = addMonthsUtc(startBase, durationMonths);

    user.subscriptionPlan = isCurrentlyActive && user.subscriptionPlan === '6m' ? '6m' : newPlan;
    if (!isCurrentlyActive || !user.subscriptionStartedAt) {
      user.subscriptionStartedAt = now;
    }
    user.subscriptionExpiresAt = nextExpiry;
    await user.save();

    if (authMiddleware.invalidateSessionCache) {
      authMiddleware.invalidateSessionCache(user._id);
    }

    const subscription = getSubscriptionState(user);

    return res.status(200).json({
      success: true,
      message: isCurrentlyActive
        ? `Promo code applied! Your subscription has been extended by ${durationMonths} months.`
        : `Success! Your ${durationMonths}-month subscription is now active.`,
      durationMonths,
      subscription,
    });
  } catch (err) {
    console.error('[Subscription] Redeem error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to redeem promo code.' });
  }
};

module.exports = {
  getSubscriptionStatus,
  redeemPromoCode,
};
