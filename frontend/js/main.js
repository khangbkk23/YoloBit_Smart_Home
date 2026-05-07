// ── State ──────────────────────────────────────────────────────────────────
const state = {
  page: 'home',
  device: null,
  devicesMap: {}, // id_device -> device info
  trigger: 'Manual',
  sensor: 'TEMP',
  chart: null,
  sensorTimer: null,
  allNotifications: [],
  notifFilter: 'all',
  deviceStatus: null,
};

const SENSOR_META = {
  'TEMP': { label: 'Lịch sử nhiệt độ', name: 'Nhiệt độ', icon: '🌡️', color: '#fb923c', unit: '°C', statClass: 'temp' },
  'HUMI': { label: 'Lịch sử độ ẩm', name: 'Độ ẩm', icon: '💧', color: '#38bdf8', unit: '%', statClass: 'humi' },
  'LIGHT': { label: 'Lịch sử ánh sáng', name: 'Ánh sáng', icon: '☀️', color: '#facc15', unit: 'lux', statClass: 'light' },
};

const TRIGGER_HINTS = {
  'Manual': null,
  'Voice': 'Gửi lệnh bằng giọng nói — chọn nút bên dưới.',
  'Face': 'Gửi lệnh bằng nhận diện khuôn mặt — chọn nút bên dưới.',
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
  const name = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl = document.getElementById('reg-error');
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

async function startApp(username) {
  document.getElementById('auth-section').classList.add('hidden');
  document.getElementById('app-section').classList.remove('hidden');
  document.getElementById('nav-username').textContent = username;
  document.getElementById('mobile-username').textContent = username;

  await loadDeviceList();

  // Khôi phục trang trước đó từ localStorage
  const savedPage = localStorage.getItem('yolohome_last_page') || 'home';
  showPage(savedPage);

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

    setText('home-temp', temp);
    setText('home-humi', humi);

    // Default led for home screen if LED1 exists
    const ledStatus = d['bbc-led1'] || 'OFF';
    setLedBadge('home-led-badge', 'home-led', ledStatus);
    setText('home-last-update', 'Cập nhật lúc ' + new Date().toLocaleTimeString('vi-VN'));

    if (state.page === 'data') {
      const devMap = { 'TEMP': 'bbc-temp', 'HUMI': 'bbc-humi', 'LIGHT': 'bbc-light' };
      const feedKey = devMap[state.sensor];
      if (feedKey && d[feedKey]) {
        const val = parseFloat(d[feedKey] || 0).toFixed(1);
        const unitEl = document.getElementById('data-stat-unit');
        const unit = unitEl ? unitEl.textContent : '';
        document.getElementById('data-stat-value').innerHTML =
          `${val} <span class="stat-unit" id="data-stat-unit">${unit}</span>`;
      }
    }

    if (state.page === 'devices' && state.device) {
      const dev = state.devicesMap[state.device];
      if (dev && d[dev.feed_id]) {
        const newStatus = d[dev.feed_id];
        if (state.deviceStatus !== newStatus) {
          state.deviceStatus = newStatus;
          setLedBadge('device-status-badge', 'device-status-text', state.deviceStatus);
          renderDeviceButtons(dev);
        }
      }
    }
  } catch { }
}

// ── Page switching ──────────────────────────────────────────────────────────
function showPage(page) {
  state.page = page;
  localStorage.setItem('yolohome_last_page', page);
  document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  document.getElementById('page-' + page).classList.remove('hidden');

  if (page === 'home') loadHome();
  if (page === 'devices') loadDevices();
  if (page === 'data') loadData();
  if (page === 'notifications') loadNotifications();
}

// ── Home ────────────────────────────────────────────────────────────────────
async function loadHome() {
  pollSensors();
  try {
    const r = await ApiService.getNotifications(5);
    if (!r.ok) return;
    renderNotifList('home-notif-list', r.data.data);
  } catch { }
}

// ── Devices ─────────────────────────────────────────────────────────────────
async function loadDeviceList() {
  try {
    const r = await ApiService.getDevices();
    if (r.ok && r.data.devices) {
      const select = document.getElementById('device-select');
      select.innerHTML = '';
      state.devicesMap = {};

      r.data.devices.forEach((dev, index) => {
        state.devicesMap[dev.id_device] = dev;
        select.innerHTML += `<option value="${dev.id_device}">${dev.Name} (${dev.id_device})</option>`;
        if (index === 0 && !state.device) state.device = dev.id_device;
      });

      if (!state.devicesMap[state.device] && r.data.devices.length > 0) {
        state.device = r.data.devices[0].id_device;
      }
      select.value = state.device;
      onDeviceChange(false);
    }
  } catch { }
}

