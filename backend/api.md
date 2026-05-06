# YoloHome Backend API Documentation

Base URL: `http://localhost:5000/api`

## 1. Nhóm API Xác thực (Auth)

### 1.1. Đăng ký tài khoản (Register)
- **Mô tả:** Đăng ký người dùng mới vào hệ thống.
- **Method:** `POST`
- **URL:** `/register`
- **Body (JSON):**
  ```json
  {
    "username": "testuser",
    "password": "password123",
    "name": "Nguyễn Văn Test"
  }
  ```
- **Response:**
  ```json
  {
    "message": "Đăng ký thành công"
  }
  ```

### 1.2. Đăng nhập (Login)
- **Mô tả:** Xác thực người dùng và cấp phát JWT token để gọi các API khác.
- **Method:** `POST`
- **URL:** `/login`
- **Body (JSON):**
  ```json
  {
    "username": "testuser",
    "password": "password123"
  }
  ```
- **Response:**
  ```json
  {
    "message": "Đăng nhập thành công",
    "token": "eyJhbGciOi...",
    "user": {
      "id_user": 1,
      "username": "testuser",
      "fullname": "Nguyễn Văn Test"
    }
  }
  ```

### 1.3. Đăng xuất (Logout)
- **Mô tả:** API báo hiệu đăng xuất thành công (phía frontend sẽ cần xóa token lưu cục bộ).
- **Method:** `POST`
- **URL:** `/logout`
- **Response:**
  ```json
  {
    "message": "Đã đăng xuất"
  }
  ```

---

## 2. Nhóm API Thiết bị (Device)

⚠️ **Lưu ý:** Các API dưới đây bắt buộc phải gửi kèm Header `Authorization: Bearer <token>` (lấy token từ bước Login).

### 2.1. Điều khiển thiết bị
- **Mô tả:** Gửi lệnh điều khiển (Bật/Tắt) tới thiết bị (thông qua Adafruit) và lưu lại lịch sử hành động vào database.
- **Method:** `POST`
- **URL:** `/led`
- **Body (JSON):**
  ```json
  {
    "device_id": "LED1",
    "value": "ON",
    "trigger_by": "Manual"
  }
  ```
  *Chi tiết tham số:*
  - `device_id`: VD: `"LED1"`, `"LED2"`, `"LED3"`
  - `value`: `"ON"`, `"OFF"`, `"OPEN"`, `"CLOSE"`
  - `trigger_by`: `"Manual"` (thủ công), `"Voice"` (giọng nói), `"Face"` (khuôn mặt)

- **Response:**
  ```json
  {
    "success": true,
    "device_id": "LED1",
    "value": "Bật đèn thủ công"
  }
  ```

### 2.2. Xem lịch sử điều khiển thiết bị
- **Mô tả:** Lấy danh sách lịch sử điều khiển của một thiết bị cụ thể.
- **Method:** `GET`
- **URL:** `/history/device`
- **Params (Query):**
  - `thiet_bi_id` (string): ID của thiết bị, VD: `LED1` (Mặc định là `LED1`).
  - `limit` (int): Số lượng bản ghi muốn lấy (Mặc định là `50`, tối đa `1000`).
- **Ví dụ URL:** `/history/device?thiet_bi_id=LED1&limit=20`
- **Response:**
  ```json
  {
    "thiet_bi_id": "LED1",
    "count": 2,
    "data": [
      {
        "value": "Bật đèn thủ công",
        "controlled_by": "Nguyễn Văn Test",
        "username": "testuser",
        "created_at": "2026-04-28T15:00:00Z"
      }
    ]
  }
  ```

---

## 3. Nhóm API Cảm biến (Sensor)

⚠️ **Lưu ý:** Các API dưới đây bắt buộc phải gửi kèm Header `Authorization: Bearer <token>`.

### 3.1. Lấy dữ liệu cảm biến Realtime
- **Mô tả:** Lấy dữ liệu nhiệt độ, độ ẩm và trạng thái đèn mới nhất trực tiếp từ Adafruit IO.
- **Method:** `GET`
- **URL:** `/sensor`
- **Response:**
  ```json
  {
    "bbc-temp": "32.5",
    "bbc-humi": "65",
    "bbc-led1": "ON"
  }
  ```

### 3.2. Xem lịch sử dữ liệu cảm biến
- **Mô tả:** Lấy danh sách dữ liệu lịch sử của một cảm biến cụ thể (nhiệt độ, độ ẩm).
- **Method:** `GET`
- **URL:** `/history/sensor`
- **Params (Query):**
  - `doi_tuong_id` (string): Bắt buộc. ID của đối tượng quan trắc, VD: `TE1` (Nhiệt độ) hoặc `HU1` (Độ ẩm).
  - `limit` (int): Số lượng bản ghi muốn lấy (Mặc định là `50`, tối đa `1000`).
- **Ví dụ URL:** `/history/sensor?doi_tuong_id=TE1&limit=30`
- **Response:**
  ```json
  {
    "doi_tuong_id": "TE1",
    "count": 50,
    "data": [
      {
        "value": "32.5",
        "unit": "°C",
        "updated_at": "2026-04-28T15:00:00Z"
      }
    ]
  }
  ```
