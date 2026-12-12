const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, required: true },
    recipientRole: { type: String, enum: ['user', 'driver', 'hospital', 'admin'], required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: {
      type: String,
      enum: ['sos', 'trip', 'verification', 'warning', 'announcement', 'hospital', 'fraud', 'system'],
      default: 'system',
    },
    relatedTripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null },
    relatedRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyRequest', default: null },
    isRead: { type: Boolean, default: false },
    channel: { type: String, enum: ['in-app', 'mock-sms', 'mock-email'], default: 'in-app' },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientId: 1, recipientRole: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
