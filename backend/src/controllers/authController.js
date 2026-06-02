const UserModel = require('../models/UserModel');
const aiService = require('../services/aiService');
const jwt = require('jsonwebtoken');

exports.register = async (req, res) => {
  try {
    const { username, password, name } = req.body;
    if (!username || username.length < 3) return res.status(400).json({ detail: "username > 3 chars" });
    if (!password || password.length < 6) return res.status(400).json({ detail: "password > 6 chars" });

    const exist = await UserModel.findByUsername(username);
    if (exist) return res.status(409).json({ detail: "Tên đăng nhập đã tồn tại" });

    const newId = await UserModel.createUser(username, password, name || username);
    return res.status(201).json({ message: "Đăng ký thành công", id: `U-${newId}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await UserModel.findByUsername(username);

    if (!user || user.password !== password) {
      return res.status(401).json({ detail: "Sai tên đăng nhập hoặc mật khẩu" });
    }

    const token = jwt.sign(
      { user_id: user.id_user, name: user.fullname, role: user.role },
      process.env.JWT_SECRET,
      { algorithm: 'HS256' } // Optional expiration
    );

    res.json({ token, username: user.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


exports.authenticate = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ status: "error", message: "No image file provided" });
    }
    if (!req.body.username) {
      return res.status(400).json({ status: "error", message: "Username is required" });
    }


    //Gọi sang AI Service qua axios để nhận diện khuôn mặt
    const aiResponse = await aiService.recognizeFace(req.file.buffer, req.file.originalname);
    
    if (aiResponse.status === "success" && aiResponse.faces && aiResponse.faces.length > 0) {
      const detectedName = aiResponse.faces[0].name;
      const score = aiResponse.faces[0].score;
      console.log(`--- DEBUG: Auth check: Detected=${detectedName} (${score}), Expected=${req.body.username}`);
      
      // 1. Kiểm tra xem khuôn mặt có phải của chính User đang đăng nhập không
      if (req.body.username !== detectedName) {
        return res.status(401).json({ 
          status: "fail", 
          message: "Khuôn mặt không khớp với tài khoản đang đăng nhập!",
          ai_data: aiResponse.faces[0]
        });
      }

      // 2. Nếu khớp, lấy thông tin User từ Database
      const user = await UserModel.findByUsername(detectedName);
      if (user) {
        return res.json({
          status: "success",
          message: "Xác thực thành công",
          user: {
            id: user.id_user,
            fullname: user.fullname,
            role: user.role
          },
          ai_data: aiResponse.faces[0]
        });
      }
    }

    // Nếu không tìm thấy mặt hoặc là Unknown
    console.log(`--- DEBUG: AI Service returned success but NO VALID FACES found.`);
    res.status(401).json({
      status: "fail",
      message: "Không tìm thấy khuôn mặt hợp lệ hoặc người dùng không tồn tại",
      ai_data: aiResponse.faces ? aiResponse.faces[0] : null
    });

  } catch (err) {
    console.error("Lỗi xác thực khuôn mặt:", err.message);
    res.status(500).json({ status: "error", message: err.message });
  }
};

exports.faceLogin = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ status: "error", message: "No image file provided" });
    }

    // Gọi sang AI Service để nhận diện
    const aiResponse = await aiService.recognizeFace(req.file.buffer, req.file.originalname);

    if (aiResponse.status === "success" && aiResponse.faces && aiResponse.faces.length > 0) {
      const detectedName = aiResponse.faces[0].name;
      const score = aiResponse.faces[0].score;

      if (detectedName !== "Unknown") {
        // Tìm user trong database
        const user = await UserModel.findByUsername(detectedName);

        if (user) {
          // Tạo token JWT (giống login thông thường)
          const token = jwt.sign(
            { user_id: user.id_user, name: user.fullname, role: user.role },
            process.env.JWT_SECRET,
            { algorithm: 'HS256' }
          );

          console.log(`--- DEBUG: Face Login Success: ${detectedName} (Score: ${score})`);
          return res.json({
            status: "success",
            token: token,
            username: user.username,
            fullname: user.fullname
          });
        }
      }
    }

    return res.status(401).json({
      status: "fail",
      message: "Không nhận diện được người dùng hoặc khuôn mặt chưa được đăng ký"
    });

  } catch (err) {
    console.error("Lỗi đăng nhập khuôn mặt:", err.message);
    res.status(500).json({ status: "error", message: err.message });
  }
};

exports.registerFace = async (req, res) => {
  try {
    const { full_name } = req.body;
    if (!full_name) {
      return res.status(400).json({ status: "error", message: "Full name is required" });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ status: "error", message: "No image files provided" });
    }

    const fileBuffers = req.files.map(file => file.buffer);
    const aiResponse = await aiService.registerFace(full_name, fileBuffers);

    if (aiResponse.status === "success") {
      return res.json({
        status: "success",
        message: `Đã đăng ký khuôn mặt cho ${full_name} thành công!`,
        processed_images: aiResponse.processed_images
      });
    } else {
      return res.status(400).json({
        status: "error",
        message: aiResponse.message || "Đăng ký khuôn mặt thất bại"
      });
    }
  } catch (err) {
    console.error("Lỗi đăng ký khuôn mặt:", err.message);
    const detail = err.response?.data?.detail || err.message;
    res.status(500).json({ status: "error", message: detail });
  }
};

exports.logout = (req, res) => {
  res.json({ message: "Đã đăng xuất" });
};

// ── Voice ─────────────────────────────────────────────────────────────────────

/**
 * POST /api/voice/enroll
 * Đăng ký mẫu giọng nói cho user đang đăng nhập.
 * speaker_id lấy từ JWT (req.user.username) — không nhận từ client.
 * Yêu cầu: requireAuth middleware + upload.single('file')
 */
exports.enrollVoice = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ status: "error", message: "No audio file provided" });
    }
    const speaker_id = req.user.username; // Lấy từ JWT — bảo mật
    const result = await aiService.enrollVoice(speaker_id, req.file.buffer, req.file.originalname || 'voice.webm');
    return res.json({
      status: "enrolled",
      speaker_id,
      message: result.message || `Đã ghi nhận mẫu giọng nói cho '${speaker_id}'`,
    });
  } catch (err) {
    console.error("Lỗi đăng ký giọng nói:", err.message);
    res.status(500).json({ status: "error", message: err.message });
  }
};

/**
 * POST /api/voice
 * Nhận lệnh bằng giọng nói (pipeline: xác thực người nói + nhận lệnh).
 * Trả về: { authorized, speaker_id, command, matched_phrase }
 * Yêu cầu: requireAuth middleware + upload.single('file')
 */
exports.recognizeVoice = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ status: "error", message: "No audio file provided" });
    }
    const result = await aiService.recognizeVoice(req.file.buffer, req.file.originalname || 'voice.webm');
    // Chỉ trả về thông tin cần thiết cho UI — không expose score
    return res.json({
      authorized:     result.authorized,
      speaker_id:     result.speaker_id    || null,
      command:        result.command        || null,
      matched_phrase: result.matched_phrase || null,
    });
  } catch (err) {
    console.error("Lỗi nhận dạng giọng nói:", err.message);
    if (err.response?.status === 422) {
      return res.status(422).json({ status: "error", message: "Audio không hợp lệ hoặc quá ngắn" });
    }
    res.status(500).json({ status: "error", message: err.message });
  }
};

exports.getUserFullName = async (req, res) => {
  try {
    const { username } = req.query;
    console.log(username);
    if (!username) {
      return res.status(400).json({ status: "error", message: "Username is required" });
    }
    const user = await UserModel.getUserFullName(username);

    if (!user) {
      return res.status(404).json({ status: "error", message: "User not found" });
    }
    return res.json({
      status: "success",
      message: "Get user full name success",
      user: user
    })
  } catch (err) {
    console.error("Lỗi lấy tên đầy đủ của user:", err.message);
    res.status(500).json({ status: "error", message: err.message });
  }
}