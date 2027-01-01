const mongoose = require('mongoose');

const collectionItemSchema = new mongoose.Schema(
  {
    quizId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quiz',
      required: true,
    },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    questionIndex: {
      type: Number,
      default: null,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const collectionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    color: {
      type: String,
      default: '#6366f1',
      trim: true,
    },
    // Lightweight question references ONLY (~100 bytes per MCQ instead of duplicating full questions)
    items: {
      type: [collectionItemSchema],
      default: [],
    },
  },
  { timestamps: true }
);

collectionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Collection', collectionSchema);
