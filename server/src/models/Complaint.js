const mongoose = require('mongoose');

const complaintActionSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    remarks: { type: String, default: '' },
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    adminName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintCode: { type: String, required: true, unique: true },
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyRequest', default: null },
    submittedById: { type: mongoose.Schema.Types.ObjectId, required: true },
    submittedByRole: { type: String, enum: ['user', 'driver', 'hospital'], required: true },
    submittedByName: { type: String, default: '' },
    againstId: { type: mongoose.Schema.Types.ObjectId, default: null },
    againstRole: { type: String, enum: ['user', 'driver', 'hospital', 'system', ''], default: '' },
    category: {
      type: String,
      enum: [
        'Delayed Response',
        'Driver Behavior',
        'Hospital Refusal / Care',
        'Billing / Fare Dispute',
        'Fake SOS Report',
        'Inappropriate Review',
        'Other',
      ],
      default: 'Other',
    },
    description: { type: String, required: true, trim: true },
    supportingInfo: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['Open', 'Under Investigation', 'Resolved', 'Dismissed'],
      default: 'Open',
    },
    actionHistory: { type: [complaintActionSchema], default: [] },
  },
  { timestamps: true }
);

complaintSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Complaint', complaintSchema);
