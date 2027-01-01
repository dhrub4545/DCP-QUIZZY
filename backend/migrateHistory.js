const dns = require('dns');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {
  // Ignore if DNS override is not allowed
}

dotenv.config({ path: path.join(__dirname, '.env') });

const History = require('./models/History');
const Quiz = require('./models/Quiz');
const { compactQuestionBreakdown, hydrateHistoryAttempt } = require('./controllers/historyController');

async function migrateExistingHistories() {
  const isDryRun = process.argv.includes('--dry-run');

  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) throw new Error('MONGO_URI is not defined in backend/.env');

    await mongoose.connect(mongoUri);
    console.log(`Connected to MongoDB: ${mongoose.connection.name}${isDryRun ? ' [DRY RUN]' : ''}\n`);

    const db = mongoose.connection.db;
    const beforeStats = await db.command({ collStats: 'histories' });
    console.log('BEFORE histories stats:', {
      count: beforeStats.count,
      logicalSizeMB: +(beforeStats.size / (1024 * 1024)).toFixed(2),
      storageSizeMB: +(beforeStats.storageSize / (1024 * 1024)).toFixed(2),
      avgObjBytes: Math.round(beforeStats.avgObjSize || 0),
    });

    const histories = await History.find({}).lean();
    const quizCache = new Map();

    let totalBeforeBytes = 0;
    let totalAfterBytes = 0;
    let updatedDocs = 0;
    let skippedCustomOrMissing = 0;
    let totalCompactedQuestions = 0;
    let totalShuffledPreserved = 0;
    let sampleHydrateCheckId = null;

    for (const h of histories) {
      const beforeBytes = Buffer.byteLength(JSON.stringify(h));
      totalBeforeBytes += beforeBytes;

      const breakdown = Array.isArray(h.questionBreakdown) ? h.questionBreakdown : [];
      const hasFullSnapshots = breakdown.some((item) => item && item.questionText);
      if (!hasFullSnapshots) {
        totalAfterBytes += beforeBytes;
        continue;
      }

      const quizKey = String(h.quizId || '');
      let quizDoc = quizCache.get(quizKey);
      if (quizDoc === undefined) {
        quizDoc = mongoose.Types.ObjectId.isValid(quizKey)
          ? await Quiz.findById(quizKey, 'isCustom questions._id questions.questionNumber questions.questionText questions.options questions.correctOptionIndex questions.correctAnswerLetter').lean()
          : null;
        quizCache.set(quizKey, quizDoc);
      }

      // Preserve custom & deleted quiz histories untouched so user review never loses data
      if (!quizDoc || quizDoc.isCustom) {
        skippedCustomOrMissing++;
        totalAfterBytes += beforeBytes;
        continue;
      }

      const { items: compacted, compactedCount } = compactQuestionBreakdown(quizDoc, breakdown);
      const shuffledCount = compacted.filter((x) => Array.isArray(x.optionOrder) && x.optionOrder.length > 0).length;
      totalCompactedQuestions += compactedCount;
      totalShuffledPreserved += shuffledCount;

      const projectedDoc = { ...h, questionBreakdown: compacted };
      const afterBytes = Buffer.byteLength(JSON.stringify(projectedDoc));
      totalAfterBytes += afterBytes;

      if (compactedCount > 0) {
        updatedDocs++;
        if (!sampleHydrateCheckId || shuffledCount > 0) {
          sampleHydrateCheckId = h._id;
        }
        if (!isDryRun) {
          await History.updateOne({ _id: h._id }, { $set: { questionBreakdown: compacted } });
        }
        console.log(
          `  [${isDryRun ? 'DRY' : 'OK'}] ${h.quizTitle} (${breakdown.length} Qs, ${shuffledCount} shuffled): ` +
          `${(beforeBytes / 1024).toFixed(1)} KB -> ${(afterBytes / 1024).toFixed(1)} KB ` +
          `(${(((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(1)}% saved)`
        );
      }
    }

    const totalSavedPct = totalBeforeBytes > 0
      ? (((totalBeforeBytes - totalAfterBytes) / totalBeforeBytes) * 100).toFixed(1)
      : '0.0';

    console.log('\n=============================================================');
    console.log(`MIGRATION SUMMARY${isDryRun ? ' (DRY RUN)' : ''}:`);
    console.log(`  - Histories Compacted       : ${updatedDocs}`);
    console.log(`  - Custom/Missing Preserved  : ${skippedCustomOrMissing}`);
    console.log(`  - Questions Referenced      : ${totalCompactedQuestions} (${totalShuffledPreserved} with shuffled optionOrder)`);
    console.log(`  - Total JSON Size Before    : ${(totalBeforeBytes / (1024 * 1024)).toFixed(2)} MB`);
    console.log(`  - Total JSON Size After     : ${(totalAfterBytes / (1024 * 1024)).toFixed(2)} MB`);
    console.log(`  - Total Size Reduction      : ${totalSavedPct}%`);
    console.log('=============================================================\n');

    if (!isDryRun && sampleHydrateCheckId) {
      const compactedDoc = await History.findById(sampleHydrateCheckId).lean();
      const hydratedDoc = await hydrateHistoryAttempt(compactedDoc);
      const allValid = hydratedDoc.questionBreakdown.every(
        (q) => q.questionText && Array.isArray(q.options) && q.options.length >= 2
      );
      console.log(`Hydration verification for ${sampleHydrateCheckId}: ${allValid ? 'PASSED' : 'FAILED'} (${hydratedDoc.questionBreakdown.length} Qs)`);
    }

    if (!isDryRun) {
      const afterStats = await db.command({ collStats: 'histories' });
      console.log('AFTER histories stats:', {
        count: afterStats.count,
        logicalSizeMB: +(afterStats.size / (1024 * 1024)).toFixed(2),
        storageSizeMB: +(afterStats.storageSize / (1024 * 1024)).toFixed(2),
        avgObjBytes: Math.round(afterStats.avgObjSize || 0),
      });
    }
  } catch (err) {
    console.error('Migration error:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

migrateExistingHistories();
