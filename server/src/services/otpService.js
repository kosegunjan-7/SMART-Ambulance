const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const env = require('../config/env');

function generateOtpCode() {
  return String(crypto.randomInt(100000, 999999));
}

async function issueMockOtp(account, purpose = 'verification') {
  const code = generateOtpCode();
  const hash = await bcrypt.hash(code, 8);
  account.otpCodeHash = hash;
  account.otpExpiresAt = new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000);
  account.otpPurpose = purpose;
  await account.save();

  // Mock SMS/Email log for demonstration
  console.log(`[MOCK OTP][${purpose}] Recipient=${account.email || account.phone} Code=${code}`);
  return {
    code,
    expiresAt: account.otpExpiresAt,
    demoNotice: 'Mock OTP service for demonstration (no real SMS/email dispatched).',
  };
}

async function verifyMockOtp(account, code, expectedPurpose) {
  if (!account.otpCodeHash || !account.otpExpiresAt) {
    return { valid: false, reason: 'No active OTP found. Please request a new OTP.' };
  }
  if (expectedPurpose && account.otpPurpose !== expectedPurpose) {
    return { valid: false, reason: 'OTP purpose mismatch. Please request a new OTP.' };
  }
  if (new Date() > new Date(account.otpExpiresAt)) {
    return { valid: false, reason: 'OTP has expired. Please request a new OTP.' };
  }
  const match = await bcrypt.compare(String(code || '').trim(), account.otpCodeHash);
  if (!match) {
    return { valid: false, reason: 'Invalid OTP code.' };
  }

  account.otpCodeHash = '';
  account.otpExpiresAt = undefined;
  account.otpPurpose = '';
  await account.save();
  return { valid: true };
}

module.exports = { issueMockOtp, verifyMockOtp };
