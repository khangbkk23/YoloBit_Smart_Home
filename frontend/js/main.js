// ── State ──────────────────────────────────────────────────────────────────
const state = {
  page: 'home',
  device: 'LED1',
  trigger: 'Manual',
  sensor: 'TE1',
  chart: null,
  sensorTimer: null,
  allNotifications: [],
  notifFilter: 'all',
};

const DEVICE_NAMES = {
  'LED1': 'LED1 — Phòng khách',
  'LED2': 'LED2 — Phòng ngủ',
};

const SENSOR_META = {
  'TE1': { label: 'Lịch sử nhiệt độ', name: 'TE1 — Phòng khách', icon: '🌡️', color: '#fb923c', unit: '°C',  statClass: 'temp'  },
  'TE2': { label: 'Lịch sử nhiệt độ', name: 'TE2 — Phòng ngủ',   icon: '🌡️', color: '#fb923c', unit: '°C',  statClass: 'temp'  },
  'HU1': { label: 'Lịch sử độ ẩm',   name: 'HU1 — Phòng khách', icon: '💧', color: '#38bdf8', unit: '%',   statClass: 'humi'  },
  'HU2': { label: 'Lịch sử độ ẩm',   name: 'HU2 — Phòng ngủ',   icon: '💧', color: '#38bdf8', unit: '%',   statClass: 'humi'  },
  'LI1': { label: 'Lịch sử ánh sáng',name: 'LI1 — Phòng khách', icon: '☀️', color: '#facc15', unit: 'lux', statClass: 'light' },
  'LI2': { label: 'Lịch sử ánh sáng',name: 'LI2 — Phòng ngủ',   icon: '☀️', color: '#facc15', unit: 'lux', statClass: 'light' },
};

const DATA_TYPE_OPTIONS = {
  'temp':  [{ value: 'TE1', label: 'TE1 — Phòng khách' }, { value: 'TE2', label: 'TE2 — Phòng ngủ' }],
  'humi':  [{ value: 'HU1', label: 'HU1 — Phòng khách' }, { value: 'HU2', label: 'HU2 — Phòng ngủ' }],
  'light': [{ value: 'LI1', label: 'LI1 — Phòng khách' }, { value: 'LI2', label: 'LI2 — Phòng ngủ' }],
};

const TRIGGER_HINTS = {
  'Manual': null,
  'Voice': 'Gửi lệnh bằng giọng nói — chọn bật hoặc tắt bên dưới.',
  'Face':  'Gửi lệnh bằng nhận diện khuôn mặt — chọn bật hoặc tắt bên dưới.',
};

// ── Auth ────────────────────────────────────────────────────────────────────
(function init() {
  if (ApiService.isLoggedIn()) startApp(ApiService.getUser());
})();

function switchTab(tab) {
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
  document.querySelectorAll('.auth-tab').forEach((el, i) =>
    el.classList.toggle('active', tab === 'login' ? i === 0 : i === 1));
  document.getElementById('login-error').textContent = '';
  document.getElementById('reg-error').textContent = '';
}

async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  try {
    const r = await ApiService.login(username, password);
    if (!r.ok) { errEl.textContent = r.data.error || 'Đăng nhập thất bại'; return; }
    ApiService.setAuth(r.data.token, r.data.username);
    startApp(r.data.username);
  } catch { errEl.textContent = 'Không kết nối được server'; }
}

async function doRegister() {
  const name     = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl    = document.getElementById('reg-error');
  errEl.textContent = '';
  try {
    const r = await ApiService.register(name, username, password);
    if (!r.ok) { errEl.textContent = r.data.error || 'Đăng ký thất bại'; return; }
    errEl.style.color = '#4ade80';
    errEl.textContent = 'Đăng ký thành công! Đang chuyển...';
    setTimeout(() => {
      errEl.style.color = '';
      document.getElementById('login-username').value = username;
      switchTab('login');
    }, 1200);
  } catch { errEl.textContent = 'Không kết nối được server'; }
}

