const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const { seedDemoDataIfEmpty } = require('./services/seedService');
const { initSocketIO } = require('./sockets/socketHandler');

async function startServer() {
  try {
    await connectDB();
    await seedDemoDataIfEmpty();

    const server = http.createServer(app);
    const io = new Server(server, {
      cors: {
        origin: [env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        credentials: true,
      },
    });

    initSocketIO(io);

    server.listen(env.port, () => {
      console.log(`[Server] Smart Ambulance System API + Socket.IO running on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err);
    process.exit(1);
  }
}

startServer();
