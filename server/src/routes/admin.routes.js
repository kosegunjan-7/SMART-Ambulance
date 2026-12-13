const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const Hospital = require('../models/Hospital');
const HospitalFacility = require('../models/HospitalFacility');
const EmergencyRequest = require('../models/EmergencyRequest');
const Trip = require('../models/Trip');
const Complaint = require('../models/Complaint');
const Warning = require('../models/Warning');
const Rating = require('../models/Rating');
const PaymentAndFine = require('../models/PaymentAndFine');
const AuditLog = require('../models/AuditLog');
const SystemConfig = require('../models/SystemConfig');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');
const { sendNotification } = require('../services/notificationService');
const { getFareConfig } = require('../services/pricingService');
const { recomputeEntityRatings } = require('./rating.routes');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

// GET /api/admin/dashboard
router.get('/dashboard', async (_req, res, next) => {
  try {
    const [
      totalUsers,
      totalDrivers,
      totalAmbulances,
      availableAmbulances,
      busyAmbulances,
      offlineAmbulances,
      totalHospitals,
      activeRequests,
      completedTrips,
      pendingDriverVerifications,
      pendingHospitalVerifications,
      totalComplaints,
      flaggedSosCount,
      allRequests,
      allTrips,
      hospitals,
      drivers,
    ] = await Promise.all([
      User.countDocuments({ isDeleted: { $ne: true } }),
      Driver.countDocuments({ isDeleted: { $ne: true } }),
      Ambulance.countDocuments({ isActive: true, isDeleted: { $ne: true } }),
      Ambulance.countDocuments({ status: 'Available', isActive: true, isDeleted: { $ne: true } }),
      Ambulance.countDocuments({ status: 'Busy', isActive: true, isDeleted: { $ne: true } }),
      Ambulance.countDocuments({ status: { $in: ['Offline', 'Maintenance'] }, isActive: true, isDeleted: { $ne: true } }),
      Hospital.countDocuments({ isDeleted: { $ne: true } }),
      EmergencyRequest.countDocuments({ isDeleted: { $ne: true }, status: { $in: ['Pending Allocation', 'Awaiting Driver', 'Assigned', 'In Progress'] } }),
      Trip.countDocuments({ currentStatus: 'Trip Completed' }),
      Driver.countDocuments({ verificationStatus: 'Pending', isDeleted: { $ne: true } }),
      Hospital.countDocuments({ verificationStatus: 'Pending', isDeleted: { $ne: true } }),
      Complaint.countDocuments(),
      EmergencyRequest.countDocuments({ isSuspiciousFlagged: true, fraudReviewStatus: 'Pending Review', isDeleted: { $ne: true } }),
      EmergencyRequest.find({ isDeleted: { $ne: true } }).sort({ createdAt: -1 }).limit(150).lean(),
      Trip.find({ currentStatus: 'Trip Completed' }).sort({ createdAt: -1 }).limit(100).lean(),
      Hospital.find({ verificationStatus: 'Approved', isDeleted: { $ne: true } }).select('hospitalName ratingAverage ratingCount').lean(),
      Driver.find({ verificationStatus: 'Approved', isDeleted: { $ne: true } }).select('fullName completedTrips ratingAverage totalEarnings').lean(),
    ]);

    // Emergency type distribution chart
    const emergencyTypeCounts = {};
    const priorityCounts = { Normal: 0, High: 0, Critical: 0 };
    const dailyMap = {};

    for (const r of allRequests) {
      emergencyTypeCounts[r.emergencyType] = (emergencyTypeCounts[r.emergencyType] || 0) + 1;
      if (priorityCounts[r.priority] !== undefined) priorityCounts[r.priority] += 1;
      const dayKey = new Date(r.createdAt).toISOString().slice(0, 10);
      dailyMap[dayKey] = (dailyMap[dayKey] || 0) + 1;
    }

    // Real Response-Time Analytics: Request submitted (createdAt) -> Driver accepted (driverAcceptedAt)
    const responseDurationsMin = allRequests
      .filter((r) => r.driverAcceptedAt && r.createdAt)
      .map((r) => Math.max(0, (new Date(r.driverAcceptedAt).getTime() - new Date(r.createdAt).getTime()) / 60000));

    const avgResponseMinutes = responseDurationsMin.length
      ? Math.round((responseDurationsMin.reduce((a, b) => a + b, 0) / responseDurationsMin.length) * 10) / 10
      : null;
    const minResponseMinutes = responseDurationsMin.length ? Math.round(Math.min(...responseDurationsMin) * 10) / 10 : null;
    const maxResponseMinutes = responseDurationsMin.length ? Math.round(Math.max(...responseDurationsMin) * 10) / 10 : null;

    const cancelledCount = allRequests.filter((r) => r.status === 'Cancelled').length;

    res.json({
      stats: {
        totalUsers,
        totalDrivers,
        totalAmbulances,
        availableAmbulances,
        busyAmbulances,
        offlineAmbulances,
        totalHospitals,
        activeRequests,
        completedTrips,
        pendingDriverVerifications,
        pendingHospitalVerifications,
        totalComplaints,
        flaggedSosCount,
        avgResponseMinutes,
        minResponseMinutes,
        maxResponseMinutes,
        measuredResponseCount: responseDurationsMin.length,
        cancelledCount,
      },
      charts: {
        emergencyByType: Object.entries(emergencyTypeCounts).map(([name, value]) => ({ name, value })),
        requestsByPriority: Object.entries(priorityCounts).map(([name, value]) => ({ name, value })),
        dailyRequests: Object.entries(dailyMap)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, requests]) => ({ date, requests })),
        ambulanceStatus: [
          { name: 'Available', value: availableAmbulances },
          { name: 'Busy', value: busyAmbulances },
          { name: 'Offline', value: offlineAmbulances },
        ],
        topDrivers: drivers,
        hospitalRatings: hospitals,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/live-monitor
router.get('/live-monitor', async (_req, res, next) => {
  try {
    const [ambulances, activeRequests, activeTrips, hospitals] = await Promise.all([
      Ambulance.find({ isActive: true, isDeleted: { $ne: true } }).populate('driverId', 'fullName phone verificationStatus availabilityStatus ratingAverage'),
      EmergencyRequest.find({
        isDeleted: { $ne: true },
        status: { $in: ['Pending Allocation', 'Awaiting Driver', 'Assigned', 'In Progress'] },
      })
        .sort({ createdAt: -1 })
        .populate('userId', 'fullName phone')
        .populate('assignedDriverId', 'fullName phone')
        .populate('assignedAmbulanceId', 'registrationNumber type'),
      Trip.find({ currentStatus: { $nin: ['Trip Completed', 'Cancelled'] } })
        .populate('driverId', 'fullName phone')
        .populate('ambulanceId', 'registrationNumber type location')
        .populate('hospitalId', 'hospitalName address location'),
      Hospital.find({ status: 'active', isDeleted: { $ne: true } }).select('hospitalName city category address location verificationStatus ratingAverage'),
    ]);
    res.json({ ambulances, activeRequests, activeTrips, hospitals });
  } catch (err) {
    next(err);
  }
});

// --- USERS MANAGEMENT (Full CRUD) ---
router.get('/users', async (_req, res, next) => {
  try {
    const users = await User.find({ isDeleted: { $ne: true } }).select('-passwordHash -otpCodeHash').sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const { fullName, phone, email, password, address, bloodGroup, gender } = req.body;
    const passwordHash = await bcrypt.hash(password || 'Pass@1234', 10);
    const user = await User.create({
      fullName,
      phone,
      email: String(email).toLowerCase(),
      passwordHash,
      address: address || '',
      bloodGroup: bloodGroup || 'Unknown',
      gender: gender || 'Prefer not to say',
    });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'USER_CREATED_BY_ADMIN',
      targetType: 'User',
      targetId: user._id,
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'User created.', user });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id', async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!user) return res.status(404).json({ message: 'User not found.' });
    const { fullName, phone, email, address, bloodGroup, gender, accountVerified } = req.body;
    if (fullName) user.fullName = fullName;
    if (phone) user.phone = phone;
    if (email) user.email = String(email).toLowerCase();
    if (address !== undefined) user.address = address;
    if (bloodGroup) user.bloodGroup = bloodGroup;
    if (gender) user.gender = gender;
    if (accountVerified !== undefined) user.accountVerified = Boolean(accountVerified);
    await user.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'USER_EDITED_BY_ADMIN',
      targetType: 'User',
      targetId: user._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'User updated.', user });
  } catch (err) {
    next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isDeleted: true, status: 'suspended', suspensionReason: 'Removed by Admin' },
      { new: true }
    );
    if (!user) return res.status(404).json({ message: 'User not found.' });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'USER_SOFT_DELETED',
      targetType: 'User',
      targetId: user._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'User record removed (historical trips preserved).' });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/status', async (req, res, next) => {
  try {
    const { status, reason, accountVerified } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (status && ['active', 'suspended'].includes(status)) {
      user.status = status;
      user.suspensionReason = status === 'suspended' ? (reason || 'Suspended by Admin') : '';
    }
    if (accountVerified !== undefined) user.accountVerified = Boolean(accountVerified);
    await user.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: `USER_${user.status.toUpperCase()}`,
      targetType: 'User',
      targetId: user._id,
      details: { reason },
      ipAddress: req.ip,
    });

    res.json({ message: 'User account updated.', user });
  } catch (err) {
    next(err);
  }
});

