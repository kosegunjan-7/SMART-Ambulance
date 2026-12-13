const mongoose = require('mongoose');
const { geoPointSchema } = require('./sharedSchemas');

const ambulanceSchema = new mongoose.Schema(
  {
    registrationNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['BLS', 'ALS'], default: 'BLS' },
    modelName: { type: String, required: true, trim: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', default: null },
    city: { type: String, default: 'Indore', trim: true },
    allowBlsFallback: { type: Boolean, default: false },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Approved',
    },
    status: {
      type: String,
      enum: ['Available', 'Busy', 'Offline', 'Maintenance'],
      default: 'Offline',
    },
    isDeleted: { type: Boolean, default: false },
    equipment: {
      oxygenCylinder: { type: Boolean, default: true },
      defibrillator: { type: Boolean, default: false },
      stretcher: { type: Boolean, default: true },
      ventilator: { type: Boolean, default: false },
      firstAid: { type: Boolean, default: true },
      otherEquipment: { type: [String], default: [] },
    },
    location: { type: geoPointSchema, default: () => ({ type: 'Point', coordinates: [77.209, 28.6139] }) },
    locationUpdatedAt: { type: Date, default: Date.now },
    isSimulatedDemo: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

ambulanceSchema.index({ location: '2dsphere' });
ambulanceSchema.index({ status: 1, type: 1, isActive: 1 });

module.exports = mongoose.model('Ambulance', ambulanceSchema);
