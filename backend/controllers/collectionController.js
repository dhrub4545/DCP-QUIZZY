const mongoose = require('mongoose');
const Collection = require('../models/Collection');
const Quiz = require('../models/Quiz');
const { watermarkQuestion } = require('../utils/watermark');
const { checkAndRecordQuestionQuota } = require('../middleware/usageGuard');
const { getFreeQuizId, isQuizUnlocked, sendSubscriptionRequired } = require('../utils/subscription');

const MAX_COLLECTIONS_PER_USER = 10;
const MAX_ITEMS_PER_COLLECTION = 500;
const ALLOWED_COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#10b981', '#0ea5e9', '#f59e0b'];

function getUserId(req) {
  return req.user?.id ? String(req.user.id) : null;
}

function isValidObjectId(id) {
  return Boolean(id && mongoose.Types.ObjectId.isValid(String(id)));
}

function matchesItem(existing, quizId, questionId, questionIndex) {
  if (!existing || String(existing.quizId) !== String(quizId)) return false;
  if (questionId && existing.questionId) {
    return String(existing.questionId) === String(questionId);
  }
  if (questionIndex !== null && questionIndex !== undefined && existing.questionIndex !== null && existing.questionIndex !== undefined) {
    return Number(existing.questionIndex) === Number(questionIndex);
  }
  return false;
}

function serializeSummary(col) {
  const items = Array.isArray(col.items) ? col.items : [];
  return {
    _id: col._id,
    id: String(col._id),
    name: col.name,
    color: col.color || '#6366f1',
    itemCount: items.length,
    items: items.map((it) => ({
      quizId: String(it.quizId),
      questionId: it.questionId ? String(it.questionId) : null,
      questionIndex: it.questionIndex !== null && it.questionIndex !== undefined ? Number(it.questionIndex) : null,
    })),
    createdAt: col.createdAt,
    updatedAt: col.updatedAt,
  };
}

// GET /api/collections - List current user's collections (lightweight refs only)
const getCollections = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId || !isValidObjectId(userId)) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const docs = await Collection.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      maxCollections: MAX_COLLECTIONS_PER_USER,
      count: docs.length,
      collections: docs.map(serializeSummary),
    });
  } catch (err) {
    console.error('[Collections] List error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to load collections.' });
  }
};

// POST /api/collections - Create a new collection (max 10 per user)
const createCollection = async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId || !isValidObjectId(userId)) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!rawName) {
      return res.status(400).json({ success: false, message: 'Collection name is required.' });
    }
    if (rawName.length > 60) {
      return res.status(400).json({ success: false, message: 'Collection name must be 60 characters or fewer.' });
    }

    const existingCount = await Collection.countDocuments({ userId });
    if (existingCount >= MAX_COLLECTIONS_PER_USER) {
      return res.status(400).json({
        success: false,
        message: `You have reached the maximum limit of ${MAX_COLLECTIONS_PER_USER} collections. Delete one to create a new collection.`,
      });
    }

    const nameRegex = new RegExp(`^${rawName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const duplicate = await Collection.findOne({ userId, name: nameRegex }).lean();
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'A collection with this name already exists.',
      });
    }

    const requestedColor = typeof req.body?.color === 'string' ? req.body.color.trim() : '';
    const color = ALLOWED_COLORS.includes(requestedColor) ? requestedColor : '#6366f1';

    const created = await Collection.create({
      userId,
      name: rawName,
      color,
      items: [],
    });

    return res.status(201).json({
      success: true,
      collection: serializeSummary(created.toObject()),
      maxCollections: MAX_COLLECTIONS_PER_USER,
    });
  } catch (err) {
    console.error('[Collections] Create error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to create collection.' });
  }
};

// PUT /api/collections/:id - Rename or recolor a collection
const updateCollection = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid collection ID.' });
    }

    const col = await Collection.findOne({ _id: id, userId });
    if (!col) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }

    if (typeof req.body?.name === 'string') {
      const nextName = req.body.name.trim();
      if (!nextName || nextName.length > 60) {
        return res.status(400).json({ success: false, message: 'Collection name must be 1–60 characters.' });
      }
      const nameRegex = new RegExp(`^${nextName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      const dup = await Collection.findOne({ userId, _id: { $ne: col._id }, name: nameRegex }).lean();
      if (dup) {
        return res.status(409).json({ success: false, message: 'Another collection already uses this name.' });
      }
      col.name = nextName;
    }

    if (typeof req.body?.color === 'string' && ALLOWED_COLORS.includes(req.body.color.trim())) {
      col.color = req.body.color.trim();
    }

    await col.save();
    return res.status(200).json({
      success: true,
      collection: serializeSummary(col.toObject()),
    });
  } catch (err) {
    console.error('[Collections] Update error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update collection.' });
  }
};