// --- DRIVERS & AMBULANCES MANAGEMENT (Full CRUD) ---
router.get('/drivers', async (_req, res, next) => {
  try {
    const drivers = await Driver.find({ isDeleted: { $ne: true } }).select('-passwordHash -otpCodeHash').populate('ambulanceId').sort({ createdAt: -1 });
    const ambulances = await Ambulance.find({ isDeleted: { $ne: true } }).populate('driverId', 'fullName phone verificationStatus').sort({ createdAt: -1 });
    res.json({ drivers, ambulances });
  } catch (err) {
    next(err);
  }
});

router.post('/drivers', async (req, res, next) => {
  try {
    const { fullName, phone, email, password, dateOfBirth, gender, address, drivingLicenceNumber, verificationStatus = 'Approved' } = req.body;
    const passwordHash = await bcrypt.hash(password || 'Pass@1234', 10);
    const driver = await Driver.create({
      fullName,
      profilePicture: '',
      phone,
      email: String(email).toLowerCase(),
      passwordHash,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : new Date('1992-01-01'),
      gender: gender || 'Male',
      address: address || 'Indore, Madhya Pradesh',
      drivingLicenceNumber: String(drivingLicenceNumber).toUpperCase(),
      verificationStatus,
      verifiedByAdminId: verificationStatus === 'Approved' ? req.user._id : undefined,
      verifiedAt: verificationStatus === 'Approved' ? new Date() : undefined,
      availabilityStatus: 'Offline',
    });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'DRIVER_CREATED_BY_ADMIN',
      targetType: 'Driver',
      targetId: driver._id,
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'Driver added.', driver });
  } catch (err) {
    next(err);
  }
});

