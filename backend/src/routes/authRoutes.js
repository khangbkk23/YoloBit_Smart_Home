const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.post('/authenticate', upload.single('file'), authController.authenticate);
router.post('/register-face', upload.array('files', 10), authController.registerFace);
router.post('/face-login', upload.single('file'), authController.faceLogin);
router.get('/user/fullname', authController.getUserFullName)
module.exports = router;
