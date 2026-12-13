const mongoose = require('mongoose');
const { aadhaarSchema } = require('./sharedSchemas');

const adminSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    profilePicture: { type: String, default: '' },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    department: { type: String, default: 'Central Emergency Operations' },
    aadhaar: { type: aadhaarSchema, default: () => ({}) },
    twoFactorEnabled: { type: Boolean, default: false },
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

module.exports = mongoose.model('Admin', adminSchema);