router.put('/drivers/:id', async (req, res, next) => {
  try {
    const driver = await Driver.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!driver) return res.status(404).json({ message: 'Driver not found.' });
    const { fullName, phone, email, address, drivingLicenceNumber, ambulanceId } = req.body;
    if (fullName) driver.fullName = fullName;
    if (phone) driver.phone = phone;
    if (email) driver.email = String(email).toLowerCase();
    if (address !== undefined) driver.address = address;
    if (drivingLicenceNumber) driver.drivingLicenceNumber = String(drivingLicenceNumber).toUpperCase();
    if (ambulanceId !== undefined) driver.ambulanceId = ambulanceId || null;
    await driver.save();
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'DRIVER_EDITED_BY_ADMIN',
      targetType: 'Driver',
      targetId: driver._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Driver updated.', driver });
  } catch (err) {
    next(err);
  }
});

router.delete('/drivers/:id', async (req, res, next) => {
  try {
    const driver = await Driver.findByIdAndUpdate(
      req.params.id,
      { isDeleted: true, status: 'suspended', availabilityStatus: 'Offline', suspensionReason: 'Removed by Admin' },
      { new: true }
    );
    if (!driver) return res.status(404).json({ message: 'Driver not found.' });
    if (driver.ambulanceId) {
      await Ambulance.findByIdAndUpdate(driver.ambulanceId, { driverId: null, status: 'Offline' });
    }
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'DRIVER_SOFT_DELETED',
      targetType: 'Driver',
      targetId: driver._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Driver record removed (historical trips preserved).' });
  } catch (err) {
    next(err);
  }
});

router.patch('/drivers/:id/verify', async (req, res, next) => {
  try {
    const { verificationStatus, remarks, status, reason } = req.body;
    const driver = await Driver.findById(req.params.id);
    if (!driver) return res.status(404).json({ message: 'Driver not found.' });

    if (verificationStatus && ['Pending', 'Approved', 'Rejected'].includes(verificationStatus)) {
      driver.verificationStatus = verificationStatus;
      driver.verificationRemarks = remarks || '';
      driver.verifiedByAdminId = req.user._id;
      driver.verifiedAt = new Date();

      await sendNotification({
        recipientId: driver._id,
        recipientRole: 'driver',
        title: `Driver Verification ${verificationStatus}`,
        message:
          verificationStatus === 'Approved'
            ? 'Your driving licence & vehicle RC have been approved. You can now go Online.'
            : `Your verification status is ${verificationStatus}. ${remarks || ''}`,
        type: 'verification',
      });
    }

    if (status && ['active', 'suspended'].includes(status)) {
      driver.status = status;
      driver.suspensionReason = status === 'suspended' ? (reason || 'Suspended by Admin') : '';
      if (status === 'suspended') {
        driver.availabilityStatus = 'Offline';
        if (driver.ambulanceId) {
          await Ambulance.findByIdAndUpdate(driver.ambulanceId, { status: 'Offline' });
        }
      }
    }

    await driver.save();
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'DRIVER_VERIFICATION_OR_STATUS_UPDATE',
      targetType: 'Driver',
      targetId: driver._id,
      details: { verificationStatus, remarks, status, reason },
      ipAddress: req.ip,
    });

    res.json({ message: 'Driver updated.', driver });
  } catch (err) {
    next(err);
  }
});

router.post('/ambulances', async (req, res, next) => {
  try {
    const { registrationNumber, type, modelName, driverId, lat, lng, equipment, city, allowBlsFallback, verificationStatus } = req.body;
    const amb = await Ambulance.create({
      registrationNumber: String(registrationNumber).toUpperCase(),
      type: type === 'ALS' ? 'ALS' : 'BLS',
      modelName: modelName || 'Emergency Ambulance',
      driverId: driverId || null,
      city: city || 'Indore',
      allowBlsFallback: Boolean(allowBlsFallback),
      verificationStatus: verificationStatus || 'Approved',
      status: driverId ? 'Available' : 'Offline',
      location: { type: 'Point', coordinates: [Number(lng) || 75.8577, Number(lat) || 22.7196] },
      equipment: equipment || undefined,
    });
    if (driverId) {
      await Driver.findByIdAndUpdate(driverId, { ambulanceId: amb._id });
    }
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'AMBULANCE_CREATED',
      targetType: 'Ambulance',
      targetId: amb._id,
      details: { registrationNumber: amb.registrationNumber },
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'Ambulance added.', ambulance: amb });
  } catch (err) {
    next(err);
  }
});