function doLogout() {
  ApiService.clearAuth();
  clearInterval(state.sensorTimer);
  document.getElementById('app-section').classList.add('hidden');
  document.getElementById('auth-section').classList.remove('hidden');
  document.getElementById('login-password').value = '';
}

function startApp(username) {
  document.getElementById('auth-section').classList.add('hidden');
  document.getElementById('app-section').classList.remove('hidden');
  document.getElementById('nav-username').textContent = username;
  document.getElementById('mobile-username').textContent = username;

  showPage('home');
  state.sensorTimer = setInterval(pollSensors, 5000);
}

// ── Sensor polling (toàn cục) ──────────────────────────────────────────────
async function pollSensors() {
  try {
    const r = await ApiService.getSensors();
    if (r.status === 401) { doLogout(); return; }
    const d = r.data;
    const temp = parseFloat(d['bbc-temp'] || 0).toFixed(1);
    const humi = parseFloat(d['bbc-humi'] || 0).toFixed(1);
    const led  = (d['bbc-led'] || 'OFF').trim().toUpperCase();

    setText('home-temp', temp);
    setText('home-humi', humi);
    setLedBadge('home-led-badge', 'home-led', led);
    setText('home-last-update', 'Cập nhật lúc ' + new Date().toLocaleTimeString('vi-VN'));

    setText('data-temp', temp);
    setText('data-humi', humi);
    setText('data-light', '--');

    if (state.page === 'devices') {
      const status = led;
      setLedBadge('device-status-badge', 'device-status-text',
        state.device === 'LED1' ? status : null);
    }
  } catch {}
}

// ── Page switching ──────────────────────────────────────────────────────────
function showPage(page) {
  state.page = page;
  document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  document.getElementById('page-' + page).classList.remove('hidden');

  if (page === 'home')          loadHome();
  if (page === 'devices')       loadDevices();
  if (page === 'data')          loadData();
  if (page === 'notifications') loadNotifications();
}

// ── Home ────────────────────────────────────────────────────────────────────
async function loadHome() {
  pollSensors();
  try {
    const r = await ApiService.getNotifications(5);
    if (!r.ok) return;
    renderNotifList('home-notif-list', r.data.data);
  } catch {}
}

// ── Devices ─────────────────────────────────────────────────────────────────
function onDeviceChange() {
  state.device = document.getElementById('device-select').value;
  setText('device-name-display', DEVICE_NAMES[state.device] || state.device);
  loadDevices();
}

