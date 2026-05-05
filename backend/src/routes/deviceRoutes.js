const express = require('express');
const router = express.Router();
const deviceController = require('../controllers/deviceController');
const { requireAuth } = require('../middlewares/authMiddleware');

router.post('/led', requireAuth, deviceController.controlLed);
router.get('/device/status', requireAuth, deviceController.getStatus);
router.get('/history/device', requireAuth, deviceController.getHistory);

module.exports = router;
