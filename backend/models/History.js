const mongoose = require('mongoose');

const QuestionAttemptSchema = new mongoose.Schema({
  // Compact reference fields (used for standard platform quizzes to save ~93% MongoDB storage)
  questionId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  questionNumber: { type: Number, default: undefined },
  optionOrder: { type: [Number], default: undefined },

  // Minimal user attempt fields (always stored)
  userOptionIndex: { type: Number, default: -1 },
  userLetter: { type: String, default: '-' },
  correctAnswerLetter: { type: String, default: 'A' },
  correctOptionIndex: { type: Number, default: 0 },
  isCorrect: { type: Boolean, default: false },

  // Optional snapshot fields (ONLY stored for custom/deleted/unmatched quizzes & legacy attempts)
  questionText: { type: String, default: undefined },
  topic: { type: String, default: undefined },
  options: { type: [String], default: undefined },
  explanation: { type: String, default: undefined },
  questionImage: { type: String, default: undefined },
  questionpic: { type: String, default: undefined },
  image: { type: String, default: undefined },
  cloudanary_link: { type: String, default: undefined },
  cloudinary_link: { type: String, default: undefined },
  explanationPic: { type: String, default: undefined },
  explanationImage: { type: String, default: undefined }
}, { _id: false });

const HistorySchema = new mongoose.Schema({
  userId: { type: String, default: 'guest', index: true },
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
  quizTitle: { type: String, required: true },
  subject: { type: String, default: 'General' },
  score: { type: Number, required: true },
  totalQuestions: { type: Number, required: true },
  correctCount: { type: Number, required: true },
  incorrectCount: { type: Number, required: true },
  accuracyPercentage: { type: Number, required: true },
  timeTakenSeconds: { type: Number, default: 0 },
  questionBreakdown: [QuestionAttemptSchema],
  completedAt: { type: Date, default: Date.now }
});

// Compound index for instant user-specific history sorting & retrieval
HistorySchema.index({ userId: 1, completedAt: -1 });
HistorySchema.index({ completedAt: -1 });

module.exports = mongoose.model('History', HistorySchema);
