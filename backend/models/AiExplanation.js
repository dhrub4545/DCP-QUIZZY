const mongoose = require('mongoose');

const AiExplanationSchema = new mongoose.Schema({
  cacheKey: { type: String, required: true, unique: true, index: true },
  questionId: { type: String, default: null, index: true },
  quizId: { type: String, default: null, index: true },
  questionText: { type: String, required: true },
  correctAnswerLetter: { type: String, default: 'A', trim: true, uppercase: true },
  aiExplanation: { type: String, required: true },
  modelUsed: { type: String, default: 'gemini-flash-lite-latest' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('AiExplanation', AiExplanationSchema);
