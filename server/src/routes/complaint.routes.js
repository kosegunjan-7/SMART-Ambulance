const express = require('express');
const Complaint = require('../models/Complaint');
const Admin = require('../models/Admin');
const { authenticate, requireRole } = require('../middleware/auth');
const { sendNotification } = require('../services/notificationService');

const router = express.Router();
router.use(authenticate);

// POST /api/complaints
router.post('/', requireRole('user', 'driver', 'hospital'), async (req, res, next) => {
  try {
    const { tripId, requestId, againstId, againstRole, category, description, supportingInfo } = req.body;
    if (!description || !String(description).trim()) {
      return res.status(400).json({ message: 'Complaint description is required.' });
    }

    const complaintCode = `CMP-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const complaint = await Complaint.create({
      complaintCode,
      tripId: tripId || null,
      requestId: requestId || null,
      submittedById: req.user._id,
      submittedByRole: req.role,
      submittedByName: req.user.fullName || req.user.hospitalName || 'Portal User',
      againstId: againstId || null,
      againstRole: againstRole || '',
      category: category || 'Other',
      description,
      supportingInfo: supportingInfo || '',
      status: 'Open',
    });

    const admins = await Admin.find().select('_id');
    await Promise.all(
      admins.map((a) =>
        sendNotification({
          recipientId: a._id,
          recipientRole: 'admin',
          title: 'New Complaint Submitted',
          message: `${complaintCode} (${complaint.category}) submitted by ${complaint.submittedByName}.`,
          type: 'system',
        })
      )
    );

    res.status(201).json({ message: 'Complaint submitted for investigation.', complaint });
  } catch (err) {
    next(err);
  }
});

// GET /api/complaints/mine
router.get('/mine', async (req, res, next) => {
  try {
    const complaints = await Complaint.find({
      submittedById: req.user._id,
      submittedByRole: req.role,
    }).sort({ createdAt: -1 });
    res.json({ complaints });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
