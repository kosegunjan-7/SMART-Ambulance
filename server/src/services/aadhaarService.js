/**
 * Privacy-preserving Aadhaar Mock Verification Service (College Demo Only).
 * Security rule: NEVER store the full 12-digit Aadhaar number anywhere in the database or logs.
 */

function processAadhaarInput({ aadhaarNumber, consentGiven, demoVerifyAction }) {
  if (!aadhaarNumber && !consentGiven) {
    return {
      maskedNumber: '',
      lastFour: '',
      consentGiven: false,
      verificationStatus: 'Pending',
      verificationNote: 'Mock demo verification pending. Not official UIDAI verification.',
    };
  }

  const digits = String(aadhaarNumber || '').replace(/\D/g, '');
  if (digits.length !== 12 && digits.length !== 4) {
    const err = new Error('Please enter a valid 12-digit Aadhaar number (only the last 4 digits will be stored).');
    err.statusCode = 400;
    throw err;
  }

  if (!consentGiven) {
    const err = new Error('User consent is required before submitting Aadhaar details.');
    err.statusCode = 400;
    throw err;
  }

  const lastFour = digits.slice(-4);
  const maskedNumber = `XXXX-XXXX-${lastFour}`;

  let verificationStatus = 'Pending';
  if (demoVerifyAction === 'verify') {
    verificationStatus = 'Verified (Demo)';
  } else if (demoVerifyAction === 'reject') {
    verificationStatus = 'Rejected';
  }

  return {
    maskedNumber,
    lastFour,
    consentGiven: true,
    consentTimestamp: new Date(),
    verificationStatus,
    verificationNote: 'Mock Aadhaar demo verification only — NOT official UIDAI verification.',
  };
}

module.exports = { processAadhaarInput };
