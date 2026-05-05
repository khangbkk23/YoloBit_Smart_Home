const UserModel = require('../models/UserModel');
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

exports.logout = (req, res) => {
  res.json({ message: "Đã đăng xuất" });
};
