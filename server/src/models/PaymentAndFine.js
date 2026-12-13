const mongoose = require('mongoose');

const paymentAndFineSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyRequest', default: null },
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', default: null },
    type: {
      type: String,
      enum: ['Trip Fare', 'Cancellation Fee', 'Penalty Fine'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    breakdown: {
      baseFare: { type: Number, default: 0 },
      distanceCharge: { type: Number, default: 0 },
      prioritySurcharge: { type: Number, default: 0 },
      equipmentCharge: { type: Number, default: 0 },
      cancellationFee: { type: Number, default: 0 },
      penaltyAmount: { type: Number, default: 0 },
    },
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Paid (Demo)', 'Waived', 'Deferred (Critical)'],
      default: 'Pending',
    },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

paymentAndFineSchema.index({ userId: 1, createdAt: -1 });
paymentAndFineSchema.index({ driverId: 1, createdAt: -1 });

module.exports = mongoose.model('PaymentAndFine', paymentAndFineSchema);
