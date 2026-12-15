const mongoose = require('mongoose');

const PROJECT_STATUSES = ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'];
const PROJECT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      maxlength: 140
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 16
    },
    description: {
      type: String,
      required: [true, 'Project description is required'],
      trim: true,
      maxlength: 3000
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Client stakeholder is required']
    },
    clientOrganization: {
      type: String,
      trim: true,
      default: ''
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project manager is required']
    },
    teamMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    startDate: {
      type: Date,
      required: [true, 'Start date is required']
    },
    deadline: {
      type: Date,
      required: [true, 'Expected completion date is required']
    },
    originalDeadline: {
      type: Date
    },
    originalBudget: {
      type: Number,
      required: [true, 'Initial estimated budget is required'],
      min: 0
    },
    currentBudget: {
      type: Number,
      min: 0
    },
    hourlyRate: {
      type: Number,
      default: 85,
      min: 1
    },
    priority: {
      type: String,
      enum: PROJECT_PRIORITIES,
      default: 'Medium'
    },
    objectives: {
      type: [String],
      default: []
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'Planning'
    },
    baselineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ScopeBaseline',
      default: null
    },
    highCreepThresholdPct: {
      type: Number,
      default: 25,
      min: 1,
      max: 500
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: true }
  }
);

projectSchema.index({ managerId: 1, status: 1 });
projectSchema.index({ clientId: 1 });
projectSchema.index({ teamMembers: 1 });

projectSchema.pre('save', function syncInitialProjectFields(next) {
  if (this.isNew) {
    if (this.currentBudget === undefined || this.currentBudget === null) {
      this.currentBudget = this.originalBudget;
    }
    if (!this.originalDeadline) {
      this.originalDeadline = this.deadline;
    }
    if (!this.code && this.name) {
      const cleaned = this.name.replace(/[^a-zA-Z0-9 ]/g, '').trim().split(/\s+/);
      this.code = cleaned
        .slice(0, 3)
        .map((w) => w[0])
        .join('')
        .toUpperCase() || 'PRJ';
    }
  }
  next();
});

module.exports = {
  Project: mongoose.model('Project', projectSchema),
  PROJECT_STATUSES,
  PROJECT_PRIORITIES
};
