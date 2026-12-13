const mongoose = require('mongoose');
const { aadhaarSchema, geoPointSchema } = require('./sharedSchemas');

const hospitalSchema = new mongoose.Schema(
  {
    hospitalName: { type: String, required: true, trim: true },
    logoUrl: { type: String, default: '' },
    registrationNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    category: { type: String, enum: ['Government', 'Private'], required: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, default: 'Indore', trim: true },
    dataSource: { type: String, default: 'Registered' },
    location: { type: geoPointSchema, default: () => ({ type: 'Point', coordinates: [75.8577, 22.7196] }) },
    contactNumber: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    authorisedRepresentative: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
    },
    authorizedStaff: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          role: { type: String, enum: ['Hospital Admin', 'Emergency Doctor', 'Duty Officer', 'Head Nurse'], default: 'Duty Officer' },
          staffCode: { type: String, default: '' },
          isAuthorized: { type: Boolean, default: true },
        },
      ],
      default: [],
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
    isDeleted: { type: Boolean, default: false },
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

hospitalSchema.index({ location: '2dsphere' });
hospitalSchema.index({ verificationStatus: 1, category: 1 });

module.exports = mongoose.model('Hospital', hospitalSchema);
