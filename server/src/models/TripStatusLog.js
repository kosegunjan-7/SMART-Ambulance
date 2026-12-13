const mongoose = require('mongoose');
const { geoPointSchema } = require('./sharedSchemas');

const tripStatusLogSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyRequest', required: true },
    status: { type: String, required: true },
    updatedById: { type: mongoose.Schema.Types.ObjectId, required: true },
    updatedByRole: { type: String, enum: ['user', 'driver', 'hospital', 'admin', 'system'], required: true },
    note: { type: String, default: '' },
    location: { type: geoPointSchema },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

tripStatusLogSchema.index({ requestId: 1, timestamp: 1 });
tripStatusLogSchema.index({ tripId: 1, timestamp: 1 });

module.exports = mongoose.model('TripStatusLog', tripStatusLogSchema);
