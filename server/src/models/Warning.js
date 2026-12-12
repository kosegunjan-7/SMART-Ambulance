const mongoose = require('mongoose');

const warningSchema = new mongoose.Schema(
  {
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    targetRole: { type: String, enum: ['user', 'driver', 'hospital'], required: true },
    targetName: { type: String, default: '' },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyRequest', default: null },
    reason: { type: String, required: true, trim: true },
    severity: { type: String, enum: ['Warning', 'Fine', 'Suspension'], default: 'Warning' },
    fineAmount: { type: Number, default: 0, min: 0 },
    issuedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
    issuedByAdminName: { type: String, required: true },
    acknowledged: { type: Boolean, default: false },
  },
  { timestamps: true }
);

warningSchema.index({ targetId: 1, targetRole: 1, createdAt: -1 });

module.exports = mongoose.model('Warning', warningSchema);