async function loadDevices() {
  // Trạng thái hiện tại
  try {
    const r = await ApiService.getDeviceStatus(state.device);
    if (r.ok) {
      const status = (r.data.status || 'OFF').toUpperCase();
      setLedBadge('device-status-badge', 'device-status-text', status);
    }
  } catch {}

  // Lịch sử
  try {
    const r = await ApiService.getDeviceHistory(state.device, 15);
    if (!r.ok) return;
    const rows = r.data.data || [];
    const el = document.getElementById('device-history-list');
    if (!rows.length) { el.innerHTML = '<div class="empty-state">Chưa có lịch sử điều khiển</div>'; return; }
    el.innerHTML = `<table class="history-table">
      <thead><tr><th>Thao tác</th><th>Người dùng</th><th>Thời gian</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td>${r.value}</td>
        <td>${r.controlled_by || r.username || '--'}</td>
        <td>${fmtDate(r.created_at)}</td>
      </tr>`).join('')}</tbody>
    </table>`;
  } catch {}
}

function selectTrigger(btn) {
  document.querySelectorAll('.trigger-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.trigger = btn.dataset.trigger;
  const hint = TRIGGER_HINTS[state.trigger];
  const hintEl = document.getElementById('control-hint');
  if (hint) { hintEl.textContent = hint; hintEl.classList.remove('hidden'); }
  else { hintEl.classList.add('hidden'); }
}

async function controlDevice(value) {
  const fb = document.getElementById('control-feedback');
  fb.textContent = '';
  try {
    const r = await ApiService.sendLed(state.device, value, state.trigger);
    if (r.ok) {
      fb.style.color = '#4ade80';
      fb.textContent = `✓ ${r.data.value}`;
      setTimeout(() => loadDevices(), 600);
    } else {
      fb.style.color = '#f87171';
      fb.textContent = `✗ ${r.data.detail || 'Lỗi điều khiển'}`;
    }
  } catch {
    fb.style.color = '#f87171';
    fb.textContent = '✗ Không kết nối được server';
  }
  setTimeout(() => { fb.textContent = ''; }, 3000);
}

// ── Data ────────────────────────────────────────────────────────────────────
function onDataTypeChange() {
  const type = document.getElementById('data-type-select').value;
  const options = DATA_TYPE_OPTIONS[type] || [];
  const sel = document.getElementById('data-sensor-select');
  sel.innerHTML = options.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
  state.sensor = options[0]?.value || 'TE1';
  refreshDataPage();
}

function onDataSensorChange() {
  state.sensor = document.getElementById('data-sensor-select').value;
  refreshDataPage();
}

function refreshDataPage() {
  updateDataStatCard();
  loadSensorChart();
  loadThreshold();
}

function updateDataStatCard() {
  const meta = SENSOR_META[state.sensor];
  if (!meta) return;
  setText('data-stat-icon', meta.icon);
  setText('data-stat-name', meta.name);
  setText('data-stat-label', meta.label.replace('Lịch sử ', '') + ' — ' + meta.name.split('—')[1].trim());
  setText('data-stat-unit', meta.unit);
  const valEl = document.getElementById('data-stat-value');
  valEl.className = `stat-value ${meta.statClass}`;
}

async function loadData() {
  onDataTypeChange(); // sync selects với state hiện tại
  loadCurrentSensorValue();
}

async function loadCurrentSensorValue() {
  setText('data-stat-value', '--');
  try {
    const r = await ApiService.getSensorHistory(state.sensor, 1);
    if (r.ok && r.data.data?.length) {
      const val = parseFloat(r.data.data[0].value).toFixed(1);
      const unitEl = document.getElementById('data-stat-unit');
      const unit = unitEl ? unitEl.textContent : '';
      document.getElementById('data-stat-value').innerHTML =
        `${val} <span class="stat-unit" id="data-stat-unit">${unit}</span>`;
    }
  } catch {}
}

async function loadThreshold() {
  setText('threshold-sensor-name', SENSOR_META[state.sensor]?.name || state.sensor);
  try {
    const r = await ApiService.getThreshold(state.sensor);
    if (r.ok) {
      document.getElementById('threshold-upper').value = r.data.upper ?? '';
      document.getElementById('threshold-lower').value = r.data.lower ?? '';
    }
  } catch {}
}

async function saveThreshold() {
  const upper = parseFloat(document.getElementById('threshold-upper').value);
  const lower = parseFloat(document.getElementById('threshold-lower').value);
  const fb = document.getElementById('threshold-feedback');
  fb.textContent = '';
  if (isNaN(upper) || isNaN(lower)) {
    fb.style.color = 'var(--red)'; fb.textContent = '✗ Vui lòng nhập đủ 2 ngưỡng'; return;
  }
  try {
    const r = await ApiService.updateThreshold(state.sensor, upper, lower);
    if (r.ok) {
      fb.style.color = 'var(--green)'; fb.textContent = '✓ Đã cập nhật ngưỡng cảnh báo';
    } else {
      fb.style.color = 'var(--red)'; fb.textContent = `✗ ${r.data.detail || 'Lỗi cập nhật'}`;
    }
  } catch {
    fb.style.color = 'var(--red)'; fb.textContent = '✗ Không kết nối được server';
  }
  setTimeout(() => { fb.textContent = ''; }, 3000);
}

async function loadSensorChart() {
  const meta = SENSOR_META[state.sensor];
  setText('chart-label', meta.label);
  document.getElementById('chart-stats').textContent = '';

  try {
    const r = await ApiService.getSensorHistory(state.sensor, 30);
    if (!r.ok || !r.data.data) return;

    const rows = [...r.data.data].reverse();
    const labels = rows.map(d => fmtTime(d.created_at));
    const values = rows.map(d => parseFloat(d.value));

    if (r.data.stats) {
      const s = r.data.stats;
      document.getElementById('chart-stats').innerHTML =
        `Min: ${s.min}${meta.unit} &nbsp;|&nbsp; Max: ${s.max}${meta.unit} &nbsp;|&nbsp; TB: ${s.avg}${meta.unit}`;
    }

    if (!state.chart) initChart(labels, values, meta);
    else updateChart(labels, values, meta);
  } catch {}
}

function initChart(labels, values, meta) {
  const ctx = document.getElementById('sensorChart').getContext('2d');
  state.chart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: meta.label,
        data: values,
        backgroundColor: meta.color + 'b3',
        borderColor: meta.color,
        borderWidth: 1,
        borderRadius: 4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a1d2e', borderColor: '#2d3148', borderWidth: 1,
          titleColor: '#94a3b8', bodyColor: '#e2e8f0',
          callbacks: { label: ctx => `${ctx.parsed.y} ${meta.unit}` }
        }
      },
      scales: {
        x: { ticks: { color: '#475569', font: { size: 10 }, maxTicksLimit: 10 }, grid: { color: '#1e2340' } },
        y: { ticks: { color: meta.color, font: { size: 11 } }, grid: { color: '#1e2340' } }
      }
    }
  });
}

function updateChart(labels, values, meta) {
  state.chart.data.labels = labels;
  state.chart.data.datasets[0].data = values;
  state.chart.data.datasets[0].backgroundColor = meta.color + 'b3';
  state.chart.data.datasets[0].borderColor = meta.color;
  state.chart.data.datasets[0].label = meta.label;
  state.chart.options.scales.y.ticks.color = meta.color;
  state.chart.options.plugins.tooltip.callbacks.label = ctx => `${ctx.parsed.y} ${meta.unit}`;
  state.chart.update();
}

// ── Notifications ────────────────────────────────────────────────────────────
async function loadNotifications() {
  try {
    const r = await ApiService.getNotifications(100);
    if (!r.ok) return;
    state.allNotifications = r.data.data || [];
    applyNotifFilter();
  } catch {}
}

function filterNotifications(btn) {
  document.querySelectorAll('.notif-filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.notifFilter = btn.dataset.type;
  applyNotifFilter();
}

function applyNotifFilter() {
  const filtered = state.notifFilter === 'all'
    ? state.allNotifications
    : state.allNotifications.filter(n => n.type === state.notifFilter);
  renderNotifList('notifications-list', filtered);
}

// ── Render helpers ───────────────────────────────────────────────────────────
function renderNotifList(elId, items) {
  const el = document.getElementById(elId);
  if (!items || !items.length) {
    el.innerHTML = '<div class="empty-state">Không có thông báo nào</div>';
    return;
  }
  el.innerHTML = items.map(n => {
    const isWarn = n.type === 'warning';
    const icon   = isWarn ? '⚠️' : '👤';
    const meta   = isWarn
      ? `${n.label || ''}`
      : `${n.controlled_by || n.username || ''} · ${n.label || ''}`;
    return `<div class="notif-item ${n.type}">
      <div class="notif-icon">${icon}</div>
      <div class="notif-body">
        <div class="notif-content">${n.content}</div>
        <div class="notif-meta">${meta} · ${fmtDate(n.created_at)}</div>
      </div>
    </div>`;
  }).join('');
}

function setLedBadge(badgeId, textId, status) {
  if (status === null) return;
  const on = status === 'ON';
  const badge = document.getElementById(badgeId);
  badge.className = 'badge ' + (on ? 'on' : 'off');
  setText(textId, on ? 'Đang bật' : 'Đang tắt');
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function fmtDate(dt) {
  if (!dt) return '--';
  return new Date(dt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

function fmtTime(dt) {
  if (!dt) return '--';
  return new Date(dt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}
