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
const { fetchExternalDemoEnrichment, mockarooIndiaDataset } = require('./externalDataService');

async function seedDemoDataIfEmpty() {
  const existingAdmin = await Admin.findOne();
  if (existingAdmin) {
    return { seeded: false, message: 'Database records already present.' };
  }

  console.log('[Seed] Populating Indore-focused Smart Ambulance System database...');
  const passwordHash = await bcrypt.hash('Pass@1234', 10);
  const adminPasswordHash = await bcrypt.hash('Admin@1234', 10);

  const ext = await fetchExternalDemoEnrichment(6);
  const avatarPool = ext.randomUsers.map((u) => u.avatar).filter(Boolean);

  const admin = await Admin.create({
    fullName: 'Dr. Kavita Deshmukh',
    profilePicture: avatarPool[0] || '',
    phone: '+91-9000000001',
    email: 'admin@smartambulance.in',
    passwordHash: adminPasswordHash,
    department: 'Indore & India Emergency Command',
    aadhaar: {
      maskedNumber: 'XXXX-XXXX-9001',
      lastFour: '9001',
      consentGiven: true,
      consentTimestamp: new Date(),
      verificationStatus: 'Verified',
      verificationNote: 'Development verification flow only (not connected to official UIDAI).',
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

  const baseUsers = [
    {
      fullName: 'Aarav Sharma',
      profilePicture: avatarPool[1] || '',
      phone: '+91-9826000101',
      email: 'aarav.sharma@patient.in',
      passwordHash,
      dateOfBirth: new Date('1994-05-14'),
      age: 32,
      gender: 'Male',
      address: 'Scheme No. 54, Vijay Nagar, Indore, Madhya Pradesh 452010',
      bloodGroup: 'O+',
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-4101',
        lastFour: '4101',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified',
      },
      emergencyContacts: [{ name: 'Meera Sharma', relation: 'Spouse', phone: '+91-9826000191' }],
    },
    {
      fullName: 'Priya Nair',
      profilePicture: avatarPool[2] || '',
      phone: '+91-9826000102',
      email: 'priya.nair@patient.in',
      passwordHash,
      dateOfBirth: new Date('1998-09-21'),
      age: 28,
      gender: 'Female',
      address: 'Old Palasia, Indore, Madhya Pradesh 452001',
      bloodGroup: 'A+',
      aadhaar: {
        maskedNumber: 'XXXX-XXXX-4102',
        lastFour: '4102',
        consentGiven: true,
        consentTimestamp: new Date(),
        verificationStatus: 'Verified',
      },
      emergencyContacts: [{ name: 'Rohan Nair', relation: 'Brother', phone: '+91-9826000192' }],
    },
  ];

  const users = await User.insertMany(baseUsers);

  await MedicalHistory.insertMany([
    {
      userId: users[0]._id,
      bloodGroup: 'O+',
      allergies: ['Penicillin'],
      chronicConditions: ['Mild Hypertension'],
      currentMedications: ['Amlodipine 5mg'],
      notes: 'Patient medical profile available for consented emergency handover.',
    },
    {
      userId: users[1]._id,
      bloodGroup: 'A+',
      allergies: ['None known'],
      chronicConditions: ['Asthma'],
      currentMedications: ['Salbutamol Inhaler'],
      notes: 'Carry inhaler.',
    },
  ]);

  const createdHospitals = [];
  const createdDrivers = [];
  const createdAmbulances = [];

  const cities = ext.mockarooIndiaCities || mockarooIndiaDataset.cities;

  for (const cityObj of cities) {
    for (const h of cityObj.hospitals) {
      const hosp = await Hospital.create({
        hospitalName: h.hospitalName,
        registrationNumber: h.registrationNumber,
        category: h.category,
        address: h.address,
        city: cityObj.city,
        dataSource: h.dataSource || 'OpenStreetMap Nominatim',
        location: { type: 'Point', coordinates: [h.lng, h.lat] },
        contactNumber: h.contactNumber,
        email: h.email,
        passwordHash,
        authorisedRepresentative: { name: h.repName, phone: h.repPhone },
        authorizedStaff: [
          { name: h.repName, role: 'Hospital Admin', staffCode: 'STF-01', isAuthorized: true },
          { name: 'Dr. Duty Medical Officer', role: 'Emergency Doctor', staffCode: 'STF-02', isAuthorized: true },
        ],
        supportingDocs: [`${h.registrationNumber.toLowerCase()}_registration.pdf`],
        departments: h.departments,
        emergencyContact: h.contactNumber,
        verificationStatus: 'Approved',
        verifiedByAdminId: admin._id,
        verifiedAt: new Date(),
        ratingAverage: h.category === 'Private' ? 4.7 : 4.5,
        ratingCount: 14,
        aadhaar: {
          maskedNumber: 'XXXX-XXXX-7001',
          lastFour: '7001',
          consentGiven: true,
          consentTimestamp: new Date(),
          verificationStatus: 'Verified',
        },
      });
      createdHospitals.push(hosp);

      const isStaleCheck = h.registrationNumber === 'HOSP-MP-IDR-04';
      const updatedTime = isStaleCheck
        ? new Date(Date.now() - 8 * 60 * 60 * 1000)
        : new Date(Date.now() - 25 * 60 * 1000);

      await HospitalFacility.create({
        hospitalId: hosp._id,
        emergencyDepartmentOpen: true,
        emergencyBeds: { total: h.erTotal, available: h.erAvail },
        icuBeds: { total: h.icuTotal, available: h.icuAvail },
        ventilators: { total: h.ventTotal, available: h.ventAvail },
        traumaCare: h.traumaCare,
        cardiacCare: h.cardiacCare,
        maternityCare: h.maternityCare,
        otherFacilities: ['24x7 Pharmacy', 'Blood Bank', 'CT Scan'],
        lastUpdatedAt: updatedTime,
        updatedByStaffName: h.repName,
        updatedByStaffRole: 'Hospital Admin',
        facilityVerificationStatus: h.facilityVerificationStatus || 'Pending Verification',
        updateHistory: [
          {
            staffName: h.repName,
            staffRole: 'Hospital Admin',
            summary: `${h.erAvail}/${h.erTotal} ER beds, ${h.icuAvail}/${h.icuTotal} ICU beds reported`,
            reviewStatus: h.facilityVerificationStatus === 'Verified by Admin' ? 'Approved' : 'Pending Review',
            updatedAt: updatedTime,
          },
        ],
      });
    }

    for (const a of cityObj.ambulances) {
      // Drivers have NO profile pictures (per Driver Portal requirement)
      const drv = await Driver.create({
        fullName: a.driverName,
        profilePicture: '',
        phone: a.phone,
        email: a.driverEmail,
        passwordHash,
        dateOfBirth: new Date('1990-05-12'),
        age: 36,
        gender: 'Male',
        address: a.address,
        drivingLicenceNumber: a.dl,
        drivingLicenceDoc: `dl_${a.dl.toLowerCase()}.pdf`,
        vehicleRcDoc: `rc_${a.reg.toLowerCase()}.pdf`,
        verificationStatus: 'Approved',
        verifiedByAdminId: admin._id,
        verifiedAt: new Date(),
        availabilityStatus: 'Available',
        ratingAverage: a.type === 'ALS' ? 4.8 : 4.6,
        ratingCount: 12,
        totalTrips: 18,
        completedTrips: 17,
        totalEarnings: 11200,
        aadhaar: {
          maskedNumber: 'XXXX-XXXX-5201',
          lastFour: '5201',
          consentGiven: true,
          consentTimestamp: new Date(),
          verificationStatus: 'Verified',
        },
      });

      const amb = await Ambulance.create({
        registrationNumber: a.reg,
        type: a.type,
        modelName: a.model,
        driverId: drv._id,
        city: cityObj.city,
        allowBlsFallback: false,
        verificationStatus: 'Approved',
        status: 'Available',
        equipment: {
          oxygenCylinder: true,
          defibrillator: a.type === 'ALS',
          stretcher: true,
          ventilator: a.type === 'ALS',
          firstAid: true,
          otherEquipment: a.type === 'ALS' ? ['Multipara Monitor', 'Suction Pump'] : ['Pulse Oximeter'],
        },
        location: { type: 'Point', coordinates: [a.lng, a.lat] },
        isSimulatedDemo: false,
        ratingAverage: a.type === 'ALS' ? 4.8 : 4.6,
        ratingCount: 12,
      });

      drv.ambulanceId = amb._id;
      await drv.save();
      createdDrivers.push(drv);
      createdAmbulances.push(amb);
    }
  }

  // One pending Indore driver & one pending Indore hospital (Ashadeep Hospital from OSM)
  const pendingDrv = await Driver.create({
    fullName: 'Suresh Yadav',
    profilePicture: '',
    phone: '+91-9826000299',
    email: 'suresh.driver@ambulance.in',
    passwordHash,
    dateOfBirth: new Date('1995-11-05'),
    age: 31,
    gender: 'Male',
    address: 'Bhanwarkuan, Indore, Madhya Pradesh',
    drivingLicenceNumber: 'MP-09-202699',
    drivingLicenceDoc: 'dl_mp09_202699.pdf',
    vehicleRcDoc: 'rc_mp09_1099.pdf',
    verificationStatus: 'Pending',
    availabilityStatus: 'Offline',
    aadhaar: {
      maskedNumber: 'XXXX-XXXX-5299',
      lastFour: '5299',
      consentGiven: true,
      consentTimestamp: new Date(),
      verificationStatus: 'Verification Pending',
    },
  });

  const pendingAmb = await Ambulance.create({
    registrationNumber: 'MP-09-AMB-1099',
    type: 'BLS',
    modelName: 'Maruti Eeco MedVan',
    driverId: pendingDrv._id,
    city: 'Indore',
    verificationStatus: 'Pending',
    status: 'Offline',
    location: { type: 'Point', coordinates: [75.864, 22.695] },
    isSimulatedDemo: false,
  });
  pendingDrv.ambulanceId = pendingAmb._id;
  await pendingDrv.save();

  const pendingHosp = await Hospital.create({
    hospitalName: 'Ashadeep Hospital',
    registrationNumber: 'HOSP-MP-IDR-10',
    category: 'Private',
    address: 'Old A. B. Road, Indore City, Indore, Madhya Pradesh 452010',
    city: 'Indore',
    dataSource: 'OpenStreetMap Nominatim',
    location: { type: 'Point', coordinates: [75.8914441, 22.7637651] },
    contactNumber: '+91-731-4001010',
    email: 'ashadeep.indore@hospital.in',
    passwordHash,
    authorisedRepresentative: { name: 'Dr. Neha Kapoor', phone: '+91-9425001010' },
    authorizedStaff: [{ name: 'Dr. Neha Kapoor', role: 'Hospital Admin', staffCode: 'STF-01', isAuthorized: true }],
    supportingDocs: ['ashadeep_indore_reg.pdf'],
    departments: ['Emergency', 'General Medicine', 'Maternity'],
    emergencyContact: '+91-731-4001099',
    verificationStatus: 'Pending',
    aadhaar: {
      maskedNumber: 'XXXX-XXXX-7010',
      lastFour: '7010',
      consentGiven: true,
      consentTimestamp: new Date(),
      verificationStatus: 'Verification Pending',
    },
  });
  await HospitalFacility.create({
    hospitalId: pendingHosp._id,
    emergencyDepartmentOpen: true,
    emergencyBeds: { total: 15, available: 6 },
    icuBeds: { total: 6, available: 2 },
    ventilators: { total: 4, available: 1 },
    maternityCare: true,
    updatedByStaffName: 'Dr. Neha Kapoor',
    updatedByStaffRole: 'Hospital Admin',
    facilityVerificationStatus: 'Pending Verification',
  });

  // Historical completed trip in Indore with real timestamps
  const indoreHosp = createdHospitals.find((h) => h.registrationNumber === 'HOSP-MP-IDR-02') || createdHospitals[0];
  const createdTime = new Date(Date.now() - 86400000);
  const acceptedTime = new Date(Date.now() - 86400000 + 180000); // 3 minutes actual response time

  const sampleReq = await EmergencyRequest.create({
    requestCode: 'SOS-IDR-1001',
    bookingType: 'SOS',
    userId: users[0]._id,
    bookingForSelf: true,
    patientName: users[0].fullName,
    patientPhone: users[0].phone,
    patientAge: 32,
    patientGender: 'Male',
    emergencyType: 'Cardiac Emergency',
    priority: 'Critical',
    pickupAddress: 'Vijay Nagar Square, Indore, Madhya Pradesh 452010',
    pickupLocation: { type: 'Point', coordinates: [75.8937, 22.7533] },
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
    currentTimelineStatus: 'Trip Completed',
    notifiedDriverIds: [createdDrivers[0]._id],
    assignedAmbulanceId: createdAmbulances[0]._id,
    assignedDriverId: createdDrivers[0]._id,
    recommendedHospitalId: indoreHosp._id,
    hospitalRecommendationReason: '1.2 km by road • Private hospital • ED Open • Cardiac Care available',
    allocationReason: 'ALS unit (MP-09-AMB-1001) • Verified driver • ALS critical-care equipped',
    driverAcceptedAt: acceptedTime,
    createdAt: createdTime,
    updatedAt: acceptedTime,
  });

  const sampleTrip = await Trip.create({
    tripCode: 'TRP-IDR-1001',
    requestId: sampleReq._id,
    userId: users[0]._id,
    driverId: createdDrivers[0]._id,
    ambulanceId: createdAmbulances[0]._id,
    hospitalId: indoreHosp._id,
    hospitalDecision: 'Accepted',
    hospitalDecisionAt: acceptedTime,
    currentStatus: 'Trip Completed',
    pickupLocation: { type: 'Point', coordinates: [75.8937, 22.7533] },
    hospitalLocation: indoreHosp.location,
    currentAmbulanceLocation: indoreHosp.location,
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
    startedAt: acceptedTime,
    completedAt: new Date(Date.now() - 84600000),
  });

  const baseTs = createdTime.getTime();
  const stages = [
    'Request Submitted',
    'Finding Available Ambulance',
    'Ambulance Assigned',
    'Driver Accepted',
    'Ambulance On the Way',
    'Driver Reached Pickup Location',
    'Patient Onboard',
    'Reached Hospital',
    'Trip Completed',
  ];
  await TripStatusLog.insertMany(
    stages.map((st, idx) => ({
      tripId: idx >= 3 ? sampleTrip._id : null,
      requestId: sampleReq._id,
      status: st,
      updatedById: idx < 3 ? users[0]._id : createdDrivers[0]._id,
      updatedByRole: idx === 0 ? 'user' : idx < 3 ? 'system' : 'driver',
      timestamp: new Date(baseTs + idx * 180000),
    }))
  );

  await PaymentAndFine.create({
    invoiceNumber: 'INV-IDR-1001',
    requestId: sampleReq._id,
    tripId: sampleTrip._id,
    userId: users[0]._id,
    driverId: createdDrivers[0]._id,
    type: 'Trip Fare',
    amount: 875,
    breakdown: { baseFare: 250, distanceCharge: 125, prioritySurcharge: 200, equipmentCharge: 300 },
    status: 'Paid (Demo)',
    notes: 'Completed cardiac emergency transfer in Indore',
  });

  await Rating.create({
    tripId: sampleTrip._id,
    userId: users[0]._id,
    driverId: createdDrivers[0]._id,
    ambulanceId: createdAmbulances[0]._id,
    hospitalId: indoreHosp._id,
    driverRating: 5,
    ambulanceRating: 5,
    hospitalRating: 5,
    comment: 'Prompt ALS response near Vijay Nagar and smooth hospital handover.',
  });

  await Complaint.create({
    complaintCode: 'CMP-IDR-1001',
    tripId: sampleTrip._id,
    requestId: sampleReq._id,
    submittedById: users[1]._id,
    submittedByRole: 'user',
    submittedByName: users[1].fullName,
    againstId: createdDrivers[1]._id,
    againstRole: 'driver',
    category: 'Delayed Response',
    description: 'Traffic delay reported near Palasia junction.',
    supportingInfo: 'Trip reference IND-1001',
    status: 'Open',
  });

  await Notification.insertMany([
    {
      recipientId: users[0]._id,
      recipientRole: 'user',
      title: 'Welcome to Smart Ambulance System',
      message: 'Indore emergency & normal ambulance booking is active. In life-threatening emergencies, also call 112 or 108.',
      type: 'system',
    },
    {
      recipientId: createdDrivers[0]._id,
      recipientRole: 'driver',
      title: 'Driver Verification Approved',
      message: 'Your driving licence and vehicle RC are verified. Stay Online to receive ALS & general dispatch alerts.',
      type: 'verification',
    },
    {
      recipientId: indoreHosp._id,
      recipientRole: 'hospital',
      title: 'Hospital Portal Active',
      message: 'Keep Emergency Department, ER beds, and ICU counts updated with staff verification.',
      type: 'hospital',
    },
    {
      recipientId: admin._id,
      recipientRole: 'admin',
      title: 'Pending Verifications',
      message: '1 Indore driver (Suresh Yadav) and 1 Indore hospital (Ashadeep Hospital) await verification.',
      type: 'verification',
    },
  ]);

  await AuditLog.create({
    actorId: admin._id,
    actorRole: 'admin',
    actorName: admin.fullName,
    action: 'SYSTEM_SEED_INDORE_DATA',
    targetType: 'System',
    details: { hospitalsCount: createdHospitals.length, ambulancesCount: createdAmbulances.length },
  });

  console.log(`[Seed] Seeded ${createdHospitals.length} verified hospitals & ${createdAmbulances.length} ambulances (Indore primary focus).`);
  return { seeded: true };
}

module.exports = { seedDemoDataIfEmpty };
