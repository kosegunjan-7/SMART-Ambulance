const express = require('express');
const bcrypt = require('bcryptjs');
const { body } = require('express-validator');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Hospital = require('../models/Hospital');
const HospitalFacility = require('../models/HospitalFacility');
const Admin = require('../models/Admin');
const Ambulance = require('../models/Ambulance');
const MedicalHistory = require('../models/MedicalHistory');
const { ROLE_MODELS, signToken, authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { handleValidation } = require('../middleware/errorHandler');
const { processAadhaarInput } = require('../services/aadhaarService');
const { issueMockOtp, verifyMockOtp } = require('../services/otpService');
const { recordAudit } = require('../services/auditService');
const { sendNotification } = require('../services/notificationService');
const env = require('../config/env');

const router = express.Router();

const SUPPORTED_LANGUAGES = ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'pa'];

function normalizeLang(lang) {
  return SUPPORTED_LANGUAGES.includes(lang) ? lang : 'en';
}

function sanitizeAccount(account, role) {
  const obj = account.toObject ? account.toObject() : { ...account };
  delete obj.passwordHash;
  delete obj.otpCodeHash;
  delete obj.otpExpiresAt;
  delete obj.otpPurpose;
  obj.role = role;
  return obj;
}

function calcAge(dob) {
  if (!dob) return undefined;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return undefined;
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

async function notifyAllAdmins({ title, message, type }) {
  const admins = await Admin.find().select('_id');
  await Promise.all(
    admins.map((a) =>
      sendNotification({
        recipientId: a._id,
        recipientRole: 'admin',
        title,
        message,
        type,
      })
    )
  );
}

// POST /api/auth/register/user
router.post(
  '/register/user',
  authLimiter,
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required'),
    body('phone').trim().notEmpty().withMessage('Phone number is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const {
        fullName, phone, email, password, dateOfBirth, gender, address,
        bloodGroup, aadhaarNumber, aadhaarConsent, aadhaarDemoAction, emergencyContacts, preferredLanguage,
      } = req.body;

      const aadhaar = processAadhaarInput({
        aadhaarNumber,
        consentGiven: Boolean(aadhaarConsent),
        action: aadhaarDemoAction || 'verify',
      });

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await User.create({
        fullName,
        phone,
        email: email.toLowerCase(),
        passwordHash,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
        age: calcAge(dateOfBirth),
        gender: gender || 'Prefer not to say',
        address: address || '',
        bloodGroup: bloodGroup || 'Unknown',
        aadhaar,
        emergencyContacts: Array.isArray(emergencyContacts) ? emergencyContacts : [],
        preferredLanguage: normalizeLang(preferredLanguage),
      });

      await MedicalHistory.create({
        userId: user._id,
        bloodGroup: user.bloodGroup || 'Unknown',
      });

      const otpDemo = await issueMockOtp(user, 'register');
      await notifyAllAdmins({
        title: 'New User Registered',
        message: `${user.fullName} (${user.email}) created a patient/requester account.`,
        type: 'system',
      });

      const token = signToken(user, 'user');
      res.status(201).json({
        message: 'User registered successfully.',
        token,
        account: sanitizeAccount(user, 'user'),
        otpDemo,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/register/driver
router.post(
  '/register/driver',
  authLimiter,
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required'),
    body('phone').trim().notEmpty().withMessage('Phone number is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('dateOfBirth').notEmpty().withMessage('Date of birth is required'),
    body('drivingLicenceNumber').trim().notEmpty().withMessage('Driving licence number is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const {
        fullName, phone, email, password, dateOfBirth, gender, address,
        drivingLicenceNumber, drivingLicenceDoc, vehicleRcDoc,
        registrationNumber, ambulanceType, ambulanceModel,
        aadhaarNumber, aadhaarConsent, aadhaarDemoAction, preferredLanguage,
      } = req.body;

      const aadhaar = processAadhaarInput({
        aadhaarNumber,
        consentGiven: Boolean(aadhaarConsent),
        action: aadhaarDemoAction || 'verify',
      });

      const passwordHash = await bcrypt.hash(password, 10);
      const driver = await Driver.create({
        fullName,
        profilePicture: '', // Driver profile photos disabled
        phone,
        email: email.toLowerCase(),
        passwordHash,
        dateOfBirth: new Date(dateOfBirth),
        age: calcAge(dateOfBirth),
        gender: gender || 'Male',
        address: address || '',
        drivingLicenceNumber: drivingLicenceNumber.toUpperCase(),
        drivingLicenceDoc: drivingLicenceDoc || `dl_${drivingLicenceNumber.toLowerCase()}.pdf`,
        vehicleRcDoc: vehicleRcDoc || `rc_${(registrationNumber || 'pending').toLowerCase()}.pdf`,
        aadhaar,
        verificationStatus: 'Pending',
        availabilityStatus: 'Offline',
        preferredLanguage: normalizeLang(preferredLanguage),
      });

      if (registrationNumber) {
        const amb = await Ambulance.create({
          registrationNumber: registrationNumber.toUpperCase(),
          type: ambulanceType === 'ALS' ? 'ALS' : 'BLS',
          modelName: ambulanceModel || 'Standard Emergency Van',
          driverId: driver._id,
          city: 'Indore',
          verificationStatus: 'Pending',
          status: 'Offline',
        });
        driver.ambulanceId = amb._id;
        await driver.save();
      }

      const otpDemo = await issueMockOtp(driver, 'register');
      await notifyAllAdmins({
        title: 'New Driver Verification Request',
        message: `Driver ${driver.fullName} (DL: ${driver.drivingLicenceNumber}) requires document verification.`,
        type: 'verification',
      });

      const token = signToken(driver, 'driver');
      res.status(201).json({
        message: 'Driver registered. Admin must verify your documents before accepting requests.',
        token,
        account: sanitizeAccount(driver, 'driver'),
        otpDemo,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/register/hospital
router.post(
  '/register/hospital',
  authLimiter,
  [
    body('hospitalName').trim().notEmpty().withMessage('Hospital name is required'),
    body('registrationNumber').trim().notEmpty().withMessage('Hospital registration number is required'),
    body('category').isIn(['Government', 'Private']).withMessage('Category must be Government or Private'),
    body('address').trim().notEmpty().withMessage('Address is required'),
    body('contactNumber').trim().notEmpty().withMessage('Contact number is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('representativeName').trim().notEmpty().withMessage('Authorised representative name is required'),
    body('representativePhone').trim().notEmpty().withMessage('Representative phone is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  handleValidation,
  async (req, res, next) => {
    try {
      const {
        hospitalName, registrationNumber, category, address, lat, lng,
        contactNumber, email, representativeName, representativePhone,
        supportingDocs, aadhaarNumber, aadhaarConsent, aadhaarDemoAction, password, preferredLanguage,
      } = req.body;

      const aadhaar = processAadhaarInput({
        aadhaarNumber,
        consentGiven: Boolean(aadhaarConsent),
        action: aadhaarDemoAction || 'verify',
      });

      const passwordHash = await bcrypt.hash(password, 10);
      const hospital = await Hospital.create({
        hospitalName,
        registrationNumber: registrationNumber.toUpperCase(),
        category,
        address,
        location: {
          type: 'Point',
          coordinates: [Number(lng) || 77.215, Number(lat) || 28.625],
        },
        contactNumber,
        email: email.toLowerCase(),
        passwordHash,
        authorisedRepresentative: {
          name: representativeName,
          phone: representativePhone,
        },
        authorizedStaff: [
          { name: representativeName, role: 'Hospital Admin', staffCode: 'STF-01', isAuthorized: true },
        ],
        supportingDocs: Array.isArray(supportingDocs)
          ? supportingDocs
          : [supportingDocs || `hosp_reg_${registrationNumber.toLowerCase()}.pdf`],
        aadhaar,
        emergencyContact: contactNumber,
        verificationStatus: 'Pending',
        preferredLanguage: normalizeLang(preferredLanguage),
      });

      await HospitalFacility.create({
        hospitalId: hospital._id,
        emergencyDepartmentOpen: true,
        updatedByStaffName: representativeName,
        isSimulatedDemo: true,
      });

      const otpDemo = await issueMockOtp(hospital, 'register');
      await notifyAllAdmins({
        title: 'New Hospital Registration',
        message: `${hospital.hospitalName} (${hospital.registrationNumber}) awaits admin verification.`,
        type: 'verification',
      });

      const token = signToken(hospital, 'hospital');
      res.status(201).json({
        message: 'Hospital registered. Admin verification is required for operational dispatch.',
        token,
        account: sanitizeAccount(hospital, 'hospital'),
        otpDemo,
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/admin/setup (Controlled setup only - requires ADMIN_SETUP_KEY; public admin registration is disabled)
router.post('/admin/setup', authLimiter, async (req, res, next) => {
  try {
    const { setupKey, fullName, phone, email, password, department } = req.body;
    if (setupKey !== env.adminSetupKey) {
      return res.status(403).json({
        message: 'Public admin registration is disabled. Valid controlled setup key is required.',
      });
    }
    if (!fullName || !email || !phone || !password || password.length < 8) {
      return res.status(400).json({ message: 'Full name, phone, email, and strong password (8+ chars) are required.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const admin = await Admin.create({
      fullName,
      phone,
      email: email.toLowerCase(),
      passwordHash,
      department: department || 'Operations Control',
    });
    await recordAudit({
      actorId: admin._id,
      actorRole: 'admin',
      actorName: admin.fullName,
      action: 'ADMIN_CONTROLLED_SETUP',
      targetType: 'Admin',
      targetId: admin._id,
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'Admin account created via controlled setup.', account: sanitizeAccount(admin, 'admin') });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login/:role
router.post('/login/:role', authLimiter, async (req, res, next) => {
  try {
    const { role } = req.params;
    const Model = ROLE_MODELS[role];
    if (!Model) {
      return res.status(400).json({ message: 'Invalid portal role.' });
    }

    const { identifier, password, otpCode } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ message: 'Identifier (email/phone/DL) and password are required.' });
    }

    const trimmed = String(identifier).trim();
    const query =
      role === 'driver'
        ? {
            $or: [
              { email: trimmed.toLowerCase() },
              { phone: trimmed },
              { drivingLicenceNumber: trimmed.toUpperCase() },
            ],
          }
        : {
            $or: [{ email: trimmed.toLowerCase() }, { phone: trimmed }],
          };

    const account = await Model.findOne({ ...query, isDeleted: { $ne: true } });
    if (!account) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    if (account.status === 'suspended') {
      return res.status(403).json({
        message: `Account is suspended. ${account.suspensionReason || 'Contact administrator.'}`,
      });
    }

    const passwordMatch = await bcrypt.compare(password, account.passwordHash);
    if (!passwordMatch) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    // Optional Admin Two-Factor Authentication
    if (role === 'admin' && account.twoFactorEnabled) {
      if (!otpCode) {
        const otpDemo = await issueMockOtp(account, 'admin-2fa');
        return res.status(200).json({
          requires2FA: true,
          message: 'Two-factor OTP required for admin login.',
          otpDemo,
        });
      }
      const otpCheck = await verifyMockOtp(account, otpCode, 'admin-2fa');
      if (!otpCheck.valid) {
        return res.status(401).json({ message: otpCheck.reason });
      }
    }

    if (role === 'admin') {
      await recordAudit({
        actorId: account._id,
        actorRole: 'admin',
        actorName: account.fullName,
        action: 'ADMIN_LOGIN',
        targetType: 'Admin',
        targetId: account._id,
        ipAddress: req.ip,
      });
    }

    const token = signToken(account, role);
    res.json({
      message: 'Login successful.',
      token,
      account: sanitizeAccount(account, role),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/otp/request (for mock OTP verification or forgot password)
router.post('/otp/request', authLimiter, async (req, res, next) => {
  try {
    const { role, identifier, purpose = 'verification' } = req.body;
    const Model = ROLE_MODELS[role];
    if (!Model) return res.status(400).json({ message: 'Invalid role.' });
    const trimmed = String(identifier || '').trim();
    const account = await Model.findOne({
      $or: [
        { email: trimmed.toLowerCase() },
        { phone: trimmed },
        ...(role === 'driver' ? [{ drivingLicenceNumber: trimmed.toUpperCase() }] : []),
      ],
    });
    if (!account) {
      return res.status(404).json({ message: 'No matching account found.' });
    }
    const otpDemo = await issueMockOtp(account, purpose);
    res.json({ message: 'Mock OTP generated for demonstration.', otpDemo });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/otp/verify
router.post('/otp/verify', authLimiter, async (req, res, next) => {
  try {
    const { role, identifier, code, purpose = 'verification' } = req.body;
    const Model = ROLE_MODELS[role];
    if (!Model) return res.status(400).json({ message: 'Invalid role.' });
    const trimmed = String(identifier || '').trim();
    const account = await Model.findOne({
      $or: [{ email: trimmed.toLowerCase() }, { phone: trimmed }],
    });
    if (!account) return res.status(404).json({ message: 'Account not found.' });

    const result = await verifyMockOtp(account, code, purpose);
    if (!result.valid) {
      return res.status(400).json({ message: result.reason });
    }
    res.json({ message: 'Mock OTP verified successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/forgot-password/reset
router.post('/forgot-password/reset', authLimiter, async (req, res, next) => {
  try {
    const { role, identifier, otpCode, newPassword } = req.body;
    const Model = ROLE_MODELS[role];
    if (!Model) return res.status(400).json({ message: 'Invalid role.' });
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }
    const trimmed = String(identifier || '').trim();
    const account = await Model.findOne({
      $or: [
        { email: trimmed.toLowerCase() },
        { phone: trimmed },
        ...(role === 'driver' ? [{ drivingLicenceNumber: trimmed.toUpperCase() }] : []),
      ],
    });
    if (!account) return res.status(404).json({ message: 'Account not found.' });

    const otpCheck = await verifyMockOtp(account, otpCode, 'forgot-password');
    if (!otpCheck.valid) {
      return res.status(400).json({ message: otpCheck.reason });
    }

    account.passwordHash = await bcrypt.hash(newPassword, 10);
    await account.save();
    res.json({ message: 'Password has been reset successfully. You may now log in.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  res.json({ account: sanitizeAccount(req.user, req.role), role: req.role });
});

// PATCH /api/auth/language
router.patch('/language', authenticate, async (req, res, next) => {
  try {
    const lang = normalizeLang(req.body.preferredLanguage);
    req.user.preferredLanguage = lang;
    await req.user.save();
    res.json({ preferredLanguage: lang });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/aadhaar-demo-verify (authenticated user updates masked Aadhaar & dev verification status)
router.post('/aadhaar-demo-verify', authenticate, async (req, res, next) => {
  try {
    const { aadhaarNumber, consentGiven, demoVerifyAction } = req.body;
    const aadhaar = processAadhaarInput({
      aadhaarNumber,
      consentGiven: Boolean(consentGiven),
      action: demoVerifyAction || 'verify',
    });
    req.user.aadhaar = aadhaar;
    await req.user.save();
    res.json({
      message: 'Aadhaar development verification updated (only masked last 4 digits stored).',
      aadhaar: req.user.aadhaar,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
