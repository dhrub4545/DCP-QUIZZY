const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  // Single-active-session lock (blocks concurrent logins from other devices/apps)
  activeSessionId: { type: String, default: null },
  activeDeviceId: { type: String, default: null },
  activeLastSeenAt: { type: Date, default: null },
  activeSessionExpiresAt: { type: Date, default: null },
  // Subscription state (100% backend-enforced; activated via promo code only)
  subscriptionPlan: { type: String, enum: ['none', '3m', '6m'], default: 'none' },
  subscriptionStartedAt: { type: Date, default: null },
  subscriptionExpiresAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('User', UserSchema);
