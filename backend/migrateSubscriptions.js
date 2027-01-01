/**
 * One-time idempotent migration:
 * Grants all existing users currently in MongoDB a 6-month active subscription.
 * Skips any user who already has an active subscription expiring later than now + 6 months.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const { addMonthsUtc } = require('./utils/subscription');

(async () => {
  await connectDB();
  try {
    const now = new Date();
    const targetExpiry = addMonthsUtc(now, 6);

    const users = await User.find({}, 'email subscriptionPlan subscriptionExpiresAt').lean();
    let updated = 0;
    let skipped = 0;

    for (const u of users) {
      const existingExpiry = u.subscriptionExpiresAt ? new Date(u.subscriptionExpiresAt) : null;
      if (u.subscriptionPlan === '6m' && existingExpiry && existingExpiry >= targetExpiry) {
        skipped++;
        continue;
      }

      await User.updateOne(
        { _id: u._id },
        {
          $set: {
            subscriptionPlan: '6m',
            subscriptionStartedAt: now,
            subscriptionExpiresAt: targetExpiry,
          },
        }
      );
      updated++;
      console.log(`Granted 6m subscription -> ${u.email} (expires ${targetExpiry.toISOString().slice(0, 10)})`);
    }

    console.log(`\nMigration complete: updated=${updated}, skipped=${skipped}, total=${users.length}`);
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => {
  console.error('Migration error:', err.message);
  process.exit(1);
});