router.put('/ambulances/:id', async (req, res, next) => {
  try {
    const amb = await Ambulance.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!amb) return res.status(404).json({ message: 'Ambulance not found.' });
    const { registrationNumber, type, modelName, status, isActive, driverId, equipment, city, allowBlsFallback, verificationStatus } = req.body;
    if (registrationNumber) amb.registrationNumber = registrationNumber.toUpperCase();
    if (type) amb.type = type;
    if (modelName) amb.modelName = modelName;
    if (status) amb.status = status;
    if (city) amb.city = city;
    if (allowBlsFallback !== undefined) amb.allowBlsFallback = Boolean(allowBlsFallback);
    if (verificationStatus) amb.verificationStatus = verificationStatus;
    if (isActive !== undefined) amb.isActive = Boolean(isActive);
    if (driverId !== undefined) amb.driverId = driverId || null;
    if (equipment) amb.equipment = { ...amb.equipment, ...equipment };
    await amb.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'AMBULANCE_UPDATED',
      targetType: 'Ambulance',
      targetId: amb._id,
      details: { status: amb.status, type: amb.type, isActive: amb.isActive },
      ipAddress: req.ip,
    });
    res.json({ message: 'Ambulance updated.', ambulance: amb });
  } catch (err) {
    next(err);
  }
});

router.delete('/ambulances/:id', async (req, res, next) => {
  try {
    const amb = await Ambulance.findByIdAndUpdate(
      req.params.id,
      { isDeleted: true, isActive: false, status: 'Offline' },
      { new: true }
    );
    if (!amb) return res.status(404).json({ message: 'Ambulance not found.' });
    await Driver.updateMany({ ambulanceId: amb._id }, { $set: { ambulanceId: null, availabilityStatus: 'Offline' } });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'AMBULANCE_SOFT_DELETED',
      targetType: 'Ambulance',
      targetId: amb._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Ambulance removed.' });
  } catch (err) {
    next(err);
  }
});

// --- HOSPITALS MANAGEMENT (Full CRUD + Independent Facility Verification) ---
router.get('/hospitals', async (_req, res, next) => {
  try {
    const hospitals = await Hospital.find({ isDeleted: { $ne: true } }).select('-passwordHash -otpCodeHash').sort({ createdAt: -1 }).lean();
    const facilities = await HospitalFacility.find().lean();
    const facMap = new Map(facilities.map((f) => [String(f.hospitalId), f]));
    res.json({
      hospitals: hospitals.map((h) => ({ ...h, facility: facMap.get(String(h._id)) || null })),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/hospitals/:id', async (req, res, next) => {
  try {
    const hosp = await Hospital.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!hosp) return res.status(404).json({ message: 'Hospital not found.' });
    const { hospitalName, category, address, city, contactNumber, email, lat, lng } = req.body;
    if (hospitalName) hosp.hospitalName = hospitalName;
    if (category) hosp.category = category;
    if (address) hosp.address = address;
    if (city) hosp.city = city;
    if (contactNumber) hosp.contactNumber = contactNumber;
    if (email) hosp.email = String(email).toLowerCase();
    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      hosp.location = { type: 'Point', coordinates: [Number(lng), Number(lat)] };
    }
    await hosp.save();
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'HOSPITAL_EDITED_BY_ADMIN',
      targetType: 'Hospital',
      targetId: hosp._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Hospital updated.', hospital: hosp });
  } catch (err) {
    next(err);
  }
});

router.delete('/hospitals/:id', async (req, res, next) => {
  try {
    const hosp = await Hospital.findByIdAndUpdate(
      req.params.id,
      { isDeleted: true, status: 'suspended' },
      { new: true }
    );
    if (!hosp) return res.status(404).json({ message: 'Hospital not found.' });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'HOSPITAL_SOFT_DELETED',
      targetType: 'Hospital',
      targetId: hosp._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Hospital record removed (historical records preserved).' });
  } catch (err) {
    next(err);
  }
});

router.patch('/hospitals/:id/verify-facilities', async (req, res, next) => {
  try {
    const { facilityVerificationStatus, notes } = req.body;
    if (!['Pending Verification', 'Verified by Admin', 'Flagged for Review'].includes(facilityVerificationStatus)) {
      return res.status(400).json({ message: 'Invalid facility verification status.' });
    }
    const fac = await HospitalFacility.findOne({ hospitalId: req.params.id });
    if (!fac) return res.status(404).json({ message: 'Facility record not found.' });

    fac.facilityVerificationStatus = facilityVerificationStatus;
    fac.flaggedForReview = facilityVerificationStatus === 'Flagged for Review';
    if (notes !== undefined) fac.flagReason = notes;
    fac.reviewedByAdminId = req.user._id;
    fac.reviewedAt = new Date();
    await fac.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'HOSPITAL_FACILITIES_VERIFICATION_UPDATED',
      targetType: 'HospitalFacility',
      targetId: fac._id,
      details: { facilityVerificationStatus, notes },
      ipAddress: req.ip,
    });

    res.json({ message: `Hospital facilities marked "${facilityVerificationStatus}".`, facility: fac });
  } catch (err) {
    next(err);
  }
});

