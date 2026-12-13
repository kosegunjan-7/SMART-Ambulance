import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportTripsPdfReport({ trips = [], stats = {} }) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.setTextColor(57, 73, 171);
  doc.text('SMART AMBULANCE SYSTEM — Operational Analytics Report', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(80, 80, 80);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 25);

  const summaryRows = [
    ['Total Registered Users', String(stats.totalUsers ?? 0)],
    ['Total Drivers', String(stats.totalDrivers ?? 0)],
    ['Total Ambulances (Avail / Busy / Offline)', `${stats.totalAmbulances ?? 0} (${stats.availableAmbulances ?? 0} / ${stats.busyAmbulances ?? 0} / ${stats.offlineAmbulances ?? 0})`],
    ['Total Hospitals', String(stats.totalHospitals ?? 0)],
    ['Active Emergency Requests', String(stats.activeRequests ?? 0)],
    ['Completed Trips', String(stats.completedTrips ?? 0)],
    ['Average Response Time (actual)', stats.avgResponseMinutes !== null && stats.avgResponseMinutes !== undefined ? `${stats.avgResponseMinutes} min` : 'N/A'],
    ['Total Complaints', String(stats.totalComplaints ?? 0)],
  ];

  autoTable(doc, {
    startY: 31,
    head: [['Metric', 'Value']],
    body: summaryRows,
    theme: 'grid',
    headStyles: { fillColor: [57, 73, 171] },
  });

  const tripRows = trips.slice(0, 40).map((t) => [
    t.tripCode || '',
    t.requestId?.emergencyType || 'Emergency',
    t.requestId?.priority || '-',
    t.currentStatus || '',
    t.driverId?.fullName || '-',
    t.ambulanceId?.registrationNumber || '-',
    t.hospitalId?.hospitalName || '-',
    `INR ${t.finalFareBreakdown?.totalAmount ?? 0}`,
  ]);

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 10,
    head: [['Trip', 'Type', 'Priority', 'Status', 'Driver', 'Ambulance', 'Hospital', 'Fare']],
    body: tripRows,
    theme: 'striped',
    styles: { fontSize: 8 },
    headStyles: { fillColor: [21, 101, 192] },
  });

  doc.save('smart-ambulance-report.pdf');
}
