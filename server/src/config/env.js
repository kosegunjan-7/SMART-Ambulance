require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_ambulance_system',
  useInMemoryFallback: process.env.USE_IN_MEMORY_DB_FALLBACK !== 'false',
  jwtSecret: process.env.JWT_SECRET || 'smart_ambulance_dev_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  otpExpiryMinutes: Number(process.env.OTP_EXPIRY_MINUTES) || 10,
  driverAcceptTimeoutSeconds: Number(process.env.DRIVER_ACCEPT_TIMEOUT_SECONDS) || 45,
  adminSetupKey: process.env.ADMIN_SETUP_KEY || 'SAS-ADMIN-SETUP-2026',
  mockarooApiKey: process.env.MOCKAROO_API_KEY || '',
  mockarooDatasetUrl: process.env.MOCKAROO_DATASET_URL || '',
  hospitalSearchRadiiKm: (process.env.HOSPITAL_SEARCH_RADII_KM || '5,10,20')
    .split(',')
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 20),
};