router.put('/hospitals/:id/facilities', async (req, res, next) => {
  try {
    let fac = await HospitalFacility.findOne({ hospitalId: req.params.id });
    if (!fac) fac = new HospitalFacility({ hospitalId: req.params.id });
    const { emergencyDepartmentOpen, emergencyBeds, icuBeds, ventilators, traumaCare, cardiacCare, maternityCare } = req.body;
    if (emergencyDepartmentOpen !== undefined) fac.emergencyDepartmentOpen = Boolean(emergencyDepartmentOpen);
    if (emergencyBeds) fac.emergencyBeds = emergencyBeds;
    if (icuBeds) fac.icuBeds = icuBeds;
    if (ventilators) fac.ventilators = ventilators;
    if (traumaCare !== undefined) fac.traumaCare = Boolean(traumaCare);
    if (cardiacCare !== undefined) fac.cardiacCare = Boolean(cardiacCare);
    if (maternityCare !== undefined) fac.maternityCare = Boolean(maternityCare);
    fac.updatedByStaffName = req.user.fullName;
    fac.updatedByStaffRole = 'System Admin';
    fac.lastUpdatedAt = new Date();
    fac.facilityVerificationStatus = 'Verified by Admin';
    fac.flaggedForReview = false;
    await fac.save();
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'HOSPITAL_FACILITIES_UPDATED_BY_ADMIN',
      targetType: 'HospitalFacility',
      targetId: fac._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Hospital facilities updated and verified by Admin.', facility: fac });
  } catch (err) {
    next(err);
  }
});

router.patch('/hospitals/:id/verify', async (req, res, next) => {
  try {
    const { verificationStatus, remarks, status } = req.body;
    const hosp = await Hospital.findById(req.params.id);
    if (!hosp) return res.status(404).json({ message: 'Hospital not found.' });

    if (verificationStatus && ['Pending', 'Approved', 'Rejected'].includes(verificationStatus)) {
      hosp.verificationStatus = verificationStatus;
      hosp.verificationRemarks = remarks || '';
      hosp.verifiedByAdminId = req.user._id;
      hosp.verifiedAt = new Date();
      await sendNotification({
        recipientId: hosp._id,
        recipientRole: 'hospital',
        title: `Hospital Verification ${verificationStatus}`,
        message:
          verificationStatus === 'Approved'
            ? 'Your hospital registration has been verified. You can now receive emergency dispatches.'
            : `Verification status: ${verificationStatus}. ${remarks || ''}`,
        type: 'verification',
      });
    }
    if (status && ['active', 'suspended'].includes(status)) {
      hosp.status = status;
    }
    await hosp.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'HOSPITAL_VERIFICATION_OR_STATUS_UPDATE',
      targetType: 'Hospital',
      targetId: hosp._id,
      details: { verificationStatus, status, remarks },
      ipAddress: req.ip,
    });

    res.json({ message: 'Hospital updated.', hospital: hosp });
  } catch (err) {
    next(err);
  }
});

router.post('/hospitals', async (req, res, next) => {
  try {
    const {
      hospitalName, registrationNumber, category, address, city, contactNumber, email,
      representativeName, representativePhone, lat, lng, password,
    } = req.body;
    const passwordHash = await bcrypt.hash(password || 'Pass@1234', 10);
    const hosp = await Hospital.create({
      hospitalName,
      registrationNumber: String(registrationNumber).toUpperCase(),
      category: category || 'Private',
      address,
      city: city || 'Indore',
      location: { type: 'Point', coordinates: [Number(lng) || 75.8577, Number(lat) || 22.7196] },
      contactNumber,
      email: String(email).toLowerCase(),
      passwordHash,
      authorisedRepresentative: {
        name: representativeName || 'Medical Superintendent',
        phone: representativePhone || contactNumber,
      },
      authorizedStaff: [
        { name: representativeName || 'Medical Superintendent', role: 'Hospital Admin', staffCode: 'STF-01', isAuthorized: true },
      ],
      verificationStatus: 'Approved',
      verifiedByAdminId: req.user._id,
      verifiedAt: new Date(),
    });
    await HospitalFacility.create({
      hospitalId: hosp._id,
      updatedByStaffName: req.user.fullName,
      updatedByStaffRole: 'System Admin',
      facilityVerificationStatus: 'Verified by Admin',
    });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'HOSPITAL_CREATED',
      targetType: 'Hospital',
      targetId: hosp._id,
      details: { hospitalName },
      ipAddress: req.ip,
    });
    res.status(201).json({ message: 'Hospital created and approved.', hospital: hosp });
  } catch (err) {
    next(err);
  }
});

