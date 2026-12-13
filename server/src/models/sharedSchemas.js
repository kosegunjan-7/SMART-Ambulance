const mongoose = require('mongoose');

const aadhaarSchema = new mongoose.Schema(
  {
    maskedNumber: { type: String, default: '' }, // Format: XXXX-XXXX-1234 (never store full 12 digits)
    lastFour: { type: String, default: '' },
    consentGiven: { type: Boolean, default: false },
    consentTimestamp: { type: Date },
    verificationStatus: {
      type: String,
      enum: ['Not Verified', 'Verification Pending', 'Verified', 'Verification Failed'],
      default: 'Not Verified',
    },
    verificationNote: {
      type: String,
      default: 'Development verification flow only (not connected to official UIDAI APIs).',
    },
  },
  { _id: false }
);

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number], // [longitude, latitude] (Indore default)
      default: [75.8577, 22.7196],
    },
  },
  { _id: false }
);

module.exports = { aadhaarSchema, geoPointSchema };
