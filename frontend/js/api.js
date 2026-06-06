const API_URL = "http://localhost:5000/api";

const ApiService = {
  getToken: () => localStorage.getItem("yolohome_token"),
  getUser: () => localStorage.getItem("yolohome_user"),
  getUserFullName: async (username) => ApiService._get(`/user/fullname?username=${username}`),
  setAuth: (token, username) => {
    localStorage.setItem("yolohome_token", token);
    localStorage.setItem("yolohome_user", username);
  },
  clearAuth: () => {
    localStorage.removeItem("yolohome_token");
    localStorage.removeItem("yolohome_user");
  },
  isLoggedIn() { return !!this.getToken(); },

  _auth() { return { "Authorization": `Bearer ${ApiService.getToken()}` }; },
  _json() { return { ...ApiService._auth(), "Content-Type": "application/json" }; },

  async _get(path) {
    const res = await fetch(`${API_URL}${path}`, { headers: this._auth() });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  login: async (username, password) => {
    const res = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  register: async (name, username, password) => {
    const res = await fetch(`${API_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, username, password })
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  getSensors: async () => ApiService._get('/sensor'),
  // Control device
  sendLed: async (device_id, value, trigger_by = "Manual", username = "System") => {
    const res = await fetch(`${API_URL}/led`, {
      method: "POST",
      headers: ApiService._json(),
      body: JSON.stringify({ device_id, value, trigger_by, username })
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },
  // Get device status
  getDeviceStatus: async (device_id) => ApiService._get(`/device/status?device_id=${device_id}`),

  getDeviceHistory: async (device_id, limit = 20) =>
    ApiService._get(`/history/device?thiet_bi_id=${device_id}&limit=${limit}`),

  getSensorHistory: async (sensor_id, limit = 30) =>
    ApiService._get(`/history/sensor?sensor_id=${sensor_id}&limit=${limit}`),

  getNotifications: async (limit = 100) =>
    ApiService._get(`/notifications?limit=${limit}`),

  getThreshold: async (sensor_id) =>
    ApiService._get(`/threshold?sensor_id=${sensor_id}`),

  updateThreshold: async (sensor_id, upper, lower) => {
    const res = await fetch(`${API_URL}/threshold`, {
      method: 'PUT',
      headers: ApiService._json(),
      body: JSON.stringify({ sensor_id, upper, lower })
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  getDevices: async () => ApiService._get('/devices'),

  addComponent: async (device_id, name, feed_id, description, statuses) => {
    const res = await fetch(`${API_URL}/device/component`, {
      method: "POST",
      headers: ApiService._json(),
      body: JSON.stringify({ device_id, name, feed_id, description, statuses })
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  getDeviceConfig: async (device_id) =>
    ApiService._get(`/device/config?device_id=${device_id}`),

  updateDeviceConfig: async (device_id, default_status, status_default, mode, auto_timeout) => {
    const res = await fetch(`${API_URL}/device/config`, {
      method: "POST",
      headers: ApiService._json(),
      body: JSON.stringify({ device_id, default_status, status_default, mode, auto_timeout })
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  recognizeFace: async (blob, username) => {
    const formData = new FormData();
    formData.append("file", blob, "webcam.jpg");
    formData.append("username", username);

    // Gọi API authenticate ở Backend Node.js
    const res = await fetch(`${API_URL}/authenticate`, {
      method: "POST",
      body: formData // Gửi lên Backend (port 5000), sau đó Backend sẽ forward sang AI Service
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  recognizeVoice: async (blob) => {
    const formData = new FormData();
    formData.append("file", blob, "voice.webm");

    // Gọi API nhận dạng giọng nói ở Backend Node.js (giống pattern recognizeFace)
    const res = await fetch(`${API_URL}/voice`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${ApiService.getToken()}` },
      body: formData
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  registerFace: async (formData) => {
    const res = await fetch(`${API_URL}/register-face`, {
      method: "POST",
      body: formData
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  enrollVoice: async (blob) => {
    const formData = new FormData();
    formData.append("file", blob, "voice.webm");
    const res = await fetch(`${API_URL}/voice/enroll`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${ApiService.getToken()}` },
      body: formData
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  },

  faceLogin: async (blob) => {
    const formData = new FormData();
    formData.append("file", blob, "webcam.jpg");

    const res = await fetch(`${API_URL}/face-login`, {
      method: "POST",

      body: formData
    });
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  }
};