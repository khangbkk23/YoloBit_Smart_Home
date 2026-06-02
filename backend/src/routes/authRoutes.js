const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireAuth } = require('../middlewares/authMiddleware');
const multer = require('multer');

const upload = multer({ storage: multer.memoryStorage() });
const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('audio/') || file.mimetype === 'application/octet-stream') {
      cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận file audio'));
    }
  }
});

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.post('/authenticate', upload.single('file'), authController.authenticate);
router.post('/register-face', upload.array('files', 10), authController.registerFace);
router.post('/face-login', upload.single('file'), authController.faceLogin);
router.post('/voice/enroll', requireAuth, uploadAudio.single('file'), authController.enrollVoice);
router.post('/voice', requireAuth, uploadAudio.single('file'), authController.recognizeVoice);

router.get('/user/fullname', authController.getUserFullName);

module.exports = router;