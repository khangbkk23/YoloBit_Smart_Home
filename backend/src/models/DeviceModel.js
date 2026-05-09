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

exports.getAllHistory = async (limit) => {
  const sql = `SELECT dk.content, dk.created_at, nd.fullname, nd.username, dk.device_id
               FROM Control dk
               JOIN User nd ON dk.user_id = nd.id_user
               ORDER BY dk.created_at DESC
               LIMIT ?`;
  const [rows] = await db.query(sql, [parseInt(limit)]);
  return rows;
};

exports.getStatus = async (device_id) => {
  const sql = 'SELECT status FROM Device WHERE id_device = ?';
  const [rows] = await db.query(sql, [device_id]);
  return rows.length > 0 ? rows[0].status : null;
};

exports.getDeviceById = async (device_id) => {
  const sql = 'SELECT * FROM Device WHERE id_device = ?';
  const [rows] = await db.query(sql, [device_id]);
  if (rows.length === 0) return null;
  const device = rows[0];

  const statusSql = 'SELECT status_value AS value, status_label AS label FROM Device_Status WHERE device_id = ?';
  const [statuses] = await db.query(statusSql, [device_id]);
  device.statuses = statuses;

  return device;
};

exports.getAllDevices = async () => {
  const sql = 'SELECT * FROM Device';
  const [devices] = await db.query(sql);

  const statusSql = 'SELECT * FROM Device_Status';
  const [statuses] = await db.query(statusSql);

  const statusesByDevice = {};
  statuses.forEach(s => {
    if (!statusesByDevice[s.device_id]) statusesByDevice[s.device_id] = [];
    statusesByDevice[s.device_id].push({ value: s.status_value, label: s.status_label });
  });

  return devices.map(d => ({
    ...d,
    statuses: statusesByDevice[d.id_device] || []
  }));
};

exports.addDevice = async (id_device, name, feed_id, description) => {
  // Add to Feed first if not exists
  const checkFeed = 'SELECT * FROM Feed WHERE id_feed = ?';
  const [feedRows] = await db.query(checkFeed, [feed_id]);
  if (feedRows.length === 0) {
    const insertFeed = 'INSERT INTO Feed (id_feed, name) VALUES (?, ?)';
    await db.query(insertFeed, [feed_id, name]);
  }

  const insertDevice = 'INSERT INTO Device (id_device, Name, description, status, feed_id) VALUES (?, ?, ?, ?, ?)';
  await db.query(insertDevice, [id_device, name, description || 'Added dynamically', 'OFF', feed_id]);
};

exports.addDeviceStatuses = async (device_id, statuses) => {
  if (!statuses || statuses.length === 0) return;
  const sql = 'INSERT INTO Device_Status (device_id, status_value, status_label) VALUES ?';
  const values = statuses.map(s => [device_id, s.value, s.label]);
  await db.query(sql, [values]);
};

exports.getConfig = async (device_id) => {
  const sql = 'SELECT * FROM Device_Config WHERE device_id = ?';
  const [rows] = await db.query(sql, [device_id]);
  return rows.length > 0 ? rows[0] : null;
};

exports.updateConfig = async (device_id, default_status, mode, auto_timeout) => {
  const checkSql = 'SELECT * FROM Device_Config WHERE device_id = ?';
  const [rows] = await db.query(checkSql, [device_id]);
  if (rows.length > 0) {
    const updateSql = `
      UPDATE Device_Config 
      SET default_status = ?, mode = ?, auto_timeout = ? 
      WHERE device_id = ?
    `;
    await db.query(updateSql, [default_status, mode, auto_timeout, device_id]);
  } else {
    const insertSql = `
      INSERT INTO Device_Config (device_id, default_status, mode, auto_timeout) 
      VALUES (?, ?, ?, ?)
    `;
    await db.query(insertSql, [device_id, default_status, mode, auto_timeout]);
  }
};

exports.updateDeviceDefaultStatus = async (device_id, status_default) => {
  const sql = 'UPDATE Device SET status_default = ? WHERE id_device = ?';
  await db.query(sql, [status_default, device_id]);
};

exports.updateMode = async (device_id, mode) => {
  const sql = 'UPDATE Device_Config SET mode = ? WHERE device_id = ?';
  await db.query(sql, [mode, device_id]);
};

exports.getDeviceDefaultStatus = async (device_id) => {
  const sql = 'SELECT status_default FROM Device WHERE id_device = ?';
  const [rows] = await db.query(sql, [device_id]);
  return rows.length > 0 ? rows[0].status_default : 'ON';
};