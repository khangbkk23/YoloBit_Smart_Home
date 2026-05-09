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