const mongoose = require('mongoose');

const TASK_STATUSES = ['To Do', 'In Progress', 'In Review', 'Completed', 'Blocked'];
const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

const taskCommentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      default: null,
      index: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      maxlength: 200
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 3000
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'Medium'
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'To Do'
    },
    dueDate: {
      type: Date,
      default: null
    },
    estimatedEffort: {
      type: Number,
      default: 4,
      min: 0
    },
    actualEffort: {
      type: Number,
      default: 0,
      min: 0
    },
    blockerReason: {
      type: String,
      trim: true,
      default: ''
    },
    progressNotes: {
      type: String,
      trim: true,
      default: ''
    },
    comments: {
      type: [taskCommentSchema],
      default: []
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: true }
  }
);

taskSchema.index({ projectId: 1, status: 1 });

module.exports = {
  Task: mongoose.model('Task', taskSchema),
  TASK_STATUSES,
  TASK_PRIORITIES
};
