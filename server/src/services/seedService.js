const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Admin = require('../models/Admin');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const Hospital = require('../models/Hospital');
const HospitalFacility = require('../models/HospitalFacility');
const MedicalHistory = require('../models/MedicalHistory');
const EmergencyRequest = require('../models/EmergencyRequest');
const Trip = require('../models/Trip');
const TripStatusLog = require('../models/TripStatusLog');
const Rating = require('../models/Rating');
const Complaint = require('../models/Complaint');
const Notification = require('../models/Notification');
const PaymentAndFine = require('../models/PaymentAndFine');
const SystemConfig = require('../models/SystemConfig');
const AuditLog = require('../models/AuditLog');

async function seedDemoDataIfEmpty() {
  const existingAdmin = await Admin.findOne();
  if (existingAdmin) {
    return { seeded: false, message: 'Demo data already present.' };
  }

  console.log('[Seed] Populating Smart Ambulance System fictional DEMO DATA...');
  const passwordHash = await bcrypt.hash('Demo@1234', 10);
  const adminPasswordHash = await bcrypt.hash('Admin@1234', 10);

  const admin = await Admin.create({
    fullName: 'Dr. Kavita Deshmukh (Demo Admin)',
    phone: '+91-9000000001',
    email: 'admin@smartambulance.demo',
    passwordHash: adminPasswordHash,
    department: 'Central Emergency Command (Demo)',
    aadhaar: {
      maskedNumber: 'XXXX-XXXX-9001',
      lastFour: '9001',
      consentGiven: true,
      consentTimestamp: new Date(),
      verificationStatus: 'Verified (Demo)',
      verificationNote: 'Mock demo verification only (not official UIDAI verification).',
    },
  });

  await SystemConfig.create({
    key: 'fare_rules',
    baseFare: 250,
    perKmRate: 25,
    highPrioritySurcharge: 100,
    criticalPrioritySurcharge: 200,
    alsEquipmentCharge: 300,
    cancellationFee: 150,
    defaultFakeSosPenalty: 500,
    updatedByAdminId: admin._id,
    updatedByAdminName: admin.fullName,
  });

  // Sample Users (New Delhi demo coordinates around Connaught Place / AIIMS / Karol Bagh)
  const users = await User.insertMany([
    {
      fullName: 'Aarav Sharma',
      phone: '+91-9000000101',
      email: 'aarav.user@demo.local',
      passwordHash,
      dateOfBirth: new Date('1994-05-14'),
      age: 32,
      gender: 'Male',
      address: 'Block B, Connaught Place, New Delhi (Demo)',
      bloodGroup: 'O+',
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-4101',
        lastFour: '4101',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified (Demo)',
      },
      emergencyContacts: [
        { name: 'Meera Sharma', relation: 'Spouse', phone: '+91-9000000191' },
      ],
    },
    {
      fullName: 'Priya Nair',
      phone: '+91-9000000102',
      email: 'priya.user@demo.local',
      passwordHash,
      dateOfBirth: new Date('1998-09-21'),
      age: 28,
      gender: 'Female',
      address: 'Karol Bagh Sector 4, New Delhi (Demo)',
      bloodGroup: 'A+',
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-4102',
        lastFour: '4102',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified (Demo)',
      },
      emergencyContacts: [
        { name: 'Rohan Nair', relation: 'Brother', phone: '+91-9000000192' },
      ],
    },
  ]);

  await MedicalHistory.insertMany([
    {
      userId: users[0]._id,
      bloodGroup: 'O+',
      allergies: ['Penicillin'],
      chronicConditions: ['Mild Hypertension'],
      currentMedications: ['Amlodipine 5mg'],
      notes: 'Demo medical record for emergency consent sharing.',
    },
    {
      userId: users[1]._id,
      bloodGroup: 'A+',
      allergies: ['None known'],
      chronicConditions: ['Asthma'],
      currentMedications: ['Salbutamol Inhaler'],
      notes: 'Demo medical record.',
    },
  ]);

  // Sample Hospitals
  const hospitals = await Hospital.insertMany([
    {
      hospitalName: 'Metro Apex Trauma & Cardiac Center (Demo)',
      registrationNumber: 'HOSP-DL-DEMO-01',
      category: 'Private',
      address: 'Barakhamba Road, New Delhi (Demo)',
      location: { type: 'Point', coordinates: [77.2245, 28.6304] },
      contactNumber: '+91-11-40001001',
      email: 'metro.hospital@demo.local',
      passwordHash,
      authorisedRepresentative: { name: 'Dr. Sandeep Verma', phone: '+91-9000000301' },
      supportingDocs: ['demo_nabh_cert_01.pdf'],
      departments: ['Emergency', 'Cardiology', 'Trauma', 'ICU'],
      emergencyContact: '+91-11-40001099',
      verificationStatus: 'Approved',
      verifiedByAdminId: admin._id,
      verifiedAt: new Date(),
      ratingAverage: 4.7,
      ratingCount: 12,
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-7001',
        lastFour: '7001',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified (Demo)',
      },
    },
    {
      hospitalName: 'Janata General Government Hospital (Demo)',
      registrationNumber: 'HOSP-DL-DEMO-02',
      category: 'Government',
      address: 'Ansari Nagar East, New Delhi (Demo)',
      location: { type: 'Point', coordinates: [77.2102, 28.5672] },
      contactNumber: '+91-11-40002002',
      email: 'janata.hospital@demo.local',
      passwordHash,
      authorisedRepresentative: { name: 'Dr. Anjali Rao', phone: '+91-9000000302' },
      supportingDocs: ['demo_gov_reg_02.pdf'],
      departments: ['Emergency', 'Trauma', 'Maternity', 'General Medicine'],
      emergencyContact: '+91-11-40002099',
      verificationStatus: 'Approved',
      verifiedByAdminId: admin._id,
      verifiedAt: new Date(),
      ratingAverage: 4.5,
      ratingCount: 18,
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-7002',
        lastFour: '7002',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified (Demo)',
      },
    },
    {
      hospitalName: 'Sunrise Maternity & Multi-Specialty (Demo)',
      registrationNumber: 'HOSP-DL-DEMO-03',
      category: 'Private',
      address: 'Pusa Road, Rajendra Place, New Delhi (Demo)',
      location: { type: 'Point', coordinates: [77.1815, 28.6425] },
      contactNumber: '+91-11-40003003',
      email: 'sunrise.hospital@demo.local',
      passwordHash,
      authorisedRepresentative: { name: 'Dr. Neha Kapoor', phone: '+91-9000000303' },
      supportingDocs: ['demo_reg_03.pdf'],
      departments: ['Emergency', 'Obstetrics & Gynecology', 'Pediatrics'],
      emergencyContact: '+91-11-40003099',
      verificationStatus: 'Pending',
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-7003',
        lastFour: '7003',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Pending',
      },
    },
  ]);

  await HospitalFacility.insertMany([
    {
      hospitalId: hospitals[0]._id,
      emergencyDepartmentOpen: true,
      emergencyBeds: { total: 30, available: 12 },
      icuBeds: { total: 16, available: 5 },
      ventilators: { total: 12, available: 4 },
      traumaCare: true,
      cardiacCare: true,
      maternityCare: false,
      otherFacilities: ['Cath Lab', 'CT Scan 24x7', 'Blood Bank'],
      lastUpdatedAt: new Date(Date.now() - 25 * 60 * 1000),
      updatedByStaffName: 'Nurse Supervisor R. Iyer (Demo)',
      isSimulatedDemo: true,
      updateHistory: [
        { staffName: 'Nurse Supervisor R. Iyer (Demo)', summary: '12 ER beds, 5 ICU beds available', updatedAt: new Date(Date.now() - 25 * 60 * 1000) },
      ],
    },
    {
      hospitalId: hospitals[1]._id,
      emergencyDepartmentOpen: true,
      emergencyBeds: { total: 60, available: 18 },
      icuBeds: { total: 24, available: 6 },
      ventilators: { total: 18, available: 7 },
      traumaCare: true,
      cardiacCare: true,
      maternityCare: true,
      otherFacilities: ['24x7 Trauma Bay', 'NICU', 'Blood Bank'],
      lastUpdatedAt: new Date(Date.now() - 8 * 60 * 60 * 1000), // Intentionally >6h to demonstrate stale timestamp indicator
      updatedByStaffName: 'Duty Medical Officer K. Singh (Demo)',
      isSimulatedDemo: true,
      updateHistory: [
        { staffName: 'Duty Medical Officer K. Singh (Demo)', summary: '18 ER beds, 6 ICU beds available', updatedAt: new Date(Date.now() - 8 * 60 * 60 * 1000) },
      ],
    },
    {
      hospitalId: hospitals[2]._id,
      emergencyDepartmentOpen: true,
      emergencyBeds: { total: 15, available: 7 },
      icuBeds: { total: 6, available: 3 },
      ventilators: { total: 4, available: 2 },
      traumaCare: false,
      cardiacCare: false,
      maternityCare: true,
      otherFacilities: ['Labor Suite', 'NICU'],
      lastUpdatedAt: new Date(),
      updatedByStaffName: 'Dr. Neha Kapoor (Demo)',
      isSimulatedDemo: true,
    },
  ]);

  // Sample Drivers & Ambulances
  const drivers = await Driver.insertMany([
    {
      fullName: 'Vikram Singh (Demo Driver)',
      phone: '+91-9000000201',
      email: 'vikram.driver@demo.local',
      passwordHash,
      dateOfBirth: new Date('1989-03-11'),
      age: 37,
      gender: 'Male',
      address: 'Minto Road Ambulance Bay, New Delhi (Demo)',
      drivingLicenceNumber: 'DL-01-DEMO-202601',
      drivingLicenceDoc: 'demo_dl_vikram.pdf',
      vehicleRcDoc: 'demo_rc_dl01amb1001.pdf',
      verificationStatus: 'Approved',
      verifiedByAdminId: admin._id,
      verifiedAt: new Date(),
      availabilityStatus: 'Available',
      ratingAverage: 4.8,
      ratingCount: 15,
      totalTrips: 24,
      completedTrips: 23,
      totalEarnings: 14250,
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-5201',
        lastFour: '5201',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified (Demo)',
      },
    },
    {
      fullName: 'Rajesh Kumar (Demo Driver)',
      phone: '+91-9000000202',
      email: 'rajesh.driver@demo.local',
      passwordHash,
      dateOfBirth: new Date('1991-07-19'),
      age: 35,
      gender: 'Male',
      address: 'Patel Nagar Hub, New Delhi (Demo)',
      drivingLicenceNumber: 'DL-02-DEMO-202602',
      drivingLicenceDoc: 'demo_dl_rajesh.pdf',
      vehicleRcDoc: 'demo_rc_dl01amb1002.pdf',
      verificationStatus: 'Approved',
      verifiedByAdminId: admin._id,
      verifiedAt: new Date(),
      availabilityStatus: 'Available',
      ratingAverage: 4.6,
      ratingCount: 9,
      totalTrips: 14,
      completedTrips: 14,
      totalEarnings: 7850,
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-5202',
        lastFour: '5202',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified (Demo)',
      },
    },
    {
      fullName: 'Suresh Yadav (Pending Driver)',
      phone: '+91-9000000203',
      email: 'suresh.driver@demo.local',
      passwordHash,
      dateOfBirth: new Date('1995-11-05'),
      age: 31,
      gender: 'Male',
      address: 'Laxmi Nagar, New Delhi (Demo)',
      drivingLicenceNumber: 'DL-03-DEMO-202603',
      drivingLicenceDoc: 'demo_dl_suresh.pdf',
      vehicleRcDoc: 'demo_rc_dl01amb1003.pdf',
      verificationStatus: 'Pending',
      availabilityStatus: 'Offline',
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-5203',
        lastFour: '5203',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Pending',
      },
    },
  ]);

  const ambulances = await Ambulance.insertMany([
    {
      registrationNumber: 'DL-01-AMB-1001',
      type: 'ALS',
      modelName: 'Force Traveller ICU Edition (Demo)',
      driverId: drivers[0]._id,
      status: 'Available',
      equipment: {
        oxygenCylinder: true,
        defibrillator: true,
        stretcher: true,
        ventilator: true,
        firstAid: true,
        otherEquipment: ['Multipara Monitor', 'Suction Pump'],
      },
      location: { type: 'Point', coordinates: [77.2167, 28.6289] },
      isSimulatedDemo: true,
      ratingAverage: 4.8,
      ratingCount: 15,
    },
    {
      registrationNumber: 'DL-01-AMB-1002',
      type: 'BLS',
      modelName: 'Tata Winger Ambulance (Demo)',
      driverId: drivers[1]._id,
      status: 'Available',
      equipment: {
        oxygenCylinder: true,
        defibrillator: false,
        stretcher: true,
        ventilator: false,
        firstAid: true,
        otherEquipment: ['Splints', 'Pulse Oximeter'],
      },
      location: { type: 'Point', coordinates: [77.191, 28.641] },
      isSimulatedDemo: true,
      ratingAverage: 4.6,
      ratingCount: 9,
    },
    {
      registrationNumber: 'DL-01-AMB-1003',
      type: 'BLS',
      modelName: 'Maruti Eeco MedVan (Demo)',
      driverId: drivers[2]._id,
      status: 'Offline',
      equipment: {
        oxygenCylinder: true,
        defibrillator: false,
        stretcher: true,
        ventilator: false,
        firstAid: true,
        otherEquipment: [],
      },
      location: { type: 'Point', coordinates: [77.277, 28.630] },
      isSimulatedDemo: true,
    },
  ]);

  await Driver.findByIdAndUpdate(drivers[0]._id, { ambulanceId: ambulances[0]._id });
  await Driver.findByIdAndUpdate(drivers[1]._id, { ambulanceId: ambulances[1]._id });
  await Driver.findByIdAndUpdate(drivers[2]._id, { ambulanceId: ambulances[2]._id });

  // Sample completed Emergency Request + Trip + Rating + Invoice + Complaint + Notifications
  const sampleReq = await EmergencyRequest.create({
    requestCode: 'SOS-DEMO-1001',
    userId: users[0]._id,
    bookingForSelf: true,
    patientName: users[0].fullName,
    patientPhone: users[0].phone,
    patientAge: 32,
    patientGender: 'Male',
    emergencyType: 'Cardiac Emergency',
    priority: 'Critical',
    pickupAddress: 'Connaught Place Inner Circle, New Delhi (Demo)',
    pickupLocation: { type: 'Point', coordinates: [77.2195, 28.6328] },
    shareMedicalHistoryConsent: true,
    preferredHospitalCategory: 'Any',
    preferredAmbulanceType: 'ALS',
    estimatedFareBreakdown: {
      baseFare: 250,
      distanceCharge: 125,
      prioritySurcharge: 200,
      equipmentCharge: 300,
      totalEstimatedFare: 875,
      estimatedDistanceKm: 5,
      ambulanceType: 'ALS',
    },
    paymentDeferredForCritical: true,
    status: 'Completed',
    assignedAmbulanceId: ambulances[0]._id,
    assignedDriverId: drivers[0]._id,
    recommendedHospitalId: hospitals[0]._id,
    hospitalRecommendationReason: '1.2 km away • Private hospital • ED Open • Cardiac Care available • 12 ER beds (DEMO)',
    allocationReason: 'ALS unit (DL-01-AMB-1001) • 0.6 km away • ALS critical-care equipped',
  });

  const sampleTrip = await Trip.create({
    tripCode: 'TRP-DEMO-1001',
    requestId: sampleReq._id,
    userId: users[0]._id,
    driverId: drivers[0]._id,
    ambulanceId: ambulances[0]._id,
    hospitalId: hospitals[0]._id,
    hospitalDecision: 'Accepted',
    hospitalDecisionAt: new Date(Date.now() - 86400000),
    currentStatus: 'Trip Completed',
    pickupLocation: { type: 'Point', coordinates: [77.2195, 28.6328] },
    hospitalLocation: hospitals[0].location,
    currentAmbulanceLocation: hospitals[0].location,
    estimatedDistanceKm: 5,
    estimatedEtaMinutes: 0,
    finalFareBreakdown: {
      baseFare: 250,
      distanceCharge: 125,
      prioritySurcharge: 200,
      equipmentCharge: 300,
      cancellationFee: 0,
      totalAmount: 875,
    },
    shareMedicalHistoryConsent: true,
    startedAt: new Date(Date.now() - 86400000),
    completedAt: new Date(Date.now() - 84600000),
  });

  await TripStatusLog.insertMany([
    { tripId: sampleTrip._id, requestId: sampleReq._id, status: 'Request Accepted', updatedById: drivers[0]._id, updatedByRole: 'driver', note: 'Accepted demo critical dispatch', timestamp: new Date(Date.now() - 86400000) },
    { tripId: sampleTrip._id, requestId: sampleReq._id, status: 'On the Way', updatedById: drivers[0]._id, updatedByRole: 'driver', timestamp: new Date(Date.now() - 86100000) },
    { tripId: sampleTrip._id, requestId: sampleReq._id, status: 'Reached Pickup Location', updatedById: drivers[0]._id, updatedByRole: 'driver', timestamp: new Date(Date.now() - 85700000) },
    { tripId: sampleTrip._id, requestId: sampleReq._id, status: 'Patient Onboard', updatedById: drivers[0]._id, updatedByRole: 'driver', timestamp: new Date(Date.now() - 85400000) },
    { tripId: sampleTrip._id, requestId: sampleReq._id, status: 'Reached Hospital', updatedById: drivers[0]._id, updatedByRole: 'driver', timestamp: new Date(Date.now() - 84900000) },
    { tripId: sampleTrip._id, requestId: sampleReq._id, status: 'Trip Completed', updatedById: drivers[0]._id, updatedByRole: 'driver', timestamp: new Date(Date.now() - 84600000) },
  ]);

  await PaymentAndFine.create({
    invoiceNumber: 'INV-DEMO-1001',
    requestId: sampleReq._id,
    tripId: sampleTrip._id,
    userId: users[0]._id,
    driverId: drivers[0]._id,
    type: 'Trip Fare',
    amount: 875,
    breakdown: { baseFare: 250, distanceCharge: 125, prioritySurcharge: 200, equipmentCharge: 300 },
    status: 'Paid (Demo)',
    notes: 'Demo trip fare invoice',
  });

  await Rating.create({
    tripId: sampleTrip._id,
    userId: users[0]._id,
    driverId: drivers[0]._id,
    ambulanceId: ambulances[0]._id,
    hospitalId: hospitals[0]._id,
    driverRating: 5,
    ambulanceRating: 5,
    hospitalRating: 5,
    comment: 'Very fast ALS response and smooth hospital handover at Metro Apex (Demo).',
  });

  await Complaint.create({
    complaintCode: 'CMP-DEMO-1001',
    tripId: sampleTrip._id,
    requestId: sampleReq._id,
    submittedById: users[1]._id,
    submittedByRole: 'user',
    submittedByName: users[1].fullName,
    againstId: drivers[1]._id,
    againstRole: 'driver',
    category: 'Delayed Response',
    description: 'Demo sample complaint: Ambulance took 4 minutes extra due to traffic junction.',
    supportingInfo: 'Trip reference demo',
    status: 'Open',
  });

  await Notification.insertMany([
    {
      recipientId: users[0]._id,
      recipientRole: 'user',
      title: 'Welcome to Smart Ambulance System (Demo)',
      message: 'Your demo profile is ready. In life-threatening emergencies, always call 112 / 108.',
      type: 'system',
    },
    {
      recipientId: drivers[0]._id,
      recipientRole: 'driver',
      title: 'Driver Account Approved',
      message: 'Your driving licence & RC have been verified by Admin. Toggle Online to receive SOS requests.',
      type: 'verification',
    },
    {
      recipientId: hospitals[0]._id,
      recipientRole: 'hospital',
      title: 'Hospital Portal Active',
      message: 'Please keep ER & ICU bed counts updated regularly so timestamps remain fresh.',
      type: 'hospital',
    },
    {
      recipientId: admin._id,
      recipientRole: 'admin',
      title: 'Pending Verifications',
      message: '1 driver (Suresh Yadav) and 1 hospital (Sunrise Maternity) are awaiting document verification.',
      type: 'verification',
    },
  ]);

  await AuditLog.create({
    actorId: admin._id,
    actorRole: 'admin',
    actorName: admin.fullName,
    action: 'SYSTEM_SEED_DEMO_DATA',
    targetType: 'System',
    details: { note: 'Initial fictional demo dataset created.' },
  });

  console.log('[Seed] Fictional DEMO DATA seeded successfully.');
  return { seeded: true };
}

module.exports = { seedDemoDataIfEmpty };
