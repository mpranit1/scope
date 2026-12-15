const mongoose = require('mongoose');

const CHANGE_TYPES = [
  'New Feature Addition',
  'Requirement Expansion',
  'Requirement Modification',
  'Requirement Removal',
  'Deadline Extension',
  'Budget Expansion'
];

const IMPACT_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

const CHANGE_STATUSES = [
  'Submitted',
  'Under Review',
  'Impact Analysis',
  'Approved',
  'Rejected',
  'Implemented'
];

const attachmentSchema = new mongoose.Schema(
  {
    originalName: String,
    filename: String,
    mimeType: String,
    size: Number,
    url: String,
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const changeRequestSchema = new mongoose.Schema(
  {
    changeCode: {
      type: String,
      trim: true,
      uppercase: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      default: null
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    title: {
      type: String,
      required: [true, 'Change request title is required'],
      trim: true,
      maxlength: 200
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: 4000
    },
    reason: {
      type: String,
      required: [true, 'Reason for change is required'],
      trim: true,
      maxlength: 2000
    },
    justification: {
      type: String,
      required: [true, 'Business justification is required'],
      trim: true,
      maxlength: 2000
    },
    expectedOutcome: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium'
    },
    requestedCompletionDate: {
      type: Date,
      default: null
    },
    attachments: {
      type: [attachmentSchema],
      default: []
    },
    changeType: {
      type: String,
      enum: CHANGE_TYPES,
      required: true
    },
    proposedRequirementData: {
      title: String,
      description: String,
      category: String,
      priority: String,
      acceptanceCriteria: [String]
    },
    originalEstimatedEffort: {
      type: Number,
      default: 0,
      min: 0
    },
    estimatedEffort: {
      type: Number,
      default: 0,
      min: 0
    },
    additionalEffort: {
      type: Number,
      default: 0
    },
    estimatedCost: {
      type: Number,
      default: 0
    },
    requestedBudgetIncrease: {
      type: Number,
      default: 0
    },
    impactLevel: {
      type: String,
      enum: IMPACT_LEVELS,
      default: 'Low'
    },
    impactAnalysis: {
      time: {
        originalEffort: Number,
        newEstimatedEffort: Number,
        additionalEffort: Number,
        estimatedDelayDays: Number,
        originalDeadline: Date,
        revisedCompletionDate: Date
      },
      cost: {
        originalBudget: Number,
        hourlyRate: Number,
        additionalEstimatedCost: Number,
        revisedEstimatedBudget: Number
      },
      resources: {
        activeDeveloperCount: Number,
        additionalDevelopersRecommended: Number,
        existingOpenTaskHours: Number,
        availableCapacityHoursPerWeek: Number,
        parallelizableFactor: Number,
        affectedModules: [String],
        dependentTasksCount: Number
      },
      warnings: [String],
      explanation: String,
      dataSufficient: { type: Boolean, default: true },
      analyzedAt: Date
    },
    status: {
      type: String,
      enum: CHANGE_STATUSES,
      default: 'Submitted'
    },
    developerEstimateBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    developerEstimateNotes: {
      type: String,
      default: ''
    },
    estimatedByDevAt: {
      type: Date,
      default: null
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewNotes: {
      type: String,
      default: ''
    },
    reviewedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: true }
  }
);

changeRequestSchema.index({ projectId: 1, status: 1 });
changeRequestSchema.index({ requestedBy: 1 });

module.exports = {
  ChangeRequest: mongoose.model('ChangeRequest', changeRequestSchema),
  CHANGE_TYPES,
  IMPACT_LEVELS,
  CHANGE_STATUSES
};
