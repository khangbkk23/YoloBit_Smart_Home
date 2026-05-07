const express = require('express');
const router = express.Router();
const deviceController = require('../controllers/deviceController');
const { requireAuth } = require('../middlewares/authMiddleware');

router.post('/led', requireAuth, deviceController.controlLed); // Reusing /led for backward compatibility or general control
router.get('/device/status', requireAuth, deviceController.getStatus);
router.get('/history/device', requireAuth, deviceController.getHistory);
router.get('/devices', requireAuth, deviceController.getDevices);
router.post('/device/component', requireAuth, deviceController.addComponent);

module.exports = router;
