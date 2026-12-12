const mongoose = require('mongoose');
const { geoPointSchema } = require('./sharedSchemas');

const suspiciousFlagSchema = new mongoose.Schema(
  {
    rule: { type: String, required: true },
    description: { type: String, required: true },
    flaggedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const emergencyRequestSchema = new mongoose.Schema(
  {
    requestCode: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    bookingForSelf: { type: Boolean, default: true },
    patientName: { type: String, required: true, trim: true },
    patientPhone: { type: String, required: true, trim: true },
    patientAge: { type: Number },
    patientGender: { type: String, default: 'Prefer not to say' },
    emergencyType: {
      type: String,
      enum: [
        'Accident',
        'Cardiac Emergency',
        'Pregnancy Emergency',
        'General Medical Emergency',
        'Other',
      ],
      required: true,
    },
    otherDescription: { type: String, default: '', trim: true },
    priority: {
      type: String,
      enum: ['Normal', 'High', 'Critical'],
      default: 'High',
    },
    pickupAddress: { type: String, required: true, trim: true },
    pickupLocation: { type: geoPointSchema, required: true },
    shareMedicalHistoryConsent: { type: Boolean, default: false },
    preferredHospitalCategory: {
      type: String,
      enum: ['Any', 'Government', 'Private'],
      default: 'Any',
    },
    preferredAmbulanceType: {
      type: String,
      enum: ['Auto', 'BLS', 'ALS'],
      default: 'Auto',
    },
    estimatedFareBreakdown: {
      baseFare: { type: Number, default: 0 },
      distanceCharge: { type: Number, default: 0 },
      prioritySurcharge: { type: Number, default: 0 },
      equipmentCharge: { type: Number, default: 0 },
      totalEstimatedFare: { type: Number, default: 0 },
      estimatedDistanceKm: { type: Number, default: 0 },
      ambulanceType: { type: String, default: 'BLS' },
    },
    paymentDeferredForCritical: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        'Pending Allocation',
        'Awaiting Driver',
        'Assigned',
        'In Progress',
        'Completed',
        'Cancelled',
        'No Driver Available',
      ],
      default: 'Pending Allocation',
    },
    assignedAmbulanceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ambulance', default: null },
    assignedDriverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', default: null },
    recommendedHospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
    hospitalRecommendationReason: { type: String, default: '' },
    allocationReason: { type: String, default: '' },
    rejectedByDriverIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Driver' }],
    driverOfferExpiresAt: { type: Date },
    cancellationDetails: {
      cancelledByRole: { type: String, default: '' },
      reason: { type: String, default: '' },
      cancellationFee: { type: Number, default: 0 },
      cancelledAt: { type: Date },
    },
    suspiciousFlags: { type: [suspiciousFlagSchema], default: [] },
    isSuspiciousFlagged: { type: Boolean, default: false },
    fraudReviewStatus: {
      type: String,
      enum: ['None', 'Pending Review', 'Cleared', 'Confirmed Fake SOS'],
      default: 'None',
    },
    fraudReviewNotes: { type: String, default: '' },
    reviewedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true }
);

emergencyRequestSchema.index({ pickupLocation: '2dsphere' });
emergencyRequestSchema.index({ userId: 1, createdAt: -1 });
emergencyRequestSchema.index({ status: 1, priority: 1 });
emergencyRequestSchema.index({ isSuspiciousFlagged: 1, fraudReviewStatus: 1 });

module.exports = mongoose.model('EmergencyRequest', emergencyRequestSchema);
