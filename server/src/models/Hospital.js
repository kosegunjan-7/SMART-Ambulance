const mongoose = require('mongoose');
const { aadhaarSchema, geoPointSchema } = require('./sharedSchemas');

const hospitalSchema = new mongoose.Schema(
  {
    hospitalName: { type: String, required: true, trim: true },
    logoUrl: { type: String, default: '' },
    registrationNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    category: { type: String, enum: ['Government', 'Private'], required: true },
    address: { type: String, required: true, trim: true },
    location: { type: geoPointSchema, default: () => ({ type: 'Point', coordinates: [77.21, 28.62] }) },
    contactNumber: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    authorisedRepresentative: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
    },
    supportingDocs: { type: [String], default: [] },
    aadhaar: { type: aadhaarSchema, default: () => ({}) },
    departments: { type: [String], default: ['Emergency', 'General Medicine'] },
    workingHours: { type: String, default: '24/7 Emergency Services' },
    emergencyContact: { type: String, default: '' },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    verificationRemarks: { type: String, default: '' },
    verifiedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    verifiedAt: { type: Date },
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    preferredLanguage: { type: String, enum: ['en', 'hi'], default: 'en' },
    otpCodeHash: { type: String, default: '' },
    otpExpiresAt: { type: Date },
    otpPurpose: { type: String, default: '' },
  },
  { timestamps: true }
);

hospitalSchema.index({ location: '2dsphere' });
hospitalSchema.index({ verificationStatus: 1, category: 1 });

module.exports = mongoose.model('Hospital', hospitalSchema);