// DELETE /api/collections/:id - Delete a collection
const deleteCollection = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid collection ID.' });
    }

    const deleted = await Collection.findOneAndDelete({ _id: id, userId });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }

    return res.status(200).json({ success: true, message: 'Collection deleted.' });
  } catch (err) {
    console.error('[Collections] Delete error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to delete collection.' });
  }
};

// POST /api/collections/:id/items - Add a single question reference
const addCollectionItem = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid collection ID.' });
    }

    const quizId = req.body?.quizId ? String(req.body.quizId) : null;
    const questionId = req.body?.questionId && isValidObjectId(req.body.questionId) ? String(req.body.questionId) : null;
    const parsedIndex =
      req.body?.questionIndex !== undefined && req.body?.questionIndex !== null
        ? Number(req.body.questionIndex)
        : null;
    const questionIndex = Number.isInteger(parsedIndex) && parsedIndex >= 0 ? parsedIndex : null;

    if (!isValidObjectId(quizId)) {
      return res.status(400).json({ success: false, message: 'Valid quizId is required to save this question.' });
    }
    if (!questionId && questionIndex === null) {
      return res.status(400).json({ success: false, message: 'questionId or questionIndex is required.' });
    }

    const col = await Collection.findOne({ _id: id, userId });
    if (!col) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }

    const alreadyExists = col.items.some((it) => matchesItem(it, quizId, questionId, questionIndex));
    if (alreadyExists) {
      return res.status(200).json({
        success: true,
        alreadyExists: true,
        collection: serializeSummary(col.toObject()),
      });
    }

    if (col.items.length >= MAX_ITEMS_PER_COLLECTION) {
      return res.status(400).json({
        success: false,
        message: `Collection limit reached (${MAX_ITEMS_PER_COLLECTION} questions max per collection).`,
      });
    }

    // Lightweight existence verification against Quiz
    const quizExists = await Quiz.exists({ _id: quizId });
    if (!quizExists) {
      return res.status(404).json({ success: false, message: 'Source quiz not found.' });
    }

    col.items.push({
      quizId,
      questionId: questionId || null,
      questionIndex,
      addedAt: new Date(),
    });
    await col.save();

    return res.status(201).json({
      success: true,
      added: true,
      collection: serializeSummary(col.toObject()),
    });
  } catch (err) {
    console.error('[Collections] Add item error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to add question to collection.' });
  }
};

// DELETE /api/collections/:id/items - Remove a single question reference
const removeCollectionItem = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid collection ID.' });
    }

    const quizId = req.body?.quizId || req.query?.quizId || null;
    const rawQId = req.body?.questionId || req.query?.questionId || null;
    const questionId = rawQId && isValidObjectId(rawQId) ? String(rawQId) : null;
    const rawIdx = req.body?.questionIndex !== undefined ? req.body.questionIndex : req.query?.questionIndex;
    const parsedIndex = rawIdx !== undefined && rawIdx !== null && rawIdx !== '' ? Number(rawIdx) : null;
    const questionIndex = Number.isInteger(parsedIndex) && parsedIndex >= 0 ? parsedIndex : null;

    if (!isValidObjectId(quizId)) {
      return res.status(400).json({ success: false, message: 'Valid quizId is required.' });
    }

    const col = await Collection.findOne({ _id: id, userId });
    if (!col) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }

    const beforeLen = col.items.length;
    col.items = col.items.filter((it) => !matchesItem(it, quizId, questionId, questionIndex));
    if (col.items.length !== beforeLen) {
      await col.save();
    }

    return res.status(200).json({
      success: true,
      removed: col.items.length !== beforeLen,
      collection: serializeSummary(col.toObject()),
    });
  } catch (err) {
    console.error('[Collections] Remove item error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to remove question from collection.' });
  }
};

