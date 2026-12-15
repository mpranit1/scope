const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/apiError');

const protect = asyncHandler(async (req, _res, next) => {
  let token = null;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    throw new ApiError(401, 'Authentication required. Please sign in.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired authentication token.');
  }

  const user = await User.findById(decoded.id).select('-password');
  if (!user) {
    throw new ApiError(401, 'User associated with this token no longer exists.');
  }
  if (!user.isActive) {
    throw new ApiError(403, 'Account has been deactivated. Contact an administrator.');
  }

  req.user = user;
  next();
});

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(403, `Access denied. Role "${req.user.role}" is not permitted for this action.`)
    );
  }
  return next();
};

module.exports = { protect, authorize };
