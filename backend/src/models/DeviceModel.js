const db = require('../config/db');

exports.updateStatus = async (device_id, value) => {
  const sql = 'UPDATE Device SET status = ? WHERE id_device = ?';
  await db.query(sql, [value, device_id]);
};

exports.logAction = async (user_id, device_id, value) => {
  const sql = 'INSERT INTO Control (user_id, device_id, content) VALUES (?, ?, ?)';
  await db.query(sql, [user_id, device_id, value]);
};

exports.getHistory = async (device_id, limit) => {
  const sql = `SELECT dk.content, dk.created_at, nd.fullname AS ten_nguoi_dung, nd.username
               FROM Control dk
               JOIN User nd ON dk.user_id = nd.id_user
               WHERE dk.device_id = ?
               ORDER BY dk.created_at DESC
               LIMIT ?`;
  const [rows] = await db.query(sql, [device_id, parseInt(limit)]);
  return rows;
};

exports.getStatus = async (device_id) => {
  const sql = 'SELECT status FROM Device WHERE id_device = ?';
  const [rows] = await db.query(sql, [device_id]);
  return rows.length > 0 ? rows[0].status : null;
};
