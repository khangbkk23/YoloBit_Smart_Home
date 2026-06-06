const authService = require('../services/business/authService');

// Đăng ký tài khoản
// Req: body { username, password, name }
// Res: { message, id }
exports.register = async (req, res) => {
  try {
    const { username, password, name } = req.body;
    const result = await authService.register(username, password, name);
    return res.status(201).json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message || err.error || "Lỗi hệ thống", error: err.message });
  }
};

// Đăng nhập tài khoản
// Req: body { username, password }
// Res: { token, username }
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const result = await authService.login(username, password);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message || "Lỗi hệ thống", error: err.message });
  }
};

// Xác thực khuôn mặt (khi đã login)
// Req: formData { file (image), username }
// Res: { status, message, user, ai_data }
exports.authenticate = async (req, res) => {
  try {
    const fileBuffer = req.file ? req.file.buffer : null;
    const originalname = req.file ? req.file.originalname : null;
    const result = await authService.authenticateFace(fileBuffer, originalname, req.body.username);
    res.json(result);
  } catch (err) {
    console.error("Lỗi xác thực khuôn mặt:", err.message);
    const status = err.statusCode || 500;
    res.status(status).json({ 
      status: "error", 
      message: err.message || "Lỗi hệ thống",
      ai_data: err.ai_data 
    });
  }
};

// Đăng nhập bằng khuôn mặt
// Req: formData { file (image) }
// Res: { status, token, username, fullname }
exports.faceLogin = async (req, res) => {
  try {
    const fileBuffer = req.file ? req.file.buffer : null;
    const originalname = req.file ? req.file.originalname : null;
    const result = await authService.faceLogin(fileBuffer, originalname);
    res.json(result);
  } catch (err) {
    console.error("Lỗi đăng nhập khuôn mặt:", err.message);
    const status = err.statusCode || 500;
    res.status(status).json({ status: "error", message: err.message || "Lỗi hệ thống" });
  }
};

// Đăng ký khuôn mặt mới
// Req: formData { full_name, files (multiple images) }
// Res: { status, message, processed_images }
exports.registerFace = async (req, res) => {
  try {
    const { full_name } = req.body;
    const fileBuffers = req.files ? req.files.map(file => file.buffer) : [];
    const result = await authService.registerFace(full_name, fileBuffers);
    res.json(result);
  } catch (err) {
    console.error("Lỗi đăng ký khuôn mặt:", err.message);
    const status = err.statusCode || 500;
    res.status(status).json({ status: "error", message: err.message || "Lỗi hệ thống" });
  }
};

// Đăng xuất
// Req: None
// Res: { message }
exports.logout = (req, res) => {
  res.json({ message: "Đã đăng xuất" });
};

// ── Voice ─────────────────────────────────────────────────────────────────────

// Đăng ký mẫu giọng nói
// Req: formData { file (audio) }, token (user)
// Res: { status, speaker_id, message }
exports.enrollVoice = async (req, res) => {
  try {
    const fileBuffer = req.file ? req.file.buffer : null;
    const originalname = req.file ? req.file.originalname : 'voice.webm';
    const speaker_id = req.user.username; // Lấy từ JWT (username, VD: khangbkk23)
    const result = await authService.enrollVoice(speaker_id, fileBuffer, originalname);
    res.json(result);
  } catch (err) {
    console.error("Lỗi đăng ký giọng nói:", err.message);
    const status = err.statusCode || 500;
    res.status(status).json({ status: "error", message: err.message || "Lỗi hệ thống" });
  }
};

// Nhận diện giọng nói và lệnh
// Req: formData { file (audio) }
// Res: { authorized, speaker_id, command, matched_phrase }
exports.recognizeVoice = async (req, res) => {
  try {
    const fileBuffer = req.file ? req.file.buffer : null;
    const originalname = req.file ? req.file.originalname : 'voice.webm';
    const result = await authService.recognizeVoice(fileBuffer, originalname);
    res.json(result);
  } catch (err) {
    console.error("Lỗi nhận dạng giọng nói:", err.message);
    if (err.response?.status === 422) {
      return res.status(422).json({ status: "error", message: "Audio không hợp lệ hoặc quá ngắn" });
    }
    const status = err.statusCode || 500;
    res.status(status).json({ status: "error", message: err.message || "Lỗi hệ thống" });
  }
};

// Lấy tên đầy đủ của user
// Req: query { username }
// Res: { status, message, user }
exports.getUserFullName = async (req, res) => {
  try {
    const result = await authService.getUserFullName(req.query.username);
    res.json(result);
  } catch (err) {
    console.error("Lỗi lấy tên đầy đủ của user:", err.message);
    const status = err.statusCode || 500;
    res.status(status).json({ status: "error", message: err.message || "Lỗi hệ thống" });
  }
};