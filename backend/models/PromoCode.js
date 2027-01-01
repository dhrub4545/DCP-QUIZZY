const mongoose = require('mongoose');

const redemptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    redeemedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const PromoCodeSchema = new mongoose.Schema(
  {
    // SHA-256 hash of normalized uppercase promo code (plaintext codes are NEVER stored in DB)
    codeHash: { type: String, required: true, unique: true, index: true },
    // Non-sensitive label/hint for admin reference (e.g. "QZY-6M-****")
    codeHint: { type: String, default: '' },
    label: { type: String, default: '', trim: true, maxlength: 100 },
    durationMonths: { type: Number, enum: [3, 6], required: true },
    // Strictly single-use: every promo code can only be redeemed ONCE across all users
    maxUses: { type: Number, default: 1, min: 1, max: 1 },
    usedCount: { type: Number, default: 0, min: 0, max: 1 },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
    redeemedBy: { type: [redemptionSchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PromoCode', PromoCodeSchema);
