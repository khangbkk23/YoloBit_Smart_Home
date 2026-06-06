const DeviceModel = require('../../models/DeviceModel');
const adafruitService = require('../external/adafruitService');
const deviceConfig = require('../../config/deviceConfig');

// State của Timer/Interval (Sẽ được refactor lên Redis/Queue sau này)
const deviceTimers = {};
const deviceIntervals = {};

class DeviceService {
  // Xử lý điều khiển: Send signal to Ada - Update mode status (DB) - Log action (DB)
  async processControl(device_id, value, trigger_by, user_id) {
    const valUpper = String(value).toUpperCase();
    const device = await DeviceModel.getDeviceById(device_id);

    if (!device) {
      throw { statusCode: 404, message: `Không tìm thấy thiết bị '${device_id}'` };
    }

    let action_label = deviceConfig.content_map[valUpper] || valUpper;

    if (device.statuses && device.statuses.length > 0) {
      const st = device.statuses.find(s => s.value.toUpperCase() === valUpper);
      if (!st) throw { statusCode: 400, message: "Giá trị điều khiển không hợp lệ cho thiết bị này" };
      action_label = st.label;
    } else {
      if (!deviceConfig.allowedValues.includes(valUpper)) {
        throw { statusCode: 400, message: "Giá trị không hợp lệ" };
      }
    }

    const aio_feed = device.feed_id;
    const device_name = device.name;
    const prevStatus = (device.status || 'OFF').toUpperCase();

    // Logic tạo câu log tiếng Việt mượt mà
    let logMessage = "";
    if (deviceConfig.isOffValue(prevStatus) && !deviceConfig.isOffValue(valUpper)) {
      logMessage = device_name.includes("Cửa") ? `Mở ${device_name.toLowerCase()}` : `Bật ${device_name.toLowerCase()}`;
    } else if (!deviceConfig.isOffValue(prevStatus) && deviceConfig.isOffValue(valUpper)) {
      logMessage = device_name.includes("Cửa") ? `Đóng ${device_name.toLowerCase()}` : `Tắt ${device_name.toLowerCase()}`;
    } else if (!deviceConfig.isOffValue(prevStatus) && !deviceConfig.isOffValue(valUpper) && prevStatus !== valUpper) {
      logMessage = `Chuyển trạng thái qua ${action_label} ${device_name.toLowerCase()}`;
    } else {
      logMessage = `${action_label} ${device_name.toLowerCase()}`;
    }

    const finalLog = logMessage + " " + (deviceConfig.trigger_by_map[trigger_by] || trigger_by);

    // Gửi lệnh Adafruit thông qua Service
    try {
      await adafruitService.sendDataToFeed(aio_feed, valUpper);
    } catch (aioe) {
      console.error(`Lỗi kết nối Adafruit IO (${aio_feed}):`, aioe.message);
      if (aioe.code === 'ECONNABORTED') {
        throw { statusCode: 504, message: "Kết nối tới Adafruit IO bị quá hạn (Timeout). Vui lòng thử lại." };
      }
      throw { statusCode: 502, message: "Lỗi kết nối Adafruit IO" };
    }

    // Cập nhật Database
    try {
      await DeviceModel.updateStatus(device_id, valUpper);
      await DeviceModel.logAction(user_id, device_id, finalLog);
    } catch (dbe) {
      console.warn("Lỗi lưu DB: ", dbe);
    }

    // Kích hoạt chế độ Auto Mode (Không chặn thread chính quá lâu)
    this.handleAutoMode(device_id, device, aio_feed, valUpper, user_id);

    return { success: true, device_id, value: finalLog };
  }

  // Xử lý chế độ
  async handleAutoMode(device_id, device, aio_feed, valUpper, user_id) {
    if (deviceTimers[device_id]) {
      clearTimeout(deviceTimers[device_id]);
      delete deviceTimers[device_id];
    }
    if (deviceIntervals[device_id]) {
      clearInterval(deviceIntervals[device_id]);
      delete deviceIntervals[device_id];
    }

    try {
      const config = await DeviceModel.getConfig(device_id);
      if (config && config.auto_timeout > 0) {
        const mode = config.mode || 'none';
        const defStatus = (config.default_status || 'OFF').toUpperCase();

        if (mode === 'timer') {
          if (valUpper !== defStatus) {
            deviceTimers[device_id] = setTimeout(async () => {
              try {
                await adafruitService.sendDataToFeed(aio_feed, defStatus);
                await DeviceModel.updateStatus(device_id, defStatus);
                await DeviceModel.logAction(user_id, device_id, `Hẹn giờ: Tự động trở về trạng thái chỉ định`);
              } catch (err) {
                console.error(`Lỗi hẹn giờ thiết bị ${device_id}:`, err.message);
              }
            }, config.auto_timeout * 1000);
          }
        } else if (mode === 'auto') {
          if (!deviceConfig.isOffValue(valUpper)) {
            let onStatuses = [];
            if (device.statuses && device.statuses.length > 0) {
              onStatuses = device.statuses.filter(s => !deviceConfig.isOffValue(s.value));
            } else {
              onStatuses = [{ value: 'ON', label: 'Bật' }];
            }

            if (onStatuses.length > 0) {
              let currentIndex = onStatuses.findIndex(s => s.value.toUpperCase() === valUpper);
              if (currentIndex === -1) currentIndex = 0;

              deviceIntervals[device_id] = setInterval(async () => {
                currentIndex = (currentIndex + 1) % onStatuses.length;
                const nextStatus = onStatuses[currentIndex].value.toUpperCase();

                try {
                  await adafruitService.sendDataToFeed(aio_feed, nextStatus);
                  await DeviceModel.updateStatus(device_id, nextStatus);
                } catch (err) {
                  console.error(`Lỗi tự động lặp thiết bị ${device_id}:`, err.message);
                }
              }, config.auto_timeout * 1000);
            }
          }
        }
      }
    } catch (cfgErr) {
      console.error("Lỗi đọc cấu hình Auto Mode: ", cfgErr.message);
    }
  }
}

module.exports = new DeviceService();
