# YoloHome - Smart Home Management System

YoloHome is a comprehensive smart home management system that integrates real-time IoT device control via Adafruit IO, environmental monitoring, and advanced AI features such as facial recognition and voice control.

## Key Features

- **Real-time Monitoring:** Continuously updates data from temperature, humidity, and light sensors.
- **Flexible Device Control:** Manages various types of devices (LEDs, Fans, Doors, Pumps) either manually or automatically.
- **Automation:** Sets warning thresholds for sensors and configures timers/auto-modes for devices.
- **Facial Recognition:** Secure login and device control authentication using AI models.
- **Voice Control:** Operates household devices through natural language voice commands.
- **Visual Analytics:** Tracks data history through intuitive interactive charts.

## Project Architecture

The project is designed with a distributed services architecture. Below is the detailed folder structure and the purpose of each component:

```text
YoloHome/
├── ai_service/                 # Independent Python AI Service (FastAPI)
│   ├── main.py                 # FastAPI application entry point, mounts APIs
│   ├── requirements.txt        # Python dependencies for the AI service
│   └── src/                    # AI service source code
│       ├── api/                # API router definitions
│       │   ├── face.py         # Routes for facial recognition tasks
│       │   └── speech.py       # Routes for voice command processing
│       └── services/           # Core ML logic algorithms
│           ├── face_recognition.py   # Facial feature extraction and matching
│           └── speech_recognition.py # Audio transcription and command parsing
├── backend/                    # Node.js & Express API Server
│   ├── server.js               # Main entry point for the backend, serves frontend & APIs
│   ├── package.json            # Node.js dependencies and scripts
│   ├── .env                    # Example environment variables (Database config, Port, etc.)
│   └── src/                    # Backend source code
│       ├── config/             # Configuration files (e.g., MySQL Database connection)
│       ├── controllers/        # Request handlers (authController, deviceController, etc.)
│       ├── middlewares/        # Custom middlewares (e.g., JWT authentication)
│       ├── models/             # Database queries and data mapping
│       ├── routes/             # Express API routes (authRoutes, deviceRoutes, etc.)
│       └── services/           # Complex logic processing
│           ├── business/       # App logic (authService, deviceService, sensorService)
│           └── external/       # Integrations (adafruitService, aiService, mqttService)
├── database/                   # MySQL Database Scripts
│   ├── create.sql              # Defines the database schema (tables structure)
│   ├── insert.sql              # Seeds initial data (default users, devices)
│   ├── trigger.sql             # Defines database triggers for automated logging/updates
│   ├── run.sql                 # Comprehensive script to run all setups
│   └── testquery.sql           # Useful queries for testing the database
└── frontend/                   # Web User Interface
    ├── html/
    │   └── index.html          # Main HTML layout, UI components, and Modals
    ├── css/
    │   └── style.css           # Vanilla CSS styles, animations, and themes
    └── js/
        ├── api.js              # Handles all fetch requests to backend and AI APIs
        └── main.js             # Core UI logic, Chart.js, device toggles, DOM manipulation
```

## Technology Stack

- **Frontend:** HTML, CSS, JavaScript.
- **Backend:** Node.js, Express, MySQL2.
- **AI Service:** Python, FastAPI, PyTorch (FaceNet), OpenCV, OpenAI Whisper, Librosa.
- **Database:** MySQL.
- **IoT Platform:** Adafruit IO.

---

## Installation & Setup Guide

### System Requirements

- **Node.js** (v18 or higher)
- **Python** (v3.10 or higher)
- **MySQL Server** (or MySQL Workbench)

### Step 1: Database Initialization (MySQL)

You need to create the database and import the data in the correct order (to avoid foreign key constraints errors):

**Method 1: Using Command Line / Terminal:**
```bash
cd database
mysql -u root -p < create.sql
mysql -u root -p yolohome < insert.sql
mysql -u root -p yolohome < trigger.sql
```

**Method 2: Using GUI tools (MySQL Workbench):**
- Open the files in order and execute all their contents:
  1. `create.sql` (Creates table structures)
  2. `insert.sql` (Inserts sample users and devices)
  3. `trigger.sql` (Creates database triggers)

---

### Step 2: Running the Backend Server

The backend handles logic, connects to the database, and serves the Frontend interface.

```bash
cd backend
# Install dependencies
npm install
```

**Environment Variables Configuration:**
Create a `.env` file inside the `backend` directory and update your Database credentials:
```env
# backend/.env
DB_PASS=Your_MySQL_Password
PORT=5000
```

**Run the Server:**
```bash
# Run in development mode
npm run dev

# Or run normally
npm start
```
*The interface and API will be served at: `http://localhost:5000`*

---

### Step 3: Running the AI Service

The AI Service provides facial and voice recognition APIs on port 8000.

```bash
cd ai_service

# Create a Virtual Environment (Recommended)
python -m venv venv

# Activate on Windows:
.\venv\Scripts\activate
# Activate on Mac/Linux:
source venv/bin/activate

# Install required Python libraries
pip install -r requirements.txt

# Start the FastAPI Server
uvicorn main:app --reload --port 8000
```
*The AI Service will run at `http://localhost:8000`.*

---

### Step 4: Accessing the Application

Once both the Backend and AI Service are running, open your browser and navigate to:

**[http://localhost:5000](http://localhost:5000)**

*Tip: The default account for testing (if you ran `insert.sql`) is:*
- *Username:* `admin`
- *Password:* `admin_123`

---

## API Testing Example via Postman (For Backend)

If you wish to test the APIs without the Web interface:

**1. Login to get Token:**
- **URL:** `POST http://localhost:5000/api/login`
- **Body (JSON):**
  ```json
  {
      "username": "admin",
      "password": "admin_123"
  }
  ```
- **Result:** You will receive an authentication Token string.

**2. Attach Token to subsequent Requests:**
- Go to the **Authorization** tab -> Select **Bearer Token** -> Paste the Token string you just received.

**3. API to get sensor history data:**
- **URL:** `GET http://localhost:5000/api/history/sensor?doi_tuong_id=TE1&limit=10`

**4. API to get device history data:**
- **URL:** `GET http://localhost:5000/api/history/device?thiet_bi_id=LED1&limit=10`
