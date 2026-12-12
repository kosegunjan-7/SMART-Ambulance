const mongoose = require('mongoose');

const ratingSchema = new mongoose.Schema(
  {
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', required: true },
    ambulanceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ambulance', required: true },
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
    driverRating: { type: Number, min: 1, max: 5, required: true },
    ambulanceRating: { type: Number, min: 1, max: 5, required: true },
    hospitalRating: { type: Number, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
    reportedInappropriate: { type: Boolean, default: false },
    reportReason: { type: String, default: '' },
    adminReviewNote: { type: String, default: '' },
    isHiddenByAdmin: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ratingSchema.index({ driverId: 1, createdAt: -1 });
ratingSchema.index({ hospitalId: 1, createdAt: -1 });

module.exports = mongoose.model('Rating', ratingSchema);
