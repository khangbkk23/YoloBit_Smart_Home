const UserModel = require('../../models/UserModel');
const aiService = require('../external/aiService');
// Token
const jwt = require('jsonwebtoken');
const JWT_EXPIRES_IN = '30m';

// Bcrypt
const bcrypt = require('bcrypt');
const SALT_ROUNDS = 10;

class AuthService {
  async register(username, password, name) {
    if (!username || username.length < 3) throw { statusCode: 400, message: "username > 3 chars" };
    if (!password || password.length < 6) throw { statusCode: 400, message: "password > 6 chars" };

    const exist = await UserModel.findByUsername(username);
    if (exist) throw { statusCode: 409, message: "Tên đăng nhập đã tồn tại" };

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    const newId = await UserModel.createUser(username, hashedPassword, name || username);
    return { message: "Đăng ký thành công", id: `U-${newId}` };
  }

  async login(username, password) {
    const user = await UserModel.findByUsername(username);
    if (!user) throw { statusCode: 401, message: "Sai tên đăng nhập hoặc mật khẩu" };

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw { statusCode: 401, message: "Sai tên đăng nhập hoặc mật khẩu" };

    const token = jwt.sign(
      { user_id: user.id_user, username: user.username, name: user.fullname, role: user.role },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: JWT_EXPIRES_IN }
    );

    return { token, username: user.username };
  }

  async authenticateFace(fileBuffer, originalname, expectedUsername) {
    if (!fileBuffer) throw { statusCode: 400, message: "No image file provided" };
    if (!expectedUsername) throw { statusCode: 400, message: "Username is required" };

    const aiResponse = await aiService.recognizeFace(fileBuffer, originalname);

    if (aiResponse.status === "success" && aiResponse.faces && aiResponse.faces.length > 0) {
      const detectedName = aiResponse.faces[0].name;

      if (expectedUsername !== detectedName) {
        throw {
          statusCode: 401,
          message: "Khuôn mặt không khớp với tài khoản đang đăng nhập!",
          ai_data: aiResponse.faces[0]
        };
      }

      const user = await UserModel.findByUsername(detectedName);
      if (user) {
        return {
          status: "success",
          message: "Xác thực thành công",
          user: {
            id: user.id_user,
            fullname: user.fullname,
            role: user.role
          },
          ai_data: aiResponse.faces[0]
        };
      }
    }

    throw {
      statusCode: 401,
      message: "Không tìm thấy khuôn mặt hợp lệ hoặc người dùng không tồn tại",
      ai_data: aiResponse?.faces ? aiResponse.faces[0] : null
    };
  }

  async faceLogin(fileBuffer, originalname) {
    if (!fileBuffer) throw { statusCode: 400, message: "No image file provided" };

    const aiResponse = await aiService.recognizeFace(fileBuffer, originalname);

    if (aiResponse.status === "success" && aiResponse.faces && aiResponse.faces.length > 0) {
      const detectedName = aiResponse.faces[0].name;

      if (detectedName !== "Unknown") {
        const user = await UserModel.findByUsername(detectedName);

        if (user) {
          const token = jwt.sign(
            { user_id: user.id_user, username: user.username, name: user.fullname, role: user.role },
            process.env.JWT_SECRET,
            { algorithm: 'HS256', expiresIn: JWT_EXPIRES_IN }
          );

          return {
            status: "success",
            token: token,
            username: user.username,
            fullname: user.fullname
          };
        }
      }
    }

    throw { statusCode: 401, message: "Không nhận diện được người dùng hoặc khuôn mặt chưa được đăng ký" };
  }

  async registerFace(full_name, fileBuffers) {
    if (!full_name) throw { statusCode: 400, message: "Full name is required" };
    if (!fileBuffers || fileBuffers.length === 0) throw { statusCode: 400, message: "No image files provided" };

    const aiResponse = await aiService.registerFace(full_name, fileBuffers);

    if (aiResponse.status === "success") {
      return {
        status: "success",
        message: `Đã đăng ký khuôn mặt cho ${full_name} thành công!`,
        processed_images: aiResponse.processed_images
      };
    } else {
      throw { statusCode: 400, message: aiResponse.message || "Đăng ký khuôn mặt thất bại" };
    }
  }

  async enrollVoice(speaker_id, fileBuffer, originalname) {
    if (!fileBuffer) throw { statusCode: 400, message: "No audio file provided" };
    const result = await aiService.enrollVoice(speaker_id, fileBuffer, originalname);
    return {
      status: "enrolled",
      speaker_id,
      message: result.message || `Đã ghi nhận mẫu giọng nói cho '${speaker_id}'`,
    };
  }

  async recognizeVoice(fileBuffer, originalname) {
    if (!fileBuffer) throw { statusCode: 400, message: "No audio file provided" };
    const result = await aiService.recognizeVoice(fileBuffer, originalname);
    return {
      authorized: result.authorized,
      speaker_id: result.speaker_id || null,
      command: result.command || null,
      matched_phrase: result.matched_phrase || null,
    };
  }

  async getUserFullName(username) {
    if (!username) throw { statusCode: 400, message: "Username is required" };
    const user = await UserModel.getUserFullName(username);
    if (!user) throw { statusCode: 404, message: "User not found" };
    return {
      status: "success",
      message: "Get user full name success",
      user: user
    };
  }
}

module.exports = new AuthService();
