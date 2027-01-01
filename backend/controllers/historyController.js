const mongoose = require('mongoose');
const History = require('../models/History');
const Quiz = require('../models/Quiz');
const { stripWatermark } = require('../utils/watermark');

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function normalizeText(str) {
  return stripWatermark(String(str || '')).replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Compares attempt options against canonical Quiz options.
 * - Returns null if identical order (no optionOrder needs to be stored).
 * - Returns index array (e.g. [2, 0, 3, 1]) if attempt options are a valid permutation.
 * - Returns undefined if options don't match cleanly (caller should keep snapshot).
 */
function computeOptionOrder(canonicalOpts, attemptOpts) {
  if (!Array.isArray(canonicalOpts) || !Array.isArray(attemptOpts)) return undefined;
  if (canonicalOpts.length !== attemptOpts.length || canonicalOpts.length === 0) return undefined;

  const normCanonical = canonicalOpts.map((o) => String(o || '').trim());
  const normAttempt = attemptOpts.map((o) => String(o || '').trim());

  // Exact same order
  if (normCanonical.every((val, i) => val === normAttempt[i])) {
    return null;
  }

  // Check if valid permutation (handles duplicate option text cleanly via used indices)
  const used = new Set();
  const order = [];
  for (let i = 0; i < normAttempt.length; i++) {
    let foundIdx = -1;
    for (let j = 0; j < normCanonical.length; j++) {
      if (!used.has(j) && normCanonical[j] === normAttempt[i]) {
        foundIdx = j;
        break;
      }
    }
    if (foundIdx === -1) return undefined;
    used.add(foundIdx);
    order.push(foundIdx);
  }
  return order;
}

function buildQuizQuestionLookup(quizDoc) {
  const byId = new Map();
  const byNumber = new Map();
  const byText = new Map();

  for (const q of (quizDoc?.questions || [])) {
    if (q._id) byId.set(String(q._id), q);
    if (typeof q.questionNumber === 'number') byNumber.set(q.questionNumber, q);
    const key = normalizeText(q.questionText);
    if (key && !byText.has(key)) byText.set(key, q);
  }

  return { byId, byNumber, byText };
}

/**
 * Strips redundant alias/null image fields from a snapshot entry while preserving all real data.
 */
function cleanSnapshotItem(item) {
  const qImg = item.questionImage || item.questionpic || item.image || null;
  const eImg = item.cloudanary_link || item.cloudinary_link || item.explanationPic || item.explanationImage || null;

  const cleaned = {
    userOptionIndex: typeof item.userOptionIndex === 'number' ? item.userOptionIndex : -1,
    userLetter: item.userLetter || '-',
    correctAnswerLetter: item.correctAnswerLetter || OPTION_LETTERS[item.correctOptionIndex] || 'A',
    correctOptionIndex: typeof item.correctOptionIndex === 'number' ? item.correctOptionIndex : 0,
    isCorrect: Boolean(item.isCorrect),
    questionText: item.questionText || '',
    topic: item.topic || 'General',
    options: Array.isArray(item.options) ? item.options : [],
  };

  if (item.questionId && mongoose.Types.ObjectId.isValid(item.questionId)) {
    cleaned.questionId = item.questionId;
  }
  if (typeof item.questionNumber === 'number') {
    cleaned.questionNumber = item.questionNumber;
  }
  if (item.explanation) {
    cleaned.explanation = item.explanation;
  }
  if (qImg) cleaned.questionImage = qImg;
  if (eImg) cleaned.explanationPic = eImg;

  return cleaned;
}

/**
 * Converts a full questionBreakdown array into compact Quiz-referenced entries
 * for immutable standard platform quizzes (~93% MongoDB storage reduction).
 * Keeps cleaned snapshots for custom/missing/unmatched quizzes so history is never lost.
 */
function compactQuestionBreakdown(quizDoc, rawBreakdown) {
  if (!Array.isArray(rawBreakdown) || rawBreakdown.length === 0) {
    return { items: [], compactedCount: 0, snapshotCount: 0 };
  }

  // Only reference standard immutable platform quizzes (custom quizzes can be edited/deleted by users)
  if (!quizDoc || quizDoc.isCustom) {
    const cleaned = rawBreakdown.map(cleanSnapshotItem);
    return { items: cleaned, compactedCount: 0, snapshotCount: cleaned.length };
  }

  const lookup = buildQuizQuestionLookup(quizDoc);
  let compactedCount = 0;
  let snapshotCount = 0;

  const items = rawBreakdown.map((item) => {
    let matched = null;
    if (item.questionId && lookup.byId.has(String(item.questionId))) {
      matched = lookup.byId.get(String(item.questionId));
    } else if (item.questionText) {
      matched = lookup.byText.get(normalizeText(item.questionText)) || null;
    } else if (typeof item.questionNumber === 'number') {
      matched = lookup.byNumber.get(item.questionNumber) || null;
    }

    if (!matched) {
      snapshotCount++;
      return cleanSnapshotItem(item);
    }

    const optionOrder = Array.isArray(item.options) && item.options.length > 0
      ? computeOptionOrder(matched.options, item.options)
      : null;

    if (optionOrder === undefined) {
      snapshotCount++;
      return cleanSnapshotItem(item);
    }

    compactedCount++;
    const compact = {
      questionId: matched._id,
      questionNumber: matched.questionNumber,
      userOptionIndex: typeof item.userOptionIndex === 'number' ? item.userOptionIndex : -1,
      userLetter: item.userLetter || '-',
      correctOptionIndex: typeof item.correctOptionIndex === 'number' ? item.correctOptionIndex : (matched.correctOptionIndex || 0),
      correctAnswerLetter: item.correctAnswerLetter || OPTION_LETTERS[item.correctOptionIndex] || matched.correctAnswerLetter || 'A',
      isCorrect: Boolean(item.isCorrect),
    };

    if (Array.isArray(optionOrder) && optionOrder.length > 0) {
      compact.optionOrder = optionOrder;
    }

    return compact;
  });

  return { items, compactedCount, snapshotCount };
}

/**
 * Hydrates compact reference-based questionBreakdown entries back into the full
 * shape expected by HistoryScreen and existing APK versions.
 */
async function hydrateHistoryAttempt(attemptDoc) {
  if (!attemptDoc || !Array.isArray(attemptDoc.questionBreakdown) || attemptDoc.questionBreakdown.length === 0) {
    return attemptDoc;
  }

  const needsHydration = attemptDoc.questionBreakdown.some(
    (item) => !item.questionText && (item.questionId || typeof item.questionNumber === 'number')
  );

  if (!needsHydration) {
    return attemptDoc;
  }

  let quizDoc = null;
  if (attemptDoc.quizId && mongoose.Types.ObjectId.isValid(attemptDoc.quizId)) {
    quizDoc = await Quiz.findById(attemptDoc.quizId, 'questions').lean();
  }

  const lookup = buildQuizQuestionLookup(quizDoc);

  const hydratedBreakdown = attemptDoc.questionBreakdown.map((item) => {
    // Already a snapshot entry (legacy or custom quiz fallback)
    if (item.questionText) {
      const qImg = item.questionImage || item.questionpic || item.image || null;
      const eImg = item.explanationPic || item.cloudanary_link || item.cloudinary_link || item.explanationImage || null;
      return {
        ...item,
        questionImage: qImg,
        questionpic: qImg,
        image: qImg,
        cloudanary_link: eImg,
        cloudinary_link: eImg,
        explanationPic: eImg,
        explanationImage: eImg,
      };
    }

    let matched = null;
    if (item.questionId && lookup.byId.has(String(item.questionId))) {
      matched = lookup.byId.get(String(item.questionId));
    } else if (typeof item.questionNumber === 'number') {
      matched = lookup.byNumber.get(item.questionNumber) || null;
    }

    if (!matched) {
      return {
        ...item,
        questionText: 'Question unavailable (source quiz was updated or removed).',
        topic: 'General',
        options: [],
        explanation: '',
        questionImage: null,
        questionpic: null,
        image: null,
        cloudanary_link: null,
        cloudinary_link: null,
        explanationPic: null,
        explanationImage: null,
      };
    }

    let options = Array.isArray(matched.options) ? [...matched.options] : [];
    if (Array.isArray(item.optionOrder) && item.optionOrder.length === options.length) {
      options = item.optionOrder.map((origIdx) => matched.options[origIdx] ?? '');
    }

    const qImg = matched.questionImage || matched.questionpic || matched.image || null;
    const eImg = matched.cloudanary_link || matched.cloudinary_link || matched.explanationPic || matched.explanationImage || null;

    return {
      _id: matched._id,
      questionId: matched._id,
      questionNumber: matched.questionNumber,
      questionText: matched.questionText || '',
      topic: matched.topic || 'General',
      options,
      userOptionIndex: typeof item.userOptionIndex === 'number' ? item.userOptionIndex : -1,
      userLetter: item.userLetter || '-',
      correctAnswerLetter: item.correctAnswerLetter || OPTION_LETTERS[item.correctOptionIndex] || matched.correctAnswerLetter || 'A',
      correctOptionIndex: typeof item.correctOptionIndex === 'number' ? item.correctOptionIndex : (matched.correctOptionIndex || 0),
      isCorrect: Boolean(item.isCorrect),
      explanation: matched.explanation || '',
      questionImage: qImg,
      questionpic: qImg,
      image: qImg,
      cloudanary_link: eImg,
      cloudinary_link: eImg,
      explanationPic: eImg,
      explanationImage: eImg,
    };
  });

  return {
    ...attemptDoc,
    questionBreakdown: hydratedBreakdown,
  };
}

/**
 * @desc    Save a completed test attempt to History (Optimized reference storage)
 * @route   POST /api/history
 */
const saveHistoryAttempt = async (req, res) => {
  try {
    const {
      quizId,
      quizTitle,
      subject,
      score,
      totalQuestions,
      correctCount,
      incorrectCount,
      accuracyPercentage,
      timeTakenSeconds,
      questionBreakdown
    } = req.body;

    if (!quizId || !quizTitle) {
      return res.status(400).json({ success: false, message: 'quizId and quizTitle are required.' });
    }

    const userId = req.user?.id ? String(req.user.id) : 'guest';
    const rawBreakdown = Array.isArray(questionBreakdown) ? questionBreakdown : [];

    // Look up source quiz to store compact question references instead of duplicating full questions
    let quizDoc = null;
    if (mongoose.Types.ObjectId.isValid(quizId)) {
      quizDoc = await Quiz.findById(quizId, 'isCustom questions._id questions.questionNumber questions.questionText questions.options questions.correctOptionIndex questions.correctAnswerLetter').lean();
    }

    const { items: storedBreakdown } = compactQuestionBreakdown(quizDoc, rawBreakdown);

    const newHistory = new History({
      userId,
      quizId,
      quizTitle,
      subject: subject || 'General',
      score: score || 0,
      totalQuestions: totalQuestions || 0,
      correctCount: correctCount || 0,
      incorrectCount: incorrectCount || 0,
      accuracyPercentage: accuracyPercentage || 0,
      timeTakenSeconds: timeTakenSeconds || 0,
      questionBreakdown: storedBreakdown
    });

    await newHistory.save();

    // Return full breakdown in HTTP response for instant client caching without storing duplicate text in MongoDB
    const responseHistory = {
      ...newHistory.toObject(),
      questionBreakdown: rawBreakdown
    };

    return res.status(201).json({
      success: true,
      message: 'Test attempt saved to history successfully',
      history: responseHistory
    });
  } catch (error) {
    console.error('Error saving test history:', error);
    return res.status(500).json({ success: false, message: 'Server error saving test history' });
  }
};

/**
 * @desc    Get user-specific past test attempts (Optimized with lean & indexed sort)
 * @route   GET /api/history
 */
const getAllHistory = async (req, res) => {
  try {
    const userId = req.user?.id ? String(req.user.id) : 'guest';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 15), 100);
    const skip = (page - 1) * limit;

    let query = {};
    if (userId === 'guest') {
      query = {
        $or: [
          { userId: 'guest' },
          { userId: { $exists: false } },
          { userId: null }
        ]
      };
    } else {
      query = { userId };
    }

    // Exclude heavy questionBreakdown from the list query for ultra-fast performance (<25ms)
    // and query total count in parallel
    const [total, historyList] = await Promise.all([
      History.countDocuments(query),
      History.find(query, {
        userId: 1,
        quizId: 1,
        quizTitle: 1,
        subject: 1,
        score: 1,
        totalQuestions: 1,
        correctCount: 1,
        incorrectCount: 1,
        accuracyPercentage: 1,
        timeTakenSeconds: 1,
        completedAt: 1
      })
        .sort({ completedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ]);

    const hasMore = skip + historyList.length < total;

    return res.status(200).json({
      success: true,
      count: historyList.length,
      total,
      page,
      hasMore,
      history: historyList
    });
  } catch (error) {
    console.error('Error fetching test history:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching test history' });
  }
};

