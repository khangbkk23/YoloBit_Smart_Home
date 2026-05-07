const db = require('../config/db');

// Register
exports.createUser = async (username, password, name) => {
  const sql = 'INSERT INTO User (username, password, fullname, role) VALUES (?, ?, ?, ?)';
  const [result] = await db.query(sql, [username, password, name, 'user']);
  return result.insertId;
};


// Login
exports.findByUsername = async (username) => {
  const sql = 'SELECT * FROM User WHERE username = ?';
  const [rows] = await db.query(sql, [username]);
  return rows[0];
};
// Find by Fullname (for Face Recognition check)
exports.findByFullname = async (fullname) => {
  const sql = 'SELECT * FROM User WHERE fullname = ?';
  const [rows] = await db.query(sql, [fullname]);
  return rows[0];
};
