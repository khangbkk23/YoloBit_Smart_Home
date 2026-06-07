use yolohome2;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;
-- 1. Thêm dữ liệu vào Feed (Luồng dữ liệu)
INSERT INTO Feed (id_feed, name) VALUES 
('bbc-count', 'Thời gian đóng cửa'),
('bbc-temp', 'Nhiệt độ'), 
('bbc-humi', 'Độ ẩm'), 
('bbc-lux', 'Ánh sáng'),
('bbc-fan', 'Quạt mini'),
('bbc-door', 'Cửa thông minh'),
('bbc-neo', 'Đèn NEO');

-- 2. Thêm Người dùng
INSERT INTO User (fullname, username, password, role) VALUES 
('Admin', 'admin', 'admin_123', 'admin'),
('User1', 'user01', 'user_123', 'user'),
('Khang', 'Khang', '1234567', 'user'),
('Bao', 'Bao', '1234567', 'user');


-- 3. Thêm Thiết bị
INSERT INTO Device (id_device, name, description, status, status_default, feed_id) VALUES 
('LED1', 'Đèn NEO', 'Đèn LED nhiều màu', '#000000', '#000000', 'bbc-neo'),
('FAN1', 'Quạt mini', 'Quạt làm mát', '0', '60', 'bbc-fan'),
('DOOR1', 'Cửa tự động', 'Cửa tự động mở cần xác thực khuôn mặt', 'C', 'A', 'bbc-door');


INSERT INTO Device_Status (device_id, status_value, status_label) VALUES 
('LED1', '#FF0000', 'RED'),
('LED1', '#0000FF', 'BLUE'),
('LED1', '#00FF00', 'GREEN'),
('LED1', '#FFFF00', 'YELLOW'),
('LED1', '#000000', 'OFF');

-- Thêm trạng thái cho Quạt (FAN1)
INSERT INTO Device_Status (device_id, status_value, status_label) VALUES 
('FAN1', '0', 'OFF'),
('FAN1', '30', 'LOW'),
('FAN1', '60', 'NORMAL'),
('FAN1', '100', 'HIGH');

-- Thêm trạng thái cho Cửa (DOOR1)
INSERT INTO Device_Status (device_id, status_value, status_label) VALUES 
('DOOR1', 'A', 'OPEN'),
('DOOR1', 'C', 'CLOSE');

-- 4. Thêm Đối tượng quan trắc
INSERT INTO Sensor (id_sensor, name, description, upper_limit, lower_limit, unit, feed_id) VALUES 
('TEMP', 'Nhiệt độ', 'Đo nhiệt độ không khí', 35.0, 20.0, '°C', 'bbc-temp'),
('HUMI', 'Độ ẩm', 'Đo độ ẩm không khí', 70.0, 40.0, '%', 'bbc-humi'),
('LUX', 'Ánh sáng', 'Đo cường độ ánh sáng', 70.0, 40.0, 'lux', 'bbc-lux');

-- 5. Giả lập Dữ liệu quan trắc gửi về
INSERT INTO Sensor_data (value, unit, sensor_id) VALUES 
(0, '%', 'HUMI'),
(0, '°C', 'TEMP'),
(0, 'lux', 'LUX');

-- 7. Thiết lập quan hệ N-N (Phân quyền quan sát và nhận tin)
INSERT INTO Sensor_observe_log (user_id, sensor_id) VALUES (1, 'HUMI'), (1, 'TEMP'), (1, 'LUX');
INSERT INTO Sensor_observe_log (user_id, sensor_id) VALUES (2, 'TEMP');
