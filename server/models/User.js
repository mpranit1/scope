const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const USER_ROLES = ['Admin', 'Project Manager', 'Developer', 'Client'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: 'Developer'
    },
    profileImage: {
      type: String,
      default: ''
    },
    jobTitle: {
      type: String,
      trim: true,
      default: ''
    },
    weeklyCapacityHours: {
      type: Number,
      default: 40,
      min: 1,
      max: 80
    },
    isActive: {
      type: Boolean,
      default: true
    },
    resetToken: {
      type: String,
      select: false
    },
    resetTokenExpiry: {
      type: Date,
      select: false
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: true }
  }
);

userSchema.index({ role: 1, isActive: 1 });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = {
  User: mongoose.model('User', userSchema),
  USER_ROLES
};
