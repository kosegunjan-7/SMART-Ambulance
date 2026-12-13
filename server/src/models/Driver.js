const mongoose = require('mongoose');
const { aadhaarSchema } = require('./sharedSchemas');

const driverSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    profilePicture: { type: String, default: '' },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    dateOfBirth: { type: Date, required: true },
    age: { type: Number, min: 18, max: 90 },
    gender: { type: String, enum: ['Male', 'Female', 'Other', 'Prefer not to say'], default: 'Male' },
    address: { type: String, default: '', trim: true },
    drivingLicenceNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    drivingLicenceDoc: { type: String, default: '' },
    vehicleRcDoc: { type: String, default: '' },
    aadhaar: { type: aadhaarSchema, default: () => ({}) },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    verificationRemarks: { type: String, default: '' },
    verifiedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    verifiedAt: { type: Date },
    availabilityStatus: {
      type: String,
      enum: ['Available', 'Busy', 'Offline'],
      default: 'Offline',
    },
    manualOffline: { type: Boolean, default: false },
    ambulanceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ambulance' },
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    totalTrips: { type: Number, default: 0 },
    completedTrips: { type: Number, default: 0 },
    rejectedRequestsCount: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
    warningsCount: { type: Number, default: 0 },
    finesTotal: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    isDeleted: { type: Boolean, default: false },
    suspensionReason: { type: String, default: '' },
    preferredLanguage: {
      type: String,
      enum: ['en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'pa'],
      default: 'en',
    },
    otpCodeHash: { type: String, default: '' },
    otpExpiresAt: { type: Date },
    otpPurpose: { type: String, default: '' },
  },
  { timestamps: true }
);

driverSchema.index({ verificationStatus: 1, availabilityStatus: 1 });

module.exports = mongoose.model('Driver', driverSchema);
