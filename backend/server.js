const express = require('express');
const cors = require('cors');
require('dotenv').config();
const path = require('path');

// Controller
const authRoutes = require('./src/routes/authRoutes');
const deviceRoutes = require('./src/routes/deviceRoutes');
const sensorRoutes = require('./src/routes/sensorRoutes');
const notificationRoutes = require('./src/routes/notificationRoutes');

// Service
const { startPolling } = require('./src/services/adafruitService');

const app = express();

app.use(cors());
app.use(express.json());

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
