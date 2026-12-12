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
      User.countDocuments(),
      Driver.countDocuments(),
      Ambulance.countDocuments({ isActive: true }),
      Ambulance.countDocuments({ status: 'Available', isActive: true }),
      Ambulance.countDocuments({ status: 'Busy', isActive: true }),
      Ambulance.countDocuments({ status: { $in: ['Offline', 'Maintenance'] }, isActive: true }),
      Hospital.countDocuments(),
      EmergencyRequest.countDocuments({ status: { $in: ['Pending Allocation', 'Awaiting Driver', 'Assigned', 'In Progress'] } }),
      Trip.countDocuments({ currentStatus: 'Trip Completed' }),
      Driver.countDocuments({ verificationStatus: 'Pending' }),
      Hospital.countDocuments({ verificationStatus: 'Pending' }),
      Complaint.countDocuments(),
      EmergencyRequest.countDocuments({ isSuspiciousFlagged: true, fraudReviewStatus: 'Pending Review' }),
      EmergencyRequest.find().sort({ createdAt: -1 }).limit(100).lean(),
      Trip.find({ currentStatus: 'Trip Completed' }).sort({ createdAt: -1 }).limit(100).lean(),
      Hospital.find({ verificationStatus: 'Approved' }).select('hospitalName ratingAverage ratingCount').lean(),
      Driver.find({ verificationStatus: 'Approved' }).select('fullName completedTrips ratingAverage totalEarnings').lean(),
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

    const avgEta = allTrips.length
      ? Math.round(allTrips.reduce((s, t) => s + (t.estimatedDistanceKm || 4) * 1.9, 0) / allTrips.length)
      : 8;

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
        avgResponseMinutes: avgEta,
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
      Ambulance.find({ isActive: true }).populate('driverId', 'fullName phone verificationStatus availabilityStatus ratingAverage'),
      EmergencyRequest.find({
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
      Hospital.find({ status: 'active' }).select('hospitalName category address location verificationStatus ratingAverage'),
    ]);
    res.json({ ambulances, activeRequests, activeTrips, hospitals });
  } catch (err) {
    next(err);
  }
});

// --- USERS MANAGEMENT ---
router.get('/users', async (_req, res, next) => {
  try {
    const users = await User.find().select('-passwordHash -otpCodeHash').sort({ createdAt: -1 });
    res.json({ users });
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

// --- DRIVERS & AMBULANCES MANAGEMENT ---
router.get('/drivers', async (_req, res, next) => {
  try {
    const drivers = await Driver.find().select('-passwordHash -otpCodeHash').populate('ambulanceId').sort({ createdAt: -1 });
    const ambulances = await Ambulance.find().populate('driverId', 'fullName phone verificationStatus').sort({ createdAt: -1 });
    res.json({ drivers, ambulances });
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
    const { registrationNumber, type, modelName, driverId, lat, lng, equipment } = req.body;
    const amb = await Ambulance.create({
      registrationNumber: String(registrationNumber).toUpperCase(),
      type: type === 'ALS' ? 'ALS' : 'BLS',
      modelName: modelName || 'Emergency Ambulance',
      driverId: driverId || null,
      status: driverId ? 'Available' : 'Offline',
      location: { type: 'Point', coordinates: [Number(lng) || 77.21, Number(lat) || 28.62] },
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
    const amb = await Ambulance.findById(req.params.id);
    if (!amb) return res.status(404).json({ message: 'Ambulance not found.' });
    const { registrationNumber, type, modelName, status, isActive, driverId, equipment } = req.body;
    if (registrationNumber) amb.registrationNumber = registrationNumber.toUpperCase();
    if (type) amb.type = type;
    if (modelName) amb.modelName = modelName;
    if (status) amb.status = status;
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
      details: { status: amb.status, isActive: amb.isActive },
      ipAddress: req.ip,
    });
    res.json({ message: 'Ambulance updated.', ambulance: amb });
  } catch (err) {
    next(err);
  }
});

// --- HOSPITALS MANAGEMENT ---
router.get('/hospitals', async (_req, res, next) => {
  try {
    const hospitals = await Hospital.find().select('-passwordHash -otpCodeHash').sort({ createdAt: -1 }).lean();
    const facilities = await HospitalFacility.find().lean();
    const facMap = new Map(facilities.map((f) => [String(f.hospitalId), f]));
    res.json({
      hospitals: hospitals.map((h) => ({ ...h, facility: facMap.get(String(h._id)) || null })),
    });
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
      hospitalName, registrationNumber, category, address, contactNumber, email,
      representativeName, representativePhone, lat, lng, password,
    } = req.body;
    const passwordHash = await bcrypt.hash(password || 'Demo@1234', 10);
    const hosp = await Hospital.create({
      hospitalName,
      registrationNumber: String(registrationNumber).toUpperCase(),
      category: category || 'Private',
      address,
      location: { type: 'Point', coordinates: [Number(lng) || 77.21, Number(lat) || 28.62] },
      contactNumber,
      email: String(email).toLowerCase(),
      passwordHash,
      authorisedRepresentative: {
        name: representativeName || 'Medical Superintendent',
        phone: representativePhone || contactNumber,
      },
      verificationStatus: 'Approved',
      verifiedByAdminId: req.user._id,
      verifiedAt: new Date(),
    });
    await HospitalFacility.create({
      hospitalId: hosp._id,
      updatedByStaffName: req.user.fullName,
      isSimulatedDemo: true,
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

module.exports = router;