// --- COMPLAINTS, WARNINGS, FINES & SUSPICIOUS SOS ---
router.get('/complaints', async (_req, res, next) => {
  try {
    const [complaints, flaggedRequests, reportedRatings, warnings] = await Promise.all([
      Complaint.find()
        .sort({ createdAt: -1 })
        .populate('tripId', 'tripCode currentStatus startedAt completedAt')
        .populate('requestId', 'requestCode emergencyType priority pickupAddress'),
      EmergencyRequest.find({ isSuspiciousFlagged: true })
        .sort({ createdAt: -1 })
        .populate('userId', 'fullName phone email status'),
      Rating.find({ reportedInappropriate: true })
        .populate('userId', 'fullName')
        .populate('driverId', 'fullName')
        .populate('hospitalId', 'hospitalName'),
      Warning.find().sort({ createdAt: -1 }).limit(50),
    ]);
    res.json({ complaints, flaggedRequests, reportedRatings, warnings });
  } catch (err) {
    next(err);
  }
});

router.post('/complaints/:id/action', async (req, res, next) => {
  try {
    const { status, remarks, issueWarning, fineAmount, suspendTarget } = req.body;
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: 'Complaint not found.' });

    if (status && ['Open', 'Under Investigation', 'Resolved', 'Dismissed'].includes(status)) {
      complaint.status = status;
    }

    const actionsTaken = [];
    if (issueWarning && complaint.againstId && complaint.againstRole) {
      const fine = Math.max(0, Number(fineAmount) || 0);
      await Warning.create({
        targetId: complaint.againstId,
        targetRole: complaint.againstRole,
        complaintId: complaint._id,
        reason: remarks || complaint.description,
        severity: suspendTarget ? 'Suspension' : fine > 0 ? 'Fine' : 'Warning',
        fineAmount: fine,
        issuedByAdminId: req.user._id,
        issuedByAdminName: req.user.fullName,
      });

      if (complaint.againstRole === 'driver') {
        await Driver.findByIdAndUpdate(complaint.againstId, {
          $inc: { warningsCount: 1, finesTotal: fine },
          ...(suspendTarget ? { status: 'suspended', suspensionReason: remarks || 'Suspended after complaint review', availabilityStatus: 'Offline' } : {}),
        });
      } else if (complaint.againstRole === 'user' && suspendTarget) {
        await User.findByIdAndUpdate(complaint.againstId, {
          status: 'suspended',
          suspensionReason: remarks || 'Suspended after complaint review',
        });
      }

      if (fine > 0) {
        await PaymentAndFine.create({
          invoiceNumber: `FINE-${Date.now().toString().slice(-6)}`,
          requestId: complaint.requestId,
          tripId: complaint.tripId,
          driverId: complaint.againstRole === 'driver' ? complaint.againstId : null,
          userId: complaint.againstRole === 'user' ? complaint.againstId : null,
          type: 'Penalty Fine',
          amount: fine,
          breakdown: { penaltyAmount: fine },
          status: 'Pending',
          notes: `Admin-approved fine (${complaint.complaintCode}): ${remarks || ''}`,
        });
      }

      await sendNotification({
        recipientId: complaint.againstId,
        recipientRole: complaint.againstRole,
        title: fine > 0 ? `Admin Warning & Fine (₹${fine})` : 'Admin Warning Notice',
        message: `${remarks || 'Administrative action recorded on complaint ' + complaint.complaintCode}`,
        type: 'warning',
      });
      actionsTaken.push(fine > 0 ? `Warning + Fine ₹${fine}` : 'Warning');
    }

    if (suspendTarget) actionsTaken.push('Account Suspended');
    complaint.actionHistory.push({
      action: actionsTaken.length ? actionsTaken.join(', ') : `Status -> ${complaint.status}`,
      remarks: remarks || '',
      adminId: req.user._id,
      adminName: req.user.fullName,
    });
    await complaint.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'COMPLAINT_ADMIN_ACTION',
      targetType: 'Complaint',
      targetId: complaint._id,
      details: { status: complaint.status, remarks, fineAmount, suspendTarget },
      ipAddress: req.ip,
    });

    res.json({ message: 'Complaint action recorded.', complaint });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/sos/:id/fraud-review (Business Rule #10: Admin reviews before imposing any penalty)
router.post('/sos/:id/fraud-review', async (req, res, next) => {
  try {
    const { decision, notes, penaltyAmount, suspendUser } = req.body;
    if (!['Cleared', 'Confirmed Fake SOS'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be Cleared or Confirmed Fake SOS.' });
    }
    const sosReq = await EmergencyRequest.findById(req.params.id);
    if (!sosReq) return res.status(404).json({ message: 'Emergency request not found.' });

    sosReq.fraudReviewStatus = decision;
    sosReq.fraudReviewNotes = notes || '';
    sosReq.reviewedByAdminId = req.user._id;
    await sosReq.save();

    if (decision === 'Confirmed Fake SOS') {
      const cfg = await getFareConfig();
      const fine = Number(penaltyAmount) > 0 ? Number(penaltyAmount) : cfg.defaultFakeSosPenalty;
      await Warning.create({
        targetId: sosReq.userId,
        targetRole: 'user',
        requestId: sosReq._id,
        reason: notes || `Confirmed false emergency SOS (${sosReq.requestCode})`,
        severity: suspendUser ? 'Suspension' : 'Fine',
        fineAmount: fine,
        issuedByAdminId: req.user._id,
        issuedByAdminName: req.user.fullName,
      });

      await PaymentAndFine.create({
        invoiceNumber: `SOS-FINE-${Date.now().toString().slice(-6)}`,
        requestId: sosReq._id,
        userId: sosReq.userId,
        type: 'Penalty Fine',
        amount: fine,
        breakdown: { penaltyAmount: fine },
        status: 'Pending',
        notes: `Admin-confirmed fake SOS penalty (${sosReq.requestCode})`,
      });

      if (suspendUser) {
        await User.findByIdAndUpdate(sosReq.userId, {
          status: 'suspended',
          suspensionReason: notes || 'Suspended for confirmed fake SOS misuse',
        });
      }

      await sendNotification({
        recipientId: sosReq.userId,
        recipientRole: 'user',
        title: 'Emergency Misuse Penalty Issued',
        message: `After admin review, SOS ${sosReq.requestCode} was classified as a false emergency. Approved fine: ₹${fine}.`,
        type: 'warning',
      });
    }

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'FRAUD_SOS_REVIEW',
      targetType: 'EmergencyRequest',
      targetId: sosReq._id,
      details: { decision, notes, penaltyAmount, suspendUser },
      ipAddress: req.ip,
    });

    res.json({ message: `SOS review saved as ${decision}.`, request: sosReq });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/ratings/:id/moderate
router.patch('/ratings/:id/moderate', async (req, res, next) => {
  try {
    const rating = await Rating.findByIdAndUpdate(
      req.params.id,
      {
        isHiddenByAdmin: Boolean(req.body.hide),
        adminReviewNote: req.body.note || '',
        reportedInappropriate: false,
      },
      { new: true }
    );
    if (!rating) return res.status(404).json({ message: 'Rating not found.' });
    await recomputeEntityRatings({
      driverId: rating.driverId,
      ambulanceId: rating.ambulanceId,
      hospitalId: rating.hospitalId,
    });
    res.json({ message: 'Rating moderation updated.', rating });
  } catch (err) {
    next(err);
  }
});

// --- FARE & FINE CONFIGURATION ---
router.get('/fare-config', async (_req, res, next) => {
  try {
    const config = await getFareConfig();
    res.json({ config });
  } catch (err) {
    next(err);
  }
});

router.put('/fare-config', async (req, res, next) => {
  try {
    const cfg = await getFareConfig();
    const fields = [
      'baseFare',
      'perKmRate',
      'highPrioritySurcharge',
      'criticalPrioritySurcharge',
      'alsEquipmentCharge',
      'cancellationFee',
      'defaultFakeSosPenalty',
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) cfg[f] = Math.max(0, Number(req.body[f]) || 0);
    }
    cfg.updatedByAdminId = req.user._id;
    cfg.updatedByAdminName = req.user.fullName;
    await cfg.save();

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'FARE_RULES_UPDATED',
      targetType: 'SystemConfig',
      targetId: cfg._id,
      details: cfg.toObject(),
      ipAddress: req.ip,
    });

    res.json({ message: 'Fare & fine rules updated and logged.', config: cfg });
  } catch (err) {
    next(err);
  }
});

