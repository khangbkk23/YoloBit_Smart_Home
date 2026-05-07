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

    // 1. Gọi sang AI Service qua axios để nhận diện khuôn mặt
    const aiResponse = await aiService.recognizeFace(req.file.buffer, req.file.originalname);
    
    if (aiResponse.faces && aiResponse.faces.length > 0) {
      console.log(`--- DEBUG: AI Result: ${aiResponse.faces[0].name} (Score: ${aiResponse.faces[0].score})`);
    } else {
      console.log(`--- DEBUG: AI Service returned success but NO FACES found.`);
    }

    // 2. Kiểm tra logic xác thực với Database
    if (aiResponse.status === "success" && aiResponse.faces && aiResponse.faces.length > 0) {
      const detectedName = aiResponse.faces[0].name;

      if (detectedName !== "Unknown") {
        // Tìm user trong database có fullname trùng với tên AI nhận diện
        const user = await UserModel.findByFullname(detectedName);

        if (user) {
          // Khớp cả AI và Database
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
    }

    // Nếu không khớp hoặc là Unknown
    res.status(401).json({
      status: "fail",
      message: "Không tìm thấy người dùng hợp lệ trong hệ thống",
      ai_data: aiResponse.faces ? aiResponse.faces[0] : null
    });

  } catch (err) {
    console.error("Lỗi xác thực khuôn mặt:", err.message);
    res.status(500).json({ status: "error", message: err.message });
  }
};

exports.logout = (req, res) => {
  res.json({ message: "Đã đăng xuất" });
};
