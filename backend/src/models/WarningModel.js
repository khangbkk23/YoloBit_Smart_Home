const db = require('../config/db');

exports.getAll = async (limit) => {
  const sql = `SELECT w.id_warning, w.content, w.created_at,
               oo.name AS sensor_name, oo.id_object_observe AS object_id
               FROM Warning w
               JOIN Object_observe oo ON w.object_id = oo.id_object_observe
               ORDER BY w.created_at DESC LIMIT ?`;
  const [rows] = await db.query(sql, [parseInt(limit)]);
  return rows;
};

exports.insert = async (content, object_id) => {
  await db.query(`INSERT INTO Warning (content, object_id) VALUES (?, ?)`, [content, object_id]);
};
