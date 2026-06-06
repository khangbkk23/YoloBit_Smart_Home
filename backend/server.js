const express = require('express');
const cors = require('cors');
require('dotenv').config();
const path = require('path');

// Controller
const authRoutes = require('./src/routes/authRoutes');
const deviceRoutes = require('./src/routes/deviceRoutes');
const sensorRoutes = require('./src/routes/sensorRoutes');
const notificationRoutes = require('./src/routes/notificationRoutes');

// External Service
const { startPolling } = require('./src/services/external/adafruitService');

const app = express();

// Dùng origin chỉ định sẵn từ env cho chuẩn thôi
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:5000', 'http://127.0.0.1:5000'];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('CORS: Origin không được phép'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));

app.use('/api', authRoutes);
app.use('/api', deviceRoutes);
app.use('/api', sensorRoutes);
app.use('/api', notificationRoutes);

app.use(express.static(path.join(__dirname, '../frontend')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/html/index.html'));
});

// Chạy server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`YoloHome Backend đang chạy tại http://localhost:${PORT}`);
  startPolling();
});
