const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { setSocketIO } = require('../services/notificationService');

function initSocketIO(io) {
  setSocketIO(io);

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) {
      // Allow anonymous socket ONLY for public tracking room subscriptions
      socket.user = null;
      return next();
    }
    try {
      const decoded = jwt.verify(token, env.jwtSecret);
      socket.user = decoded;
      next();
    } catch {
      socket.user = null;
      next();
    }
  });

  io.on('connection', (socket) => {
    if (socket.user) {
      const { id, role } = socket.user;
      socket.join(`${role}:${id}`);
      socket.join(`role:${role}`);
    }

    socket.on('trip:join', (tripId) => {
      if (tripId) socket.join(`trip:${tripId}`);
    });

    socket.on('trip:leave', (tripId) => {
      if (tripId) socket.leave(`trip:${tripId}`);
    });

    socket.on('track:join_token', (shareToken) => {
      if (shareToken) socket.join(`share:${shareToken}`);
    });
  });
}

module.exports = { initSocketIO };
