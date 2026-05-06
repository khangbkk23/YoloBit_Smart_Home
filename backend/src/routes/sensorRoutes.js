const express = require('express');
const router = express.Router();
const sensorController = require('../controllers/sensorController');
const { requireAuth } = require('../middlewares/authMiddleware');

router.get('/sensor', requireAuth, sensorController.getRealTime);
router.get('/history/sensor', requireAuth, sensorController.getHistory);
router.get('/threshold', requireAuth, sensorController.getThreshold);
router.put('/threshold', requireAuth, sensorController.updateThreshold);

module.exports = router;
