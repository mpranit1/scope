const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { User, USER_ROLES } = require('../models/User');
const { SystemSetting } = require('../models/SystemSetting');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { recordAudit } = require('../services/auditService');

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  profileImage: user.profileImage,
  jobTitle: user.jobTitle,
  weeklyCapacityHours: user.weeklyCapacityHours,
  isActive: user.isActive,
  createdAt: user.createdAt
});

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, role, jobTitle } = req.body;
  if (!name || !email || !password) {
    throw new ApiError(400, 'Name, email, and password are required.');
  }
  if (password.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters.');
  }

  const settings = await SystemSetting.findOne({ key: 'global' }).lean();
  if (settings && settings.allowSelfRegistration === false) {
    throw new ApiError(403, 'Public self-registration is currently disabled by an administrator.');
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  // Self-registration cannot grant Admin privileges; default to Client or Developer or Project Manager if requested in dev
  const allowedSelfRoles = ['Client', 'Developer', 'Project Manager'];
  const assignedRole = allowedSelfRoles.includes(role) ? role : 'Client';

  const user = await User.create({
    name,
    email,
    password,
    role: assignedRole,
    jobTitle: jobTitle || assignedRole
  });

  await recordAudit({
    userId: user._id,
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: user._id,
    newValue: { name: user.name, email: user.email, role: user.role },
    details: `Registered user ${user.email} with role ${user.role}`
  });

  const token = signToken(user);
  res.status(201).json({
    success: true,
    token,
    user: sanitizeUser(user)
  });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required.');
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Please contact an administrator.');
  }

  const matches = await user.comparePassword(password);
  if (!matches) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  res.json({
    success: true,
    token,
    user: sanitizeUser(user)
  });
});

exports.getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    user: sanitizeUser(req.user)
  });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, jobTitle, profileImage, weeklyCapacityHours, currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');

  if (name) user.name = name;
  if (jobTitle !== undefined) user.jobTitle = jobTitle;
  if (profileImage !== undefined) user.profileImage = profileImage;
  if (weeklyCapacityHours !== undefined) {
    const hrs = Number(weeklyCapacityHours);
    if (Number.isNaN(hrs) || hrs < 1 || hrs > 80) {
      throw new ApiError(400, 'Weekly capacity hours must be between 1 and 80.');
    }
    user.weeklyCapacityHours = hrs;
  }

  if (newPassword) {
    if (!currentPassword) {
      throw new ApiError(400, 'Current password is required to set a new password.');
    }
    const valid = await user.comparePassword(currentPassword);
    if (!valid) {
      throw new ApiError(400, 'Current password is incorrect.');
    }
    if (newPassword.length < 6) {
      throw new ApiError(400, 'New password must be at least 6 characters.');
    }
    user.password = newPassword;
  }

  await user.save();

  res.json({
    success: true,
    user: sanitizeUser(user)
  });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) {
    throw new ApiError(400, 'Email is required.');
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    // Do not enumerate accounts
    return res.json({
      success: true,
      message: 'If an account with that email exists, password reset instructions have been generated.'
    });
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  user.resetToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  user.resetTokenExpiry = new Date(Date.now() + 30 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Password reset token generated (valid for 30 minutes).',
    ...(process.env.NODE_ENV !== 'production' ? { devResetToken: rawToken } : {})
  });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword || newPassword.length < 6) {
    throw new ApiError(400, 'Valid reset token and new password (min 6 chars) are required.');
  }

  const hashed = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({
    resetToken: hashed,
    resetTokenExpiry: { $gt: new Date() }
  }).select('+password');

  if (!user) {
    throw new ApiError(400, 'Reset token is invalid or has expired.');
  }

  user.password = newPassword;
  user.resetToken = undefined;
  user.resetTokenExpiry = undefined;
  await user.save();

  res.json({
    success: true,
    message: 'Password has been reset successfully. You may now sign in.'
  });
});

exports.listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role && USER_ROLES.includes(req.query.role)) {
    filter.role = req.query.role;
  }
  if (req.user.role !== 'Admin') {
    filter.isActive = true;
  }
  const users = await User.find(filter).select('-password').sort({ role: 1, name: 1 }).lean();
  res.json({ success: true, data: users });
});

exports.adminUpdateUser = asyncHandler(async (req, res) => {
  const { role, isActive, weeklyCapacityHours, jobTitle } = req.body;
  const target = await User.findById(req.params.id);
  if (!target) {
    throw new ApiError(404, 'User not found.');
  }

  const previousValue = {
    role: target.role,
    isActive: target.isActive,
    weeklyCapacityHours: target.weeklyCapacityHours
  };

  if (role && USER_ROLES.includes(role)) target.role = role;
  if (typeof isActive === 'boolean') target.isActive = isActive;
  if (weeklyCapacityHours !== undefined) target.weeklyCapacityHours = Number(weeklyCapacityHours);
  if (jobTitle !== undefined) target.jobTitle = jobTitle;

  await target.save();

  await recordAudit({
    userId: req.user._id,
    action: 'USER_UPDATED_BY_ADMIN',
    entityType: 'User',
    entityId: target._id,
    previousValue,
    newValue: {
      role: target.role,
      isActive: target.isActive,
      weeklyCapacityHours: target.weeklyCapacityHours
    },
    details: `Admin updated user ${target.email}`
  });

  res.json({ success: true, data: sanitizeUser(target) });
});
