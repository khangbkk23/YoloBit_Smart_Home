const db = require('../config/db');

// Insert data
exports.insertData = async (gia_tri, don_vi, sensor_id) => {
  const sql = `INSERT INTO Sensor_data (value, unit, sensor_id) VALUES (?, ?, ?)`;
  await db.query(sql, [gia_tri, don_vi, sensor_id]);
};

// Get history
exports.getHistory = async (sensor_id, limit) => {
  const sql = `SELECT dl.id_object_data AS ID, dl.value, dl.unit, dl.updated_at, dt.name AS sensor_name
               FROM Sensor_data dl
               JOIN Sensor dt ON dl.sensor_id = dt.id_sensor
               WHERE dl.sensor_id = ?
               ORDER BY dl.updated_at DESC
               LIMIT ?`;
  const [rows] = await db.query(sql, [sensor_id, parseInt(limit)]);
  return rows;
};

exports.getThresholds = async (sensor_id) => {
  const sql = `SELECT name, upper_limit, lower_limit FROM Sensor WHERE id_sensor = ?`;
  const [rows] = await db.query(sql, [sensor_id]);
  if (rows.length === 0) throw new Error("Không tìm thấy đối tượng quan sát");
  return { name: rows[0].name, upper: rows[0].upper_limit, lower: rows[0].lower_limit };
}

exports.updateThresholds = async (sensor_id, upper, lower) => {
  const sql = `UPDATE Sensor SET upper_limit = ?, lower_limit = ? WHERE id_sensor = ?`;
  await db.query(sql, [upper, lower, sensor_id]);
};

exports.getAllSensors = async () => {
  const sql = `SELECT id_sensor, name, feed_id, upper_limit, lower_limit, unit FROM Sensor WHERE feed_id IS NOT NULL`;
  const [rows] = await db.query(sql);
  return rows;
};