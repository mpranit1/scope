const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    changeRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChangeRequest',
      default: null,
      index: true
    },
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      default: null
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    message: {
      type: String,
      required: [true, 'Comment message is required'],
      trim: true,
      maxlength: 2500
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

commentSchema.index({ projectId: 1, createdAt: -1 });

module.exports = {
  Comment: mongoose.model('Comment', commentSchema)
};
