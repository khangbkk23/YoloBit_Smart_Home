use yolohome2;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;
-- 1. Thêm dữ liệu vào Feed (Luồng dữ liệu)
INSERT INTO Feed (id_feed, name) VALUES 
('bbc-temp', 'Nhiệt độ'), 
('bbc-humi', 'Độ ẩm'), 
('bbc-lux', 'Ánh sáng'),
('bbc-fan', 'Quạt mini'),
('bbc-door', 'Cửa thông minh');
('bbc-neo', 'Đèn NEO');

-- 1.1. Thêm dữ liệu vào Feed_Value (Dữ liệu giả lập từ Adafruit)
INSERT INTO Feed_Value (ID, ID_Feed, value, created_at) VALUES 
('FV001', 'bbc-temp', '0', NOW()),
('FV002', 'bbc-humi', '0', NOW()),
('FV003', 'bbc-lux', '0', NOW()),
('FV005', 'bbc-fan', '0', NOW()),
('FV006', 'bbc-door', 'CLOSE', NOW()),
('FV007', 'bbc-neo', '#000000', NOW());


-- 2. Thêm Người dùng
INSERT INTO User (fullname, username, password, role) VALUES 
('Nguyễn Văn Admin', 'admin', 'admin_123', 'admin'),
('Trần Thị User', 'user01', 'user_123', 'user');

-- 3. Thêm Thiết bị
INSERT INTO Device (id_device, Name, description, status, feed_id) VALUES 
('LED1', 'Đèn NEO', 'Đèn LED nhiều màu', 'OFF', 'bbc-neo'),
('FAN1', 'Quạt mini', 'Quạt làm mát', 'OFF', 'bbc-fan'),
('DOOR1', 'Cửa thông minh', 'Cửa mở cần xác thực khuôn mặt', 'CLOSE', 'bbc-door');

-- 4. Thêm Đối tượng quan trắc
INSERT INTO Object_observe (id_object_observe, name, description, upper_limit, lower_limit, unit, feed_id) VALUES 
('TEMP', 'Nhiệt độ', 'Đo nhiệt độ không khí', 35.0, 20.0, '°C', 'bbc-temp'),
('HUMI', 'Độ ẩm', 'Đo độ ẩm không khí', 70.0, 40.0, '%', 'bbc-humi'),
('LUX', 'Ánh sáng', 'Đo cường độ ánh sáng', 500.0, 50, 'lux', 'bbc-lux');

-- 5. Giả lập Dữ liệu quan trắc gửi về
INSERT INTO Object_data (value, unit, object_id) VALUES 
(60.0, '%', 'HUMI'),
(26.0, '°C', 'TEMP'),
(100, 'lux', 'LUX');

-- 7. Thiết lập quan hệ N-N (Phân quyền quan sát và nhận tin)
INSERT INTO Object_observe_log (user_id, object_id) VALUES (1, 'HUMI'), (1, 'TEMP'), (1, 'LIGHT');
INSERT INTO Object_observe_log (user_id, object_id) VALUES (2, 'TEMP');
