const mongoose = require('mongoose');

const aadhaarSchema = new mongoose.Schema(
  {
    maskedNumber: { type: String, default: '' }, // Format: XXXX-XXXX-1234 (never store full 12 digits)
    lastFour: { type: String, default: '' },
    consentGiven: { type: Boolean, default: false },
    consentTimestamp: { type: Date },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Verified (Demo)', 'Rejected'],
      default: 'Pending',
    },
    verificationNote: {
      type: String,
      default: 'Mock demo verification only (not official UIDAI verification).',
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
      type: [Number], // [longitude, latitude]
      default: [77.209, 28.6139],
    },
  },
  { _id: false }
);

module.exports = { aadhaarSchema, geoPointSchema };
