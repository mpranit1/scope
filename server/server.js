require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

const app = require('./app');
const connectDB = require('./config/db');
const { setSocketIO } = require('./services/notificationService');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((o) => o.trim()),
      credentials: true
    }
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next();
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
    } catch {
      // Allow anonymous socket fallback without joining private user rooms
    }
    return next();
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
    }
  });

  setSocketIO(io);

  server.listen(PORT, () => {
    console.log(`ScopeGuard API & Socket.IO server listening on port ${PORT}`);
  });
};

startServer().catch((err) => {
  console.error('Failed to start ScopeGuard server:', err);
  process.exit(1);
});
