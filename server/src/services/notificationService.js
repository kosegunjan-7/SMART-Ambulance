const Notification = require('../models/Notification');

let ioInstance = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

async function sendNotification({
  recipientId,
  recipientRole,
  title,
  message,
  type = 'system',
  relatedTripId = null,
  relatedRequestId = null,
  channel = 'in-app',
}) {
  const notif = await Notification.create({
    recipientId,
    recipientRole,
    title,
    message,
    type,
    relatedTripId,
    relatedRequestId,
    channel,
  });

  if (ioInstance) {
    ioInstance.to(`${recipientRole}:${String(recipientId)}`).emit('notification:new', notif);
    if (recipientRole === 'admin') {
      ioInstance.to('role:admin').emit('notification:new', notif);
    }
  }

  return notif;
}

module.exports = {
  setSocketIO,
  getSocketIO,
  sendNotification,
};
