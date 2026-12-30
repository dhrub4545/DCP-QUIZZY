const dns = require('dns');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

// Ensure reliable SRV DNS resolution for mongodb+srv on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {
  // Ignore if DNS override is not permitted
}

// Load env vars from backend/.env
dotenv.config({ path: path.join(__dirname, '.env') });

const Quiz = require('./models/Quiz');

/**
 * Inserts Cloudinary optimization parameters (f_auto, q_auto:good, w_800, c_limit)
 * to ensure high-speed mobile delivery and low data footprint.
 */
function optimizeCloudinaryUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!trimmed.includes('cloudinary.com')) return trimmed;
  if (trimmed.includes('/f_auto,')) return trimmed;
  return trimmed.replace('/image/upload/', '/image/upload/f_auto,q_auto:good,w_800,c_limit/');
}

/**
 * Strips leaked answer markers like "(Correct)" from option strings.
 */
function cleanOptionText(opt) {
  if (opt == null) return '';
  return String(opt)
    .replace(/\s*\(\s*correct\s*\)\s*$/i, '')
    .trim();
}

/**
 * Cleans ((pic)) placeholders from questionText and collapses excessive blank lines.
 */
function cleanQuestionText(rawText) {
  if (!rawText) return 'Question text unavailable';
  return String(rawText)
    .replace(/\(\(pic\)\)/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Formats explanation text: replaces first ((pic)) with optimized markdown image
 * if explanation image URL exists, strips extra ((pic)) tags, and falls back safely.
 */
function formatExplanationWithImages(rawExp, cloudUrl) {
  let exp = (rawExp || '').trim();
  const optUrl = optimizeCloudinaryUrl(cloudUrl);

  if (optUrl) {
    if (/\(\(pic\)\)/i.test(exp)) {
      let replaced = false;
      exp = exp.replace(/\(\(pic\)\)/gi, () => {
        if (!replaced) {
          replaced = true;
          return `\n\n![Medical Diagram](${optUrl})\n\n`;
        }
        return '';
      });
    } else if (!exp.includes(optUrl)) {
      exp = exp ? `${exp}\n\n![Medical Diagram](${optUrl})` : `![Medical Diagram](${optUrl})`;
    }
  } else {
    exp = exp.replace(/\(\(pic\)\)/gi, '').trim();
  }

  return exp.replace(/\n{3,}/g, '\n\n').trim() || 'No explanation provided.';
}

async function seedNMCLE2083() {
  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error('MONGO_URI is not defined in backend/.env');
    }

    console.log('Connecting to MongoDB...');
    await mongoose.connect(mongoUri, {
      maxPoolSize: 50,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log(`Connected to MongoDB: ${mongoose.connection.name}\n`);

    const jsonDir = path.resolve(__dirname, '..', 'NMCLE 2083');
    if (!fs.existsSync(jsonDir)) {
      throw new Error(`Directory not found: ${jsonDir}`);
    }

    // Process Set 3 -> Set 2 -> Set 1 so createdAt DESC displays Set I, Set II, Set III in order
    const files = fs.readdirSync(jsonDir)
      .filter(f => f.toLowerCase().endsWith('.json'))
      .sort()
      .reverse();

    if (files.length === 0) {
      throw new Error(`No JSON files found in: ${jsonDir}`);
    }

    console.log(`Found ${files.length} NMCLE 2083 JSON files in: ${jsonDir}\n`);

    const baseTime = Date.now();
    let totalCreated = 0;
    let totalUpdated = 0;
    let totalQuestionsSaved = 0;
    let totalQuestionImages = 0;
    let totalExplanationImages = 0;
    let totalCleanedCorrectTags = 0;

    for (let i = 0; i < files.length; i++) {
      const fileName = files[i];
      const filePath = path.join(jsonDir, fileName);
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));

      const rawQuestions = Array.isArray(parsed) ? parsed : parsed.questions;
      if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
        console.warn(`[SKIP] ${fileName} has no valid questions array.`);
        continue;
      }

      const quizTitle = (parsed.title && String(parsed.title).trim()) ||
        fileName.replace(/\.json$/i, '').replace(/_/g, ' ').trim();
      const quizSubject = 'NMCLE Past Papers';
      const quizDescription = (parsed.description && String(parsed.description).trim()) ||
        `${quizTitle} with ${rawQuestions.length} questions, explanations, and diagrams.`;

      let fileQImgs = 0;
      let fileExpImgs = 0;

      const formattedQuestions = rawQuestions.map((q, idx) => {
        const rawQText = q.questionText ? String(q.questionText) : '';
        const rawExp = q.explanation ? String(q.explanation) : '';

        let rawQPicUrl = q.questionImage || q.questionpic || q.questionPic || q.image || q.question_image || q.question_pic || null;
        let rawExpPicUrl = q.cloudanary_link || q.cloudinary_link || q.explanationPic || q.explanationImage || q.explanation_pic || q.explanation_image || null;

        // If questionText contains ((pic)) and no questionImage is set, while explanation has no ((pic))
        // and holds the image URL, move that image to questionImage (e.g. Set 1 Q146 Forceps diagram).
        if (!rawQPicUrl && /\(\(pic\)\)/i.test(rawQText) && rawExpPicUrl && !/\(\(pic\)\)/i.test(rawExp)) {
          rawQPicUrl = rawExpPicUrl;
          rawExpPicUrl = null;
        }

        const optQPicUrl = optimizeCloudinaryUrl(rawQPicUrl);
        const optExpPicUrl = optimizeCloudinaryUrl(rawExpPicUrl);

        if (optQPicUrl) {
          fileQImgs++;
          totalQuestionImages++;
        }
        if (optExpPicUrl) {
          fileExpImgs++;
          totalExplanationImages++;
        }

        const rawOptions = Array.isArray(q.options) && q.options.length > 0
          ? q.options
          : ['Option A', 'Option B', 'Option C', 'Option D'];

        const options = rawOptions.map(opt => {
          const original = String(opt != null ? opt : '').trim();
          const cleaned = cleanOptionText(original);
          if (cleaned !== original) {
            totalCleanedCorrectTags++;
          }
          return cleaned;
        });

        let correctOptionIndex = typeof q.correctOptionIndex === 'number' ? q.correctOptionIndex : 0;
        if (correctOptionIndex < 0 || correctOptionIndex >= options.length) {
          correctOptionIndex = 0;
        }

        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        const correctAnswerLetter = (q.correctAnswerLetter && String(q.correctAnswerLetter).trim().toUpperCase()) ||
          letters[correctOptionIndex] || 'A';

        return {
          questionNumber: idx + 1,
          topic: (q.topic && String(q.topic).trim()) || quizTitle,
          pageNumber: typeof q.pageNumber === 'number' ? q.pageNumber : null,
          questionText: cleanQuestionText(rawQText),
          options,
          correctOptionIndex,
          correctAnswerLetter,
          explanation: formatExplanationWithImages(rawExp, optExpPicUrl),
          confidence: typeof q.confidence === 'number' ? q.confidence : 1.0,
          questionImage: optQPicUrl,
          questionpic: optQPicUrl,
          image: optQPicUrl,
          cloudanary_link: optExpPicUrl,
          cloudinary_link: optExpPicUrl,
          explanationPic: optExpPicUrl,
          explanationImage: optExpPicUrl
        };
      });

      // Stagger createdAt slightly so Set I is newest, then Set II, then Set III
      const orderedCreatedAt = new Date(baseTime + i * 1000);

      let quiz = await Quiz.findOne({ title: quizTitle });
      let isNew = false;

      if (quiz) {
        quiz.title = quizTitle;
        quiz.subject = quizSubject;
        quiz.folder = null; // Matches all existing NMCLE Past Papers so both live Vercel & APK route to NMCLE Sets
        quiz.description = quizDescription;
        quiz.questions = formattedQuestions;
        quiz.questionCount = formattedQuestions.length;
        quiz.isCustom = false;
        quiz.creator = 'admin';
        quiz.userId = null;
        quiz.createdAt = orderedCreatedAt;
        quiz.updatedAt = new Date();
        totalUpdated++;
      } else {
        quiz = new Quiz({
          title: quizTitle,
          subject: quizSubject,
          folder: null,
          description: quizDescription,
          questions: formattedQuestions,
          questionCount: formattedQuestions.length,
          isCustom: false,
          creator: 'admin',
          userId: null,
          createdAt: orderedCreatedAt,
          updatedAt: new Date()
        });
        isNew = true;
        totalCreated++;
      }

      const saved = await quiz.save();
      totalQuestionsSaved += saved.questionCount;

      console.log(
        `[${i + 1}/${files.length}] ${isNew ? 'Created' : 'Updated'}: "${saved.title}" ` +
        `(${saved.questionCount} Qs, ${saved.topics.length} Topics, ${fileQImgs} Q-imgs, ${fileExpImgs} Exp-imgs) -> ID: ${saved._id}`
      );
    }

    console.log('\n=============================================================');
    console.log('ALL NMCLE 2083 JSON SETS SUCCESSFULLY SAVED TO MONGODB');
    console.log(`   - Quizzes Created       : ${totalCreated}`);
    console.log(`   - Quizzes Updated       : ${totalUpdated}`);
    console.log(`   - Total Questions Saved : ${totalQuestionsSaved}`);
    console.log(`   - Question Images       : ${totalQuestionImages}`);
    console.log(`   - Explanation Images    : ${totalExplanationImages}`);
    console.log(`   - Stripped (Correct)    : ${totalCleanedCorrectTags}`);
    console.log('=============================================================\n');
  } catch (error) {
    console.error('Fatal Error during NMCLE 2083 seeding:', error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

if (require.main === module) {
  seedNMCLE2083();
}

module.exports = { seedNMCLE2083 };
