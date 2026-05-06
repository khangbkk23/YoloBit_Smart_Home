const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/authMiddleware');
const { getNotifications } = require('../controllers/notificationController');

router.get('/notifications', requireAuth, getNotifications);

module.exports = router;
