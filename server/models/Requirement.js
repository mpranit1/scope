const mongoose = require('mongoose');

const REQUIREMENT_CATEGORIES = ['Functional', 'Non-functional', 'Technical', 'Business', 'UI/UX'];
const REQUIREMENT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const REQUIREMENT_STATUSES = [
  'Draft',
  'Pending Approval',
  'Approved',
  'Modified',
  'Removed',
  'Rejected'
];

const requirementSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    requirementCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    title: {
      type: String,
      required: [true, 'Requirement title is required'],
      trim: true,
      maxlength: 200
    },
    description: {
      type: String,
      required: [true, 'Requirement description is required'],
      trim: true,
      maxlength: 4000
    },
    category: {
      type: String,
      enum: REQUIREMENT_CATEGORIES,
      default: 'Functional'
    },
    priority: {
      type: String,
      enum: REQUIREMENT_PRIORITIES,
      default: 'Medium'
    },
    estimatedEffort: {
      type: Number,
      required: [true, 'Estimated effort (hours) is required'],
      min: 0
    },
    acceptanceCriteria: {
      type: [String],
      default: []
    },
    assignedDeveloper: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    version: {
      type: Number,
      default: 1,
      min: 1
    },
    status: {
      type: String,
      enum: REQUIREMENT_STATUSES,
      default: 'Draft'
    },
    isBaselineItem: {
      type: Boolean,
      default: false
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: true }
  }
);

requirementSchema.index({ projectId: 1, requirementCode: 1 }, { unique: true });
requirementSchema.index({ projectId: 1, status: 1 });

module.exports = {
  Requirement: mongoose.model('Requirement', requirementSchema),
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_PRIORITIES,
  REQUIREMENT_STATUSES
};
