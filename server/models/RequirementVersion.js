const mongoose = require('mongoose');

const requirementVersionSchema = new mongoose.Schema(
  {
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true,
      index: true
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true
    },
    versionNumber: {
      type: Number,
      required: true,
      min: 1
    },
    previousData: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    updatedData: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    changeRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChangeRequest',
      default: null
    },
    changeSummary: {
      type: String,
      default: 'Requirement updated'
    },
    modifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    modifiedAt: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  {
    timestamps: false
  }
);

requirementVersionSchema.index({ requirementId: 1, versionNumber: 1 }, { unique: true });

module.exports = {
  RequirementVersion: mongoose.model('RequirementVersion', requirementVersionSchema)
};
