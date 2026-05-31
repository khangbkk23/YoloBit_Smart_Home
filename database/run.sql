-- Tạo database
DROP DATABASE IF EXISTS yolohome2;
CREATE DATABASE yolohome2 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
use yolohome2;

SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

-- Bảng 1: Feed
CREATE TABLE Feed (
    id_feed VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 2: User
CREATE TABLE User (
    id_user INT AUTO_INCREMENT PRIMARY KEY,
    fullname VARCHAR(255) NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 3: Device
CREATE TABLE Device (
    id_device VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50),
    status_default VARCHAR(50),
    feed_id VARCHAR(255) UNIQUE,
    FOREIGN KEY (feed_id) REFERENCES Feed(id_feed) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 4: Device_Status
CREATE TABLE Device_Status (
    id_status INT AUTO_INCREMENT PRIMARY KEY,
    device_id VARCHAR(255) NOT NULL,
    status_value VARCHAR(50) NOT NULL, -- Giá trị thực tế điều khiển (ví dụ: red, black, 0, 30, OPEN, CLOSE)
    status_label VARCHAR(100),         -- Tên hiển thị UI (ví dụ: Đỏ, Đen (Tắt), Low, High, Mở, Đóng)
    FOREIGN KEY (device_id) REFERENCES Device(id_device) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 5: Sensor
CREATE TABLE Sensor (
    id_sensor VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    upper_limit FLOAT,
    lower_limit FLOAT,
    unit VARCHAR(50),
    feed_id VARCHAR(255) UNIQUE,
    FOREIGN KEY (feed_id) REFERENCES Feed(id_feed) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 6: Sensor_data
CREATE TABLE Sensor_data (
    id_object_data INT AUTO_INCREMENT PRIMARY KEY,
    value FLOAT,
    unit VARCHAR(50),
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    sensor_id VARCHAR(255),
    FOREIGN KEY (sensor_id) REFERENCES Sensor(id_sensor) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 7: Warning
CREATE TABLE Warning (
    id_warning INT AUTO_INCREMENT PRIMARY KEY,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    sensor_id VARCHAR(255),
    FOREIGN KEY (sensor_id) REFERENCES Sensor(id_sensor) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 8: Control
CREATE TABLE Control (
    user_id INT,
    device_id VARCHAR(255),
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, device_id, created_at),
    FOREIGN KEY (user_id) REFERENCES User(id_user),
    FOREIGN KEY (device_id) REFERENCES Device(id_device)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 9: Sensor_observe_log
CREATE TABLE Sensor_observe_log (
    user_id INT,
    sensor_id VARCHAR(255),
    PRIMARY KEY (user_id, sensor_id),
    FOREIGN KEY (user_id) REFERENCES User(id_user),
    FOREIGN KEY (sensor_id) REFERENCES Sensor(id_sensor)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 10: Warning_log
CREATE TABLE Warning_log (
    user_id INT,
    warning_id INT,
    PRIMARY KEY (user_id, warning_id),
    FOREIGN KEY (user_id) REFERENCES User(id_user),
    FOREIGN KEY (warning_id) REFERENCES Warning(id_warning)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bảng 11: Device_config
CREATE TABLE Device_Config (
    device_id VARCHAR(255) PRIMARY KEY, 
    default_status VARCHAR(50), -- Trạng thái mặc định khi bật
    mode VARCHAR(20) DEFAULT 'none', -- Chế độ điều khiển: none, timer, auto
    auto_timeout INT DEFAULT 0, -- Thời gian tự động chuyển trạng thái (tính bằng giây)
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (device_id) REFERENCES Device(id_device) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


USE yolohome2;

-- Đảm bảo session hiện tại dùng utf8mb4
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

DELIMITER $$

-- =====================================================================
-- TRIGGER 1: BEFORE INSERT on Sensor_data
-- Mục đích: Kiểm tra unit không được để trống trước khi ghi vào DB
-- =====================================================================
DROP TRIGGER IF EXISTS before_insert_sensor_data$$

CREATE TRIGGER before_insert_sensor_data
BEFORE INSERT ON Sensor_data
FOR EACH ROW
BEGIN
    IF NEW.unit IS NULL OR TRIM(NEW.unit) = '' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Lỗi: Đơn vị (unit) không được để trống khi ghi dữ liệu cảm biến.';
    END IF;
END$$

-- =====================================================================
-- TRIGGER 2: AFTER INSERT on Sensor_data
-- Mục đích: Tự động tạo cảnh báo (Warning) chống spam khi giá trị vượt ngưỡng
-- =====================================================================
DROP TRIGGER IF EXISTS after_insert_sensor_data_warning$$

CREATE TRIGGER after_insert_sensor_data_warning
AFTER INSERT ON Sensor_data
FOR EACH ROW
BEGIN
    DECLARE v_nguong_tren   FLOAT;
    DECLARE v_nguong_duoi   FLOAT;
    DECLARE v_ten_cam_bien  VARCHAR(255);
    
    -- Biến tạm để lưu nội dung cảnh báo/thông báo
    DECLARE v_new_warning   VARCHAR(255);
    DECLARE v_last_warning  VARCHAR(255);
    DECLARE v_is_normal     BOOLEAN DEFAULT FALSE;

    -- Lấy ngưỡng và tên đối tượng từ bảng Sensor thay vì Object_observe
    SELECT upper_limit, lower_limit, name
    INTO   v_nguong_tren, v_nguong_duoi, v_ten_cam_bien
    FROM   Sensor
    WHERE  id_sensor = NEW.sensor_id;

    -- Lấy ra nội dung log MỚI NHẤT của cảm biến này từ bảng Warning
    SELECT content INTO v_last_warning
    FROM Warning
    WHERE sensor_id = NEW.sensor_id
    ORDER BY id_warning DESC 
    LIMIT 1;

    -- 1. Kiểm tra vượt ngưỡng trên
    IF v_nguong_tren IS NOT NULL AND NEW.value > v_nguong_tren THEN
        SET v_new_warning = CONCAT(
            'CẢNH BÁO CAO: ', v_ten_cam_bien,
            ' đang ở mức ', NEW.value, ' ', NEW.unit,
            ' — vượt ngưỡng trên (', v_nguong_tren, ' ', NEW.unit, ')'
        );
        
    -- 2. Kiểm tra xuống dưới ngưỡng dưới
    ELSEIF v_nguong_duoi IS NOT NULL AND NEW.value < v_nguong_duoi THEN
        SET v_new_warning = CONCAT(
            'CẢNH BÁO THẤP: ', v_ten_cam_bien,
            ' đang ở mức ', NEW.value, ' ', NEW.unit,
            ' — xuống dưới ngưỡng (', v_nguong_duoi, ' ', NEW.unit, ')'
        );
        
    -- 3. Trường hợp dữ liệu bình thường (nằm trong khoảng an toàn)
    ELSE
        SET v_is_normal = TRUE;
        SET v_new_warning = CONCAT(
            'THÔNG BÁO: ', v_ten_cam_bien, 
            ' đã trở lại mức bình thường (', NEW.value, ' ', NEW.unit, ')'
        );
    END IF;

    -- XỬ LÝ GHI LOG VÀO BẢNG WARNING (Đã áp dụng logic chống spam)
    IF v_is_normal = FALSE THEN
        -- Trường hợp có CẢNH BÁO (Cao/Thấp): 
        
        IF NEW.value > v_nguong_tren THEN
            -- Đang ở trạng thái CAO: Chỉ ghi log nếu log cuối cùng KHÔNG bắt đầu bằng 'CẢNH BÁO CAO'
            IF v_last_warning IS NULL OR v_last_warning NOT LIKE 'CẢNH BÁO CAO%' THEN
                INSERT INTO Warning (content, sensor_id)
                VALUES (v_new_warning, NEW.sensor_id);
            END IF;
            
        ELSEIF NEW.value < v_nguong_duoi THEN
            -- Đang ở trạng thái THẤP: Chỉ ghi log nếu log cuối cùng KHÔNG bắt đầu bằng 'CẢNH BÁO THẤP'
            IF v_last_warning IS NULL OR v_last_warning NOT LIKE 'CẢNH BÁO THẤP%' THEN
                INSERT INTO Warning (content, sensor_id)
                VALUES (v_new_warning, NEW.sensor_id);
            END IF;
        END IF;
        
    ELSE
        -- Trường hợp BÌNH THƯỜNG:
        -- Chỉ ghi log "trở lại bình thường" nếu trạng thái ngay trước đó LÀ MỘT CẢNH BÁO (Cao hoặc Thấp).
        IF v_last_warning IS NOT NULL AND v_last_warning LIKE 'CẢNH BÁO%' THEN
            INSERT INTO Warning (content, sensor_id)
            VALUES (v_new_warning, NEW.sensor_id);
        END IF;
    END IF;
    
END$$

DELIMITER ;

use yolohome2;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;
-- 1. Thêm dữ liệu vào Feed (Luồng dữ liệu)
INSERT INTO Feed (id_feed, name) VALUES 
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