// --- ANNOUNCEMENTS ---
router.post('/announcements', async (req, res, next) => {
  try {
    const { targetGroup, title, message } = req.body;
    if (!title || !message) {
      return res.status(400).json({ message: 'Title and message are required.' });
    }

    let recipients = [];
    if (targetGroup === 'users' || targetGroup === 'all') {
      const us = await User.find({ status: 'active' }).select('_id');
      recipients.push(...us.map((u) => ({ id: u._id, role: 'user' })));
    }
    if (targetGroup === 'drivers' || targetGroup === 'all') {
      const ds = await Driver.find({ status: 'active' }).select('_id');
      recipients.push(...ds.map((d) => ({ id: d._id, role: 'driver' })));
    }
    if (targetGroup === 'hospitals' || targetGroup === 'all') {
      const hs = await Hospital.find({ status: 'active' }).select('_id');
      recipients.push(...hs.map((h) => ({ id: h._id, role: 'hospital' })));
    }

    await Promise.all(
      recipients.map((r) =>
        sendNotification({
          recipientId: r.id,
          recipientRole: r.role,
          title,
          message,
          type: 'announcement',
        })
      )
    );

    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'ADMIN_BROADCAST_ANNOUNCEMENT',
      targetType: 'Notification',
      details: { targetGroup, title, count: recipients.length },
      ipAddress: req.ip,
    });

    res.json({ message: `Announcement sent to ${recipients.length} recipients.`, sentCount: recipients.length });
  } catch (err) {
    next(err);
  }
});