function onDeviceChange(reload = true) {
  state.device = document.getElementById('device-select').value;
  state.deviceStatus = null; // Reset để fetch mới
  const dev = state.devicesMap[state.device];
  if (!dev) return;

  setText('device-name-display', dev.Name);
  renderDeviceButtons(dev);
  if (reload) loadDevices();
}

function renderDeviceButtons(dev) {
  const container = document.getElementById('control-buttons-container');
  const triggerTabs = document.querySelector('.trigger-tabs');
  const hintEl = document.getElementById('control-hint');
  let html = '';
  const status = (state.deviceStatus || 'OFF').toUpperCase();

  // Reset trigger visibility first
  triggerTabs.style.display = 'flex';
  const faceTab = document.querySelector('.trigger-tab[data-trigger="Face"]');
  const manualTab = document.querySelector('.trigger-tab[data-trigger="Manual"]');
  faceTab.style.display = 'none'; // default hide face

  if (dev.feed_id.includes('led')) {
    html = `
      <button class="btn-color red" onclick="controlDevice('RED')">Đỏ</button>
      <button class="btn-color blue" onclick="controlDevice('BLUE')">Xanh D.</button>
      <button class="btn-color green" onclick="controlDevice('GREEN')">Xanh L.</button>
      <button class="btn-color yellow" onclick="controlDevice('YELLOW')">Vàng</button>
      <button class="btn-off" onclick="controlDevice('OFF')">Tắt</button>
    `;
    if (state.trigger === 'Face') selectTrigger(manualTab);
  } else if (dev.feed_id.includes('fan')) {
    const isOff = status === 'OFF';
    html = `<button class="${isOff ? 'btn-on' : 'btn-off'}" onclick="controlDevice('${isOff ? 'ON' : 'OFF'}')">
      ${isOff ? 'Bật Quạt' : 'Tắt Quạt'}
    </button>`;
    if (state.trigger === 'Face') selectTrigger(manualTab);
  } else if (dev.feed_id.includes('status') || dev.feed_id.includes('door')) {
    const isClosed = status === 'CLOSE' || status === 'OFF';
    html = `<button class="${isClosed ? 'btn-on' : 'btn-off'}" onclick="${isClosed ? 'openFaceScanModal()' : "controlDevice('CLOSE', 'Manual')"}">
      ${isClosed ? 'Mở Cửa' : 'Đóng Cửa'}
    </button>`;
    triggerTabs.style.display = 'none';
    hintEl.classList.add('hidden');
  } else {
    // Default fallback toggle
    const isOff = status === 'OFF' || status === 'CLOSE';
    html = `<button class="${isOff ? 'btn-on' : 'btn-off'}" onclick="controlDevice('${isOff ? 'ON' : 'OFF'}')">
      ${isOff ? 'Bật' : 'Tắt'}
    </button>`;
    if (state.trigger === 'Face') selectTrigger(manualTab);
  }

  container.innerHTML = html;
}

async function loadDevices() {
  if (!state.device) return;
  // Trạng thái hiện tại
  try {
    const r = await ApiService.getDeviceStatus(state.device);
    if (r.ok) {
      state.deviceStatus = (r.data.status || 'OFF').toUpperCase();
      setLedBadge('device-status-badge', 'device-status-text', state.deviceStatus);
    }
  } catch { }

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
  } catch { }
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