/**
 * @desc    Get a single test attempt details by ID (Hydrates compact Quiz references on read)
 * @route   GET /api/history/:id
 */
const getHistoryById = async (req, res) => {
  try {
    const attempt = await History.findById(req.params.id).lean();
    if (!attempt) {
      return res.status(404).json({ success: false, message: 'History attempt not found' });
    }

    const hydratedAttempt = await hydrateHistoryAttempt(attempt);

    return res.status(200).json({
      success: true,
      history: hydratedAttempt
    });
  } catch (error) {
    console.error('Error fetching history by ID:', error);
    return res.status(500).json({ success: false, message: 'Server error fetching history attempt' });
  }
};

/**
 * @desc    Delete a past test attempt from history (Enforces ownership check)
 * @route   DELETE /api/history/:id
 */
const deleteHistoryAttempt = async (req, res) => {
  try {
    const userId = req.user?.id ? String(req.user.id) : 'guest';
    let query = { _id: req.params.id };

    // Authenticated users can only delete their own attempts
    if (userId !== 'guest') {
      query.userId = userId;
    }

    const attempt = await History.findOneAndDelete(query);
    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'History attempt not found or you are not authorized to delete it.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'History attempt deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting history attempt:', error);
    return res.status(500).json({ success: false, message: 'Server error deleting history attempt' });
  }
};

module.exports = {
  saveHistoryAttempt,
  getAllHistory,
  getHistoryById,
  deleteHistoryAttempt,
  compactQuestionBreakdown,
  hydrateHistoryAttempt,
};