// --- REPORTS & EXPORTS ---
router.get('/reports/summary', async (_req, res, next) => {
  try {
    const [trips, requests, complaints, ratings, drivers, hospitals] = await Promise.all([
      Trip.find()
        .sort({ createdAt: -1 })
        .limit(200)
        .populate('userId', 'fullName')
        .populate('driverId', 'fullName')
        .populate('ambulanceId', 'registrationNumber type')
        .populate('hospitalId', 'hospitalName'),
      EmergencyRequest.find().sort({ createdAt: -1 }).limit(200),
      Complaint.find().sort({ createdAt: -1 }).limit(100),
      Rating.find().sort({ createdAt: -1 }).limit(100),
      Driver.find().select('fullName completedTrips totalTrips ratingAverage totalEarnings warningsCount finesTotal'),
      Hospital.find().select('hospitalName category ratingAverage ratingCount verificationStatus'),
    ]);

    res.json({ trips, requests, complaints, ratings, drivers, hospitals });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/export', async (req, res, next) => {
  try {
    const trips = await Trip.find()
      .sort({ createdAt: -1 })
      .populate('userId', 'fullName')
      .populate('driverId', 'fullName')
      .populate('ambulanceId', 'registrationNumber type')
      .populate('hospitalId', 'hospitalName')
      .populate('requestId', 'requestCode emergencyType priority');

    const header = ['TripCode', 'RequestCode', 'EmergencyType', 'Priority', 'Status', 'Patient', 'Driver', 'Ambulance', 'Hospital', 'Fare(INR)', 'CreatedAt'];
    const rows = trips.map((t) => [
      t.tripCode,
      t.requestId?.requestCode || '',
      t.requestId?.emergencyType || '',
      t.requestId?.priority || '',
      t.currentStatus,
      t.userId?.fullName || '',
      t.driverId?.fullName || '',
      t.ambulanceId ? `${t.ambulanceId.registrationNumber} (${t.ambulanceId.type})` : '',
      t.hospitalId?.hospitalName || '',
      t.finalFareBreakdown?.totalAmount || 0,
      new Date(t.createdAt).toISOString(),
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="smart-ambulance-trips-report.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// --- AUDIT LOGS ---
router.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(150);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

// --- IMPORT EXTERNAL DEMO RECORDS (RandomUser / FakerAPI / Mockaroo) ---
router.post('/seed-external-demo', async (req, res, next) => {
  try {
    const { fetchExternalDemoEnrichment } = require('../services/externalDataService');
    const ext = await fetchExternalDemoEnrichment(4);
    const passwordHash = await bcrypt.hash('Pass@1234', 10);
    let added = 0;
    for (let i = 0; i < ext.randomUsers.length; i += 1) {
      const ru = ext.randomUsers[i];
      const exists = await User.findOne({ email: ru.email });
      if (!exists) {
        await User.create({
          fullName: ru.fullName,
          profilePicture: ru.avatar,
          phone: ru.phone || `+91-90009${Date.now().toString().slice(-5)}${i}`,
          email: ru.email,
          passwordHash,
          dateOfBirth: ru.dob,
          age: ru.age,
          gender: ru.gender,
          address: `${ru.city}, ${ru.state}, India`,
          bloodGroup: 'O+',
          aadhaar: {
            maskedNumber: `XXXX-XXXX-${1000 + i}`,
            lastFour: String(1000 + i),
            consentGiven: true,
            consentTimestamp: new Date(),
            verificationStatus: 'Verification Pending',
          },
        });
        added += 1;
      }
    }
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'EXTERNAL_RECORDS_IMPORT',
      targetType: 'User',
      details: { added, sources: ext.sourcesUsed },
      ipAddress: req.ip,
    });
    res.json({ message: `Imported ${added} profile record(s).`, sourcesUsed: ext.sourcesUsed });
  } catch (err) {
    next(err);
  }
});

// --- EMERGENCY REQUESTS, TRIPS, COMPLAINTS & NOTIFICATIONS MANAGEMENT ---
router.get('/records', async (_req, res, next) => {
  try {
    const Notification = require('../models/Notification');
    const [requests, trips, notifications] = await Promise.all([
      EmergencyRequest.find({ isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('userId', 'fullName phone')
        .populate('assignedDriverId', 'fullName phone')
        .populate('assignedAmbulanceId', 'registrationNumber type'),
      Trip.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('userId', 'fullName')
        .populate('driverId', 'fullName')
        .populate('ambulanceId', 'registrationNumber type')
        .populate('hospitalId', 'hospitalName'),
      Notification.find().sort({ createdAt: -1 }).limit(80),
    ]);
    res.json({ requests, trips, notifications });
  } catch (err) {
    next(err);
  }
});

router.delete('/requests/:id', async (req, res, next) => {
  try {
    const doc = await EmergencyRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Emergency request not found.' });
    if (doc.status === 'Completed') {
      return res.status(400).json({ message: 'Completed emergency history is preserved and cannot be deleted.' });
    }
    doc.isDeleted = true;
    await doc.save();
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'EMERGENCY_REQUEST_SOFT_DELETED',
      targetType: 'EmergencyRequest',
      targetId: doc._id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Emergency request archived.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/complaints/:id', async (req, res, next) => {
  try {
    const c = await Complaint.findByIdAndDelete(req.params.id);
    if (!c) return res.status(404).json({ message: 'Complaint not found.' });
    await recordAudit({
      actorId: req.user._id,
      actorRole: 'admin',
      actorName: req.user.fullName,
      action: 'COMPLAINT_DELETED',
      targetType: 'Complaint',
      targetId: req.params.id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Complaint removed.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/notifications/:id', async (req, res, next) => {
  try {
    const Notification = require('../models/Notification');
    await Notification.findByIdAndDelete(req.params.id);
    res.json({ message: 'Notification removed.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
