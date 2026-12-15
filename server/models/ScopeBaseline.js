const mongoose = require('mongoose');

const baselineRequirementSnapshotSchema = new mongoose.Schema(
  {
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true
    },
    requirementCode: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: String, required: true },
    priority: { type: String, required: true },
    estimatedEffort: { type: Number, required: true, min: 0 },
    acceptanceCriteria: { type: [String], default: [] },
    version: { type: Number, default: 1 }
  },
  { _id: false }
);

const scopeBaselineSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    baselineVersion: {
      type: Number,
      required: true,
      default: 1
    },
    approvedRequirementsSnapshot: {
      type: [baselineRequirementSnapshotSchema],
      required: true
    },
    totalEstimatedEffort: {
      type: Number,
      required: true,
      min: 0
    },
    baselineBudget: {
      type: Number,
      required: true,
      min: 0
    },
    baselineDeadline: {
      type: Date,
      required: true
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    approvedAt: {
      type: Date,
      default: Date.now,
      immutable: true
    },
    notes: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: false
  }
);

scopeBaselineSchema.index({ projectId: 1, baselineVersion: 1 }, { unique: true });

// Critical PRD Rule: ScopeBaselines are immutable once created.
const blockMutation = function blockBaselineMutation(next) {
  next(new Error('ScopeBaseline records are immutable and cannot be modified or deleted.'));
};

scopeBaselineSchema.pre('updateOne', blockMutation);
scopeBaselineSchema.pre('updateMany', blockMutation);
scopeBaselineSchema.pre('findOneAndUpdate', blockMutation);
scopeBaselineSchema.pre('findOneAndDelete', blockMutation);
scopeBaselineSchema.pre('deleteOne', blockMutation);
scopeBaselineSchema.pre('deleteMany', blockMutation);

module.exports = {
  ScopeBaseline: mongoose.model('ScopeBaseline', scopeBaselineSchema)
};
