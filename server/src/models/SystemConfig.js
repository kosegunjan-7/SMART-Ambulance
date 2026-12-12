const mongoose = require('mongoose');

const systemConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'fare_rules' },
    baseFare: { type: Number, default: 250, min: 0 },
    perKmRate: { type: Number, default: 25, min: 0 },
    highPrioritySurcharge: { type: Number, default: 100, min: 0 },
    criticalPrioritySurcharge: { type: Number, default: 200, min: 0 },
    alsEquipmentCharge: { type: Number, default: 300, min: 0 },
    cancellationFee: { type: Number, default: 150, min: 0 },
    defaultFakeSosPenalty: { type: Number, default: 500, min: 0 },
    updatedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    updatedByAdminName: { type: String, default: 'System Default' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SystemConfig', systemConfigSchema);
