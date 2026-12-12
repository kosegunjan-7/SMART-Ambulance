const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Hospital = require('../models/Hospital');
const Admin = require('../models/Admin');

const ROLE_MODELS = {
  user: User,
  driver: Driver,
  hospital: Hospital,
  admin: Admin,
};

function signToken(account, role) {
  return jwt.sign(
    { id: account._id.toString(), role, email: account.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return res.status(401).json({ message: 'Authentication token required.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const Model = ROLE_MODELS[decoded.role];
    if (!Model) {
      return res.status(401).json({ message: 'Invalid role in token.' });
    }

    const account = await Model.findById(decoded.id).select('-passwordHash -otpCodeHash');
    if (!account) {
      return res.status(401).json({ message: 'Account not found.' });
    }
    if (account.status === 'suspended') {
      return res.status(403).json({
        message: `Account is suspended. ${account.suspensionReason || 'Contact administrator.'}`,
      });
    }

    req.user = account;
    req.role = decoded.role;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.role || !allowedRoles.includes(req.role)) {
      return res.status(403).json({ message: 'Access denied: insufficient role permissions.' });
    }
    next();
  };
}

function requireVerifiedDriver(req, res, next) {
  if (req.role !== 'driver') {
    return res.status(403).json({ message: 'Driver role required.' });
  }
  if (req.user.verificationStatus !== 'Approved') {
    return res.status(403).json({
      message: 'Driver documents must be verified and approved by Admin before performing operational actions.',
      verificationStatus: req.user.verificationStatus,
    });
  }
  next();
}

function requireVerifiedHospital(req, res, next) {
  if (req.role !== 'hospital') {
    return res.status(403).json({ message: 'Hospital role required.' });
  }
  if (req.user.verificationStatus !== 'Approved') {
    return res.status(403).json({
      message: 'Hospital account must be verified and approved by Admin before performing operational actions.',
      verificationStatus: req.user.verificationStatus,
    });
  }
  next();
}

module.exports = {
  ROLE_MODELS,
  signToken,
  authenticate,
  requireRole,
  requireVerifiedDriver,
  requireVerifiedHospital,
};
