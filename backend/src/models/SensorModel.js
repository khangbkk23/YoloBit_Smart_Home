const db = require('../config/db');

// Insert data
exports.insertData = async (gia_tri, don_vi, doi_tuong_id) => {
  const sql = `INSERT INTO Object_data (value, unit, object_id) VALUES (?, ?, ?)`;
  await db.query(sql, [gia_tri, don_vi, doi_tuong_id]);
};

// Get history
exports.getHistory = async (doi_tuong_id, limit) => {
  const sql = `SELECT dl.id_object_data AS ID, dl.value, dl.unit, dl.updated_at, dt.name AS ten_doi_tuong
               FROM Object_data dl
               JOIN Object_observe dt ON dl.object_id = dt.id_object_observe
               WHERE dl.object_id = ?
               ORDER BY dl.updated_at DESC
               LIMIT ?`;
  const [rows] = await db.query(sql, [doi_tuong_id, parseInt(limit)]);
  return rows;
};

exports.getThresholds = async (doi_tuong_id) => {
  const sql = `SELECT name, upper_limit, lower_limit FROM Object_observe WHERE id_object_observe = ?`;
  const [rows] = await db.query(sql, [doi_tuong_id]);
  if (rows.length === 0) throw new Error("Không tìm thấy đối tượng quan sát");
  return { name: rows[0].name, upper: rows[0].upper_limit, lower: rows[0].lower_limit };
}

exports.updateThresholds = async (doi_tuong_id, upper, lower) => {
  const sql = `UPDATE Object_observe SET upper_limit = ?, lower_limit = ? WHERE id_object_observe = ?`;
  await db.query(sql, [upper, lower, doi_tuong_id]);
};

exports.getAllSensors = async () => {
  const sql = `SELECT id_object_observe, name, feed_id, upper_limit, lower_limit, unit FROM Object_observe WHERE feed_id IS NOT NULL`;
  const [rows] = await db.query(sql);
  return rows;
};