// GET /api/collections/:id - Hydrate referenced questions (watermarked, never cached on disk)
const getCollectionById = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid collection ID.' });
    }

    const col = await Collection.findOne({ _id: id, userId }).lean();
    if (!col) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }

    const items = Array.isArray(col.items) ? col.items : [];
    if (items.length === 0) {
      return res.status(200).json({
        success: true,
        collection: serializeSummary(col),
        questions: [],
      });
    }

    const freeQuizId = await getFreeQuizId();
    const accessibleItems = items.filter((it) => isQuizUnlocked(it.quizId, req.subscription, freeQuizId));
    if (accessibleItems.length === 0) {
      return sendSubscriptionRequired(
        res,
        'Saved questions in this collection require an active 3-month or 6-month subscription.'
      );
    }

    const uniqueQuizIds = [...new Set(accessibleItems.map((it) => String(it.quizId)).filter(isValidObjectId))];
    const quizzes = await Quiz.find(
      { _id: { $in: uniqueQuizIds } },
      'title subject questions'
    ).lean();

    const quizMap = new Map();
    for (const qz of quizzes) {
      const byId = new Map();
      if (Array.isArray(qz.questions)) {
        qz.questions.forEach((q, idx) => {
          if (q && q._id) {
            byId.set(String(q._id), { q, idx });
          }
        });
      }
      quizMap.set(String(qz._id), { quiz: qz, byId });
    }

    const hydrated = [];
    for (const it of accessibleItems) {
      const entry = quizMap.get(String(it.quizId));
      if (!entry) continue;

      let matched = null;
      if (it.questionId && entry.byId.has(String(it.questionId))) {
        matched = entry.byId.get(String(it.questionId));
      } else if (
        it.questionIndex !== null &&
        it.questionIndex !== undefined &&
        Array.isArray(entry.quiz.questions) &&
        entry.quiz.questions[it.questionIndex]
      ) {
        matched = { q: entry.quiz.questions[it.questionIndex], idx: Number(it.questionIndex) };
      }

      if (!matched || !matched.q) continue;
      const q = matched.q;
      const outIdx = hydrated.length;

      hydrated.push({
        _id: q._id,
        quizId: String(entry.quiz._id),
        sourceQuizId: String(entry.quiz._id),
        sourceQuestionIndex: matched.idx,
        globalIndex: outIdx,
        questionNumber: outIdx + 1,
        topic: q.topic || entry.quiz.subject || 'General',
        questionText: q.questionText,
        options: q.options || [],
        correctOptionIndex: q.correctOptionIndex,
        correctAnswerLetter: q.correctAnswerLetter || 'A',
        explanation: q.explanation || 'No explanation provided.',
        questionImage: q.questionImage || q.questionpic || q.questionPic || q.image || null,
        explanationPic: q.explanationPic || q.explanationImage || q.cloudanary_link || q.cloudinary_link || null,
        quizTitle: entry.quiz.title,
        quizSubject: entry.quiz.subject || 'General',
      });
    }

    const quota = checkAndRecordQuestionQuota(userId, hydrated.length);
    if (!quota.allowed) {
      return res.status(429).json({ success: false, message: quota.message });
    }

    const watermarked = hydrated.map((q) => watermarkQuestion(q, userId));

    return res.status(200).json({
      success: true,
      collection: serializeSummary(col),
      totalCount: watermarked.length,
      questions: watermarked,
    });
  } catch (err) {
    console.error('[Collections] Hydrate error:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to load collection questions.' });
  }
};

module.exports = {
  MAX_COLLECTIONS_PER_USER,
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addCollectionItem,
  removeCollectionItem,
  getCollectionById,
};