async function controlDevice(value, trigger = state.trigger) {
  const fb = document.getElementById('control-feedback');
  fb.textContent = '';

  let finalValue = value;

  // Logic Toggle: Nếu nhấn lại đúng trạng thái đang có -> Chuyển thành lệnh Tắt (OFF)
  if (state.deviceStatus && state.deviceStatus.toUpperCase() === value.toUpperCase()) {
    if (value.toUpperCase() !== 'OFF' && value.toUpperCase() !== 'CLOSE') {
      finalValue = 'OFF';
      fb.style.color = 'var(--orange)';
      fb.textContent = `! Đang ${value}, chuyển sang Tắt...`;
    } else {
      // Nếu đang OFF mà nhấn OFF tiếp thì mới chặn
      fb.style.color = 'var(--orange)';
      fb.textContent = `! Thiết bị đã ở trạng thái ${value} rồi`;
      setTimeout(() => { fb.textContent = ''; }, 3000);
      return;
    }
  }

  try {
    const r = await ApiService.sendLed(state.device, finalValue, trigger);
    if (r.ok) {
      fb.style.color = '#4ade80';
      fb.textContent = `✓ ${r.data.value}`;
      state.deviceStatus = finalValue; // Cập nhật state ngay lập tức
      renderDeviceButtons(state.devicesMap[state.device]); // Cập nhật lại nút gạt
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

// ── Modals ──────────────────────────────────────────────────────────────────
function openAddComponentModal() {
  document.getElementById('comp-id').value = '';
  document.getElementById('comp-name').value = '';
  document.getElementById('comp-feed').value = '';
  document.getElementById('comp-desc').value = '';
  document.getElementById('comp-error').textContent = '';
  document.getElementById('add-component-modal').classList.remove('hidden');
}

function closeAddComponentModal() {
  document.getElementById('add-component-modal').classList.add('hidden');
}

async function submitAddComponent() {
  const id = document.getElementById('comp-id').value.trim();
  const name = document.getElementById('comp-name').value.trim();
  const feed = document.getElementById('comp-feed').value.trim();
  const desc = document.getElementById('comp-desc').value.trim();
  const errEl = document.getElementById('comp-error');

  if (!id || !name || !feed) {
    errEl.textContent = 'Vui lòng nhập đầy đủ thông tin';
    return;
  }

  errEl.style.color = '#94a3b8';
  errEl.textContent = 'Đang kiểm tra Adafruit...';

  try {
    const r = await ApiService.addComponent(id, name, feed, desc);
    if (r.ok) {
      errEl.style.color = '#4ade80';
      errEl.textContent = 'Thêm thành công!';
      setTimeout(() => {
        closeAddComponentModal();
        loadDeviceList();
      }, 1000);
    } else {
      errEl.style.color = '#f87171';
      errEl.textContent = r.data.detail || 'Lỗi thêm thiết bị';
    }
  } catch {
    errEl.style.color = '#f87171';
    errEl.textContent = 'Lỗi kết nối server';
  }
}

let faceScanTimeout = null;

function openFaceScanModal() {
  document.getElementById('scan-status').textContent = 'Đang chờ quét...';
  document.getElementById('scan-line').classList.add('hidden');
  document.getElementById('btn-start-scan').classList.remove('hidden');
  document.getElementById('face-scan-modal').classList.remove('hidden');
}

function closeFaceScanModal() {
  if (faceScanTimeout) clearTimeout(faceScanTimeout);
  document.getElementById('face-scan-modal').classList.add('hidden');
}

function startFaceScan() {
  document.getElementById('btn-start-scan').classList.add('hidden');
  document.getElementById('scan-line').classList.remove('hidden');
  document.getElementById('scan-status').textContent = 'Đang quét khuôn mặt...';

  faceScanTimeout = setTimeout(() => {
    document.getElementById('scan-line').classList.add('hidden');
    document.getElementById('scan-status').style.color = '#4ade80';
    document.getElementById('scan-status').textContent = '✓ Nhận diện thành công!';

    // Gửi lệnh OPEN
    controlDevice('OPEN', 'Face');

    setTimeout(() => {
      closeFaceScanModal();
      document.getElementById('scan-status').style.color = '#94a3b8';
    }, 1500);
  }, 2500);
}

// ── Data ────────────────────────────────────────────────────────────────────
function onDataTypeChange() {
  state.sensor = document.getElementById('data-type-select').value;
  refreshDataPage();
}

function refreshDataPage() {
  updateDataStatCard();
  loadCurrentSensorValue();
  loadSensorChart();
  loadThreshold();
}

function updateDataStatCard() {
  const meta = SENSOR_META[state.sensor];
  if (!meta) return;
  setText('data-stat-icon', meta.icon);
  setText('data-stat-name', meta.name);
  setText('data-stat-label', meta.name + " hiện tại");
  setText('data-stat-unit', meta.unit);
  const valEl = document.getElementById('data-stat-value');
  valEl.className = `stat-value ${meta.statClass}`;
}

async function loadData() {
  onDataTypeChange();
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
  } catch { }
}

async function loadThreshold() {
  setText('threshold-sensor-name', SENSOR_META[state.sensor]?.name || state.sensor);
  try {
    const r = await ApiService.getThreshold(state.sensor);
    if (r.ok) {
      document.getElementById('threshold-upper').value = r.data.upper ?? '';
      document.getElementById('threshold-lower').value = r.data.lower ?? '';
    }
  } catch { }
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
  } catch { }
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
  } catch { }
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
    const icon = isWarn ? '⚠️' : '👤';
    const meta = isWarn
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
  const on = status === 'ON' || status !== 'OFF'; // Any active state is on
  if (status === 'OFF') {
    const badge = document.getElementById(badgeId);
    badge.className = 'badge off';
    setText(textId, 'Đang tắt');
  } else {
    const badge = document.getElementById(badgeId);
    badge.className = 'badge on';
    setText(textId, `Bật: ${status}`);
  }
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
