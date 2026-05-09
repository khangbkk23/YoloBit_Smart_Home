const db = require('../config/db');

exports.getAll = async (limit) => {
  const sql = `SELECT w.id_warning, w.content, w.created_at,
               s.name AS sensor_name, s.id_sensor
               FROM Warning w
               JOIN Sensor s ON w.sensor_id = s.id_sensor
               ORDER BY w.created_at DESC LIMIT ?`;
  const [rows] = await db.query(sql, [parseInt(limit)]);
  return rows;
};

exports.insert = async (content, sensor_id) => {
  await db.query(`INSERT INTO Warning (content, sensor_id) VALUES (?, ?)`, [content, sensor_id]);
};
