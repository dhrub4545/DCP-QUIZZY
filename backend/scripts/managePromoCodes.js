/**
 * Admin CLI for generating and managing Quizzy subscription promo codes (NEVER exposed over HTTP).
 * Plaintext promo codes are printed ONCE on creation; MongoDB stores only SHA-256 hashes.
 *
 * Usage (from backend/):
 *   node scripts/managePromoCodes.js create --months=3 --count=5 --label="Batch A"
 *   node scripts/managePromoCodes.js create --months=6 --code=QUIZZY6M2027 --label="Launch"
 *   node scripts/managePromoCodes.js list
 *   node scripts/managePromoCodes.js deactivate --id=<promoId>
 *
 * Every promo code is strictly SINGLE-USE (1 redemption total across all users).
 */
require('dotenv').config();
const crypto = require('crypto');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const PromoCode = require('../models/PromoCode');
const { normalizePromoCode, hashPromoCode } = require('../utils/subscription');

function parseArgs(argv) {
  const out = { _: [] };
  for (const arg of argv) {
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq === -1) out[arg.slice(2)] = true;
      else out[arg.slice(2, eq)] = arg.slice(eq + 1);
    } else {
      out._.push(arg);
    }
  }
  return out;
}

function generateCode(months) {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `QZY${months}M-${part()}-${part()}`;
}

(async () => {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'list';

  await connectDB();

  try {
    if (cmd === 'create') {
      const months = Number(args.months);
      if (months !== 3 && months !== 6) {
        throw new Error('--months must be 3 or 6');
      }
      const maxUses = 1; // Strictly single-use only
      const count = args.code ? 1 : Math.min(100, Math.max(1, parseInt(args.count, 10) || 1));
      const label = typeof args.label === 'string' ? args.label.trim() : '';
      const expiresAt = args.expires ? new Date(args.expires) : null;
      if (expiresAt && isNaN(expiresAt.getTime())) {
        throw new Error('--expires must be a valid ISO date (e.g. 2027-12-31)');
      }

      const generated = [];
      for (let i = 0; i < count; i++) {
        const plain = normalizePromoCode(args.code || generateCode(months));
        const codeHash = hashPromoCode(plain);
        const codeHint = `${plain.slice(0, 6)}****${plain.slice(-2)}`;

        const doc = await PromoCode.create({
          codeHash,
          codeHint,
          label,
          durationMonths: months,
          maxUses,
          expiresAt,
        });
        generated.push({ id: String(doc._id), code: plain, months, maxUses, label });
      }

      console.log('\n=== CREATED PROMO CODES (SAVE NOW — NOT STORED IN PLAINTEXT) ===');
      generated.forEach((g) => {
        console.log(`${g.code}  |  ${g.months} months  |  single-use  |  id=${g.id}  ${g.label ? `| ${g.label}` : ''}`);
      });
      console.log('');
    } else if (cmd === 'list') {
      const docs = await PromoCode.find({}).sort({ createdAt: -1 }).lean();
      console.log(`\nTotal promo codes: ${docs.length}`);
      docs.forEach((d) => {
        console.log(
          `id=${d._id} | hint=${d.codeHint} | ${d.durationMonths}m | used=${d.usedCount}/${d.maxUses} | active=${d.isActive} | label=${d.label || '-'}`
        );
      });
      console.log('');
    } else if (cmd === 'deactivate') {
      if (!args.id) throw new Error('--id=<promoId> is required');
      const res = await PromoCode.findByIdAndUpdate(args.id, { $set: { isActive: false } }, { new: true });
      console.log(res ? `Deactivated ${res._id} (${res.codeHint})` : 'Promo code not found.');
    } else {
      console.log('Unknown command. Use: create | list | deactivate');
    }
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
