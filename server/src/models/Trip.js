const mongoose = require('mongoose');
const { geoPointSchema } = require('./sharedSchemas');

const TRIP_STATUSES = [
  'Driver Accepted',
  'Ambulance On the Way',
  'Driver Reached Pickup Location',
  'Patient Onboard',
  'Reached Hospital',
  'Trip Completed',
  'Cancelled',
];

const tripSchema = new mongoose.Schema(
  {
    tripCode: { type: String, required: true, unique: true },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', required: true },
    ambulanceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ambulance', required: true },
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
    hospitalDecision: {
      type: String,
      enum: ['Pending', 'Accepted', 'Rejected'],
      default: 'Pending',
    },
    hospitalDecisionAt: { type: Date },
    hospitalDecisionNote: { type: String, default: '' },
    currentStatus: {
      type: String,
      enum: TRIP_STATUSES,
      default: 'Driver Accepted',
    },
    pickupLocation: { type: geoPointSchema, required: true },
    hospitalLocation: { type: geoPointSchema },
    currentAmbulanceLocation: { type: geoPointSchema },
    estimatedDistanceKm: { type: Number, default: 0 },
    estimatedEtaMinutes: { type: Number, default: 0 },
    finalFareBreakdown: {
      baseFare: { type: Number, default: 0 },
      distanceCharge: { type: Number, default: 0 },
      prioritySurcharge: { type: Number, default: 0 },
      equipmentCharge: { type: Number, default: 0 },
      cancellationFee: { type: Number, default: 0 },
      totalAmount: { type: Number, default: 0 },
    },
    shareMedicalHistoryConsent: { type: Boolean, default: false },
    shareToken: { type: String, index: true },
    shareTokenExpiresAt: { type: Date },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

tripSchema.index({ userId: 1, createdAt: -1 });
tripSchema.index({ driverId: 1, currentStatus: 1 });
tripSchema.index({ hospitalId: 1, currentStatus: 1 });

module.exports = mongoose.model('Trip', tripSchema);
module.exports.TRIP_STATUSES = TRIP_STATUSES;
