const mongoose = require('mongoose');

const facilityUpdateLogSchema = new mongoose.Schema(
  {
    staffName: { type: String, required: true },
    summary: { type: String, required: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const hospitalFacilitySchema = new mongoose.Schema(
  {
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true, unique: true },
    emergencyDepartmentOpen: { type: Boolean, default: true },
    emergencyBeds: {
      total: { type: Number, default: 20, min: 0 },
      available: { type: Number, default: 10, min: 0 },
    },
    icuBeds: {
      total: { type: Number, default: 10, min: 0 },
      available: { type: Number, default: 4, min: 0 },
    },
    ventilators: {
      total: { type: Number, default: 6, min: 0 },
      available: { type: Number, default: 3, min: 0 },
    },
    traumaCare: { type: Boolean, default: false },
    cardiacCare: { type: Boolean, default: false },
    maternityCare: { type: Boolean, default: false },
    otherFacilities: { type: [String], default: [] },
    lastUpdatedAt: { type: Date, default: Date.now },
    updatedByStaffName: { type: String, default: 'Duty Coordinator' },
    isSimulatedDemo: { type: Boolean, default: true },
    updateHistory: { type: [facilityUpdateLogSchema], default: [] },
  },
  { timestamps: true }
);

hospitalFacilitySchema.index({ emergencyDepartmentOpen: 1, lastUpdatedAt: -1 });

module.exports = mongoose.model('HospitalFacility', hospitalFacilitySchema);
