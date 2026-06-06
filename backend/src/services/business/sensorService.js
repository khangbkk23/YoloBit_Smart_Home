const SensorModel = require('../../models/SensorModel');
const DeviceModel = require('../../models/DeviceModel');
const { reloadThresholds } = require('../external/adafruitService');

class SensorService {
  async getRealTime() {
    const results = {};

    const sensorList = await SensorModel.getAllSensors();
    for (const s of sensorList) {
      const history = await SensorModel.getHistory(s.id_sensor, 1);
      results[s.feed_id] = history.length > 0 ? history[0].value : "0";
    }

    // Get all device statuses
    const devices = await DeviceModel.getAllDevices();
    devices.forEach(device => {
      results[device.feed_id] = device.status || "OFF";
    });

    return results;
  }

  async getHistory(sensor_id, rawLimit) {
    if (!sensor_id) throw { statusCode: 400, message: "Thiếu đối tượng quan trắc cần theo dõi trong param" };

    const num = parseInt(rawLimit);
    let limit = 50;
    if (num <= 1000) limit = num;

    const rows = await SensorModel.getHistory(sensor_id, limit);

    let stats = null;
    if (rows.length > 0) {
      const values = rows.map(r => parseFloat(r.value)).filter(v => !isNaN(v));
      if (values.length > 0) {
        stats = {
          min: Math.min(...values),
          max: Math.max(...values),
          avg: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
        };
      }
    }

    const data = rows.map(r => ({
      id: r.ID,
      value: r.value,
      don_vi: r.unit,
      created_at: r.updated_at
    }));

    return {
      sensor_id: sensor_id,
      sensor_name: rows.length > 0 ? rows[0].sensor_name : null,
      count: data.length,
      stats,
      data
    };
  }

  async getThreshold(sensor_id) {
    if (!sensor_id) throw { statusCode: 400, message: 'Thiếu sensor_id' };
    const thr = await SensorModel.getThresholds(sensor_id);
    return { sensor_id, ...thr };
  }

  async updateThreshold(sensor_id, upper, lower) {
    if (!sensor_id) throw { statusCode: 400, message: 'Thiếu sensor_id' };
    if (upper == null || lower == null) throw { statusCode: 400, message: 'Thiếu upper hoặc lower' };
    if (parseFloat(lower) >= parseFloat(upper)) throw { statusCode: 400, message: 'Ngưỡng thấp phải nhỏ hơn ngưỡng cao' };

    await SensorModel.updateThresholds(sensor_id, parseFloat(upper), parseFloat(lower));
    await reloadThresholds();
    return { success: true, sensor_id, upper: parseFloat(upper), lower: parseFloat(lower) };
  }
}

module.exports = new SensorService();
