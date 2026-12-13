const mongoose = require('mongoose');
const { aadhaarSchema } = require('./sharedSchemas');

const emergencyContactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    relation: { type: String, default: 'Family', trim: true },
    phone: { type: String, required: true, trim: true },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    profilePicture: { type: String, default: '' },
    phone: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    dateOfBirth: { type: Date },
    age: { type: Number, min: 0, max: 130 },
    gender: { type: String, enum: ['Male', 'Female', 'Other', 'Prefer not to say'], default: 'Prefer not to say' },
    address: { type: String, default: '', trim: true },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
      default: 'Unknown',
    },
    aadhaar: { type: aadhaarSchema, default: () => ({}) },
    emergencyContacts: { type: [emergencyContactSchema], default: [] },
    accountVerified: { type: Boolean, default: true },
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

userSchema.index({ status: 1 });

module.exports = mongoose.model('User', userSchema);
