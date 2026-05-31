# YoloHome

YoloHome is a smart home management system that integrates a Node.js backend, a FastAPI-based AI service, a web frontend, and a MySQL database.

## Project Structure

- `backend/`: Core Node.js Backend. Provides APIs for user management, device control, and data retrieval. Built with Express and MySQL2.
- `ai_service/`: Python-based service for AI operations and data processing. Built with FastAPI, scikit-learn, and pandas.
- `frontend/`: Web frontend interface using HTML, CSS, and JS.
- `database/`: MySQL database initialization and setup scripts (tables, inserts, triggers).

## Prerequisites

- Node.js (v18+)
- Python (v3.10+)
- MySQL

## Setup & Installation

### 1. Database
- Create a MySQL database for YoloHome.
- Execute the SQL scripts in `database/` in the following order:
  1. `create.sql` (Schema definition)
  2. `trigger.sql` (Database triggers)
  3. `insert.sql` (Initial seed data)

### 2. Backend
```bash
cd backend
npm install
npm start
# Or for development: npm run dev
```

### 3. AI Service
```bash
# Continue
cd ai_service
.\venv\Scripts\Activate.ps1
# or source venv/Scripts/activate with Git Bash
uvicorn main:app --reload --port 8000
```

### 4. Frontend
```bash
cd frontend
# Continue..
```

## Hướng dẫn chạy dự án

### Tạo database MySQL hoặc SQL Server khác
```bash
// MySQL
cd database
mysql -u root -p < create.sql
mysql -u root -p yolohome < insert.sql
mysql -u root -p yolohome < trigger.sql
```
hoặc

```bash
// SQL Server
cd database
sqlcmd -S localhost -U root -P [YOURPASSWORD] -i create.sql
sqlcmd -S localhost -U root -P [YOURPASSWORD] -d yolohome -i insert.sql
sqlcmd -S localhost -U root -P [YOURPASSWORD] -d yolohome -i trigger.sql
```

hoặc copy-paste từng file sql chạy trong MySQL Workbench (hoặc DBMS khác(tự sửa code sql))

### Sửa config database MySQL trong file .env
```python
# backend/.env
DB_PASS=[YOURPASSWORD]
```
### Chạy server
```bash
// Server mặc định port 5000
cd backend
// npm install nếu chưa install
npm run dev
```

Truy cập http://localhost:8000 để thao tác trên giao diện

## Hướng dẫn test một vài api bằng PostMan (for Backend)

### Test API Đăng nhập
```bash
POST http://localhost:5000/api/login

Body:
{
    "username": "admin",
    "password": "admin_123"
}
```

### Lấy token
```bash
POST http://localhost:5000/api/login

Body:
{
    "username": "admin",
    "password": "admin_123"
}
```

### Dán token vào header Authorization
```bash
Authorization: Bearer <token>
```

### Test API Lấy lịch sử điều khiển thiết bị
```bash
GET http://localhost:5000/api/history/device?thiet_bi_id=LED1&limit=10
```

### Test API Lấy lịch sử dữ liệu quan trắc
```bash
GET http://localhost:5000/api/history/sensor?doi_tuong_id=TE1&limit=10
```
