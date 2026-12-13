/**
 * Privacy-preserving Aadhaar Development Verification Service.
 * Security rule: NEVER store the full 12-digit Aadhaar number anywhere in MongoDB or logs.
 * Disclaimer: Development format & consent workflow only — NOT connected to official UIDAI APIs.
 */

function isValidIndianAadhaarFormat(digits) {
  if (!/^\d{12}$/.test(digits)) return false;
  // Official 12-digit Aadhaar numbers do not start with 0 or 1 and cannot be 12 identical digits
  if (/^[01]/.test(digits)) return false;
  if (/^(\d)\1{11}$/.test(digits)) return false;
  return true;
}

function processAadhaarInput({ aadhaarNumber, consentGiven, action = 'submit' }) {
  const raw = String(aadhaarNumber || '').trim();
  if (!raw && !consentGiven) {
    return {
      maskedNumber: '',
      lastFour: '',
      consentGiven: false,
      verificationStatus: 'Not Verified',
      verificationNote: 'Not submitted. Development verification flow only (not connected to official UIDAI).',
    };
  }

  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{12}$/.test(digits)) {
    const err = new Error('Please enter a valid 12-digit Aadhaar number (only the last 4 digits will be stored).');
    err.statusCode = 400;
    throw err;
  }

  if (!consentGiven) {
    const err = new Error('Explicit user consent is required before submitting Aadhaar details.');
    err.statusCode = 400;
    throw err;
  }

  const lastFour = digits.slice(-4);
  const maskedNumber = `XXXX-XXXX-${lastFour}`;

  if (!isValidIndianAadhaarFormat(digits)) {
    return {
      maskedNumber,
      lastFour,
      consentGiven: true,
      consentTimestamp: new Date(),
      verificationStatus: 'Verification Failed',
      verificationNote:
        'Format check failed (Aadhaar cannot start with 0/1 or repeat identical digits). Development workflow — not UIDAI.',
    };
  }

  let verificationStatus = 'Verification Pending';
  if (action === 'verify') {
    verificationStatus = 'Verified';
  } else if (action === 'fail') {
    verificationStatus = 'Verification Failed';
  }

  return {
    maskedNumber,
    lastFour,
    consentGiven: true,
    consentTimestamp: new Date(),
    verificationStatus,
    verificationNote:
      'Development verification completed locally using masked last 4 digits only — NOT official UIDAI verification.',
  };
}

module.exports = {
  isValidIndianAadhaarFormat,
  processAadhaarInput,
};
