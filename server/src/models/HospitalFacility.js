const mongoose = require('mongoose');

const facilityUpdateLogSchema = new mongoose.Schema(
  {
    staffName: { type: String, required: true },
    staffRole: { type: String, default: 'Duty Officer' },
    summary: { type: String, required: true },
    flagged: { type: Boolean, default: false },
    flagReason: { type: String, default: '' },
    reviewStatus: {
      type: String,
      enum: ['Pending Review', 'Approved', 'Flagged'],
      default: 'Pending Review',
    },
    reviewedBy: { type: String, default: '' },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const hospitalFacilitySchema = new mongoose.Schema(
  {
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true, unique: true },
    emergencyDepartmentOpen: { type: Boolean, default: true },
    emergencyBeds: {
      total: { type: Number, default: 0, min: 0 },
      available: { type: Number, default: 0, min: 0 },
    },
    icuBeds: {
      total: { type: Number, default: 0, min: 0 },
      available: { type: Number, default: 0, min: 0 },
    },
    ventilators: {
      total: { type: Number, default: 0, min: 0 },
      available: { type: Number, default: 0, min: 0 },
    },
    traumaCare: { type: Boolean, default: false },
    cardiacCare: { type: Boolean, default: false },
    maternityCare: { type: Boolean, default: false },
    otherFacilities: { type: [String], default: [] },
    lastUpdatedAt: { type: Date, default: Date.now },
    updatedByStaffName: { type: String, default: 'Hospital Coordinator' },
    updatedByStaffRole: { type: String, default: 'Hospital Admin' },
    facilityVerificationStatus: {
      type: String,
      enum: ['Pending Verification', 'Verified by Admin', 'Flagged for Review'],
      default: 'Pending Verification',
    },
    flaggedForReview: { type: Boolean, default: false },
    flagReason: { type: String, default: '' },
    reviewedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    reviewedAt: { type: Date },
    updateHistory: { type: [facilityUpdateLogSchema], default: [] },
  },
  { timestamps: true }
);

hospitalFacilitySchema.index({ emergencyDepartmentOpen: 1, lastUpdatedAt: -1 });
hospitalFacilitySchema.index({ facilityVerificationStatus: 1 });

module.exports = mongoose.model('HospitalFacility', hospitalFacilitySchema);
