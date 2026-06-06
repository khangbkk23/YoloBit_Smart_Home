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
  'LUX': { label: 'Lịch sử ánh sáng', name: 'Ánh sáng', icon: '☀️', color: '#facc15', unit: 'lux', statClass: 'light' },
};

const TRIGGER_HINTS = {
  'Manual': null,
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

  // Luôn hiển thị trang chủ khi mở lại
  showPage('home');

  state.sensorTimer = setInterval(pollSensors, 5000);
}

// ── Sensor polling (toàn cục) ──────────────────────────────────────────────
async function pollSensors() {
  try {
    const r = await ApiService.getSensors();
    if (r.status === 401) { doLogout(); return; }
    const d = r.data;
    const tempVal = d['bbc-temp'];
    const humiVal = d['bbc-humi'];
    const temp = (tempVal !== undefined && tempVal !== null) ? parseFloat(tempVal).toFixed(1) : '--';
    const humi = (humiVal !== undefined && humiVal !== null) ? parseFloat(humiVal).toFixed(1) : '--';

    setText('home-temp', temp);
    setText('home-humi', humi);

    // Default led for home screen if LED1 exists
    const ledStatus = d['bbc-neo'] || d['bbc-led1'] || 'OFF';
    setLedBadge('home-led-badge', 'home-led', ledStatus);
    setText('home-last-update', 'Cập nhật lúc ' + new Date().toLocaleTimeString('vi-VN'));

    if (state.page === 'data') {
      const devMap = { 'TEMP': 'bbc-temp', 'HUMI': 'bbc-humi', 'LUX': 'bbc-lux' };
      const feedKey = devMap[state.sensor];
      if (feedKey && d[feedKey] !== undefined && d[feedKey] !== null) {
        const val = parseFloat(d[feedKey]).toFixed(1);
        const unitEl = document.getElementById('data-stat-unit');
        const unit = unitEl ? unitEl.textContent : '';
        const valEl = document.getElementById('data-stat-value');
        if (valEl) {
          valEl.innerHTML = `${val} <span class="stat-unit" id="data-stat-unit">${unit}</span>`;
        }
      }
    }

    if (state.page === 'devices' && state.device) {
      const dev = state.devicesMap[state.device];
      if (dev && d[dev.feed_id]) {
        const newStatus = d[dev.feed_id];
        if (state.deviceStatus !== newStatus.toUpperCase()) {
          state.deviceStatus = newStatus.toUpperCase();
          const label = getDeviceStatusLabel(dev, state.deviceStatus);
          setLedBadge('device-status-badge', 'device-status-text', state.deviceStatus, label);
          renderDeviceButtons(dev);
        }
      }
    }
  } catch { }
}

// ── Page switching ──────────────────────────────────────────────────────────
function showPage(page) {
  state.page = page;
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
        select.innerHTML += `<option value="${dev.id_device}">${dev.name} (${dev.id_device})</option>`;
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

  setText('device-name-display', dev.name);
  renderDeviceButtons(dev);
  if (reload) loadDevices();
}

function getDeviceStatusLabel(dev, statusValue) {
  if (!dev || !dev.statuses) return statusValue;
  const s = dev.statuses.find(x => x.value.toUpperCase() === statusValue.toUpperCase());
  return s ? s.label : statusValue;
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

  if (dev.statuses && dev.statuses.length > 0) {
    const isDoor = dev.statuses.some(s => s.value === 'A' || s.value === 'C' || s.value === 'OPEN' || s.value === 'CLOSE');
    const isFan = dev.statuses.some(s => s.value === '30' || s.value === '60');
    const isNeo = dev.statuses.some(s => s.value.startsWith('#') || s.value === 'RED' || s.value === 'GREEN');

    if (isDoor) {
      const isClosed = status === 'C' || status === 'CLOSE' || status === 'OFF';
      const openVal = dev.statuses.some(s => s.value === 'A') ? 'A' : 'OPEN';
      const closeVal = dev.statuses.some(s => s.value === 'C') ? 'C' : 'CLOSE';

      html = `<button class="${isClosed ? 'btn-on' : 'btn-off'}" onclick="${isClosed ? 'openFaceScanModal()' : `controlDevice('${closeVal}', 'Manual')`}">
        ${isClosed ? 'Mở cửa' : 'Đóng cửa'}
      </button>`;
      triggerTabs.style.display = 'none';
      hintEl.classList.add('hidden');
    } else {
      // Logic Toggle + Filter chung cho tất cả thiết bị không phải Cửa
      const offStatus = dev.statuses.find(s => ['OFF', '0', '#000000', 'BLACK'].includes(s.value.toUpperCase()));
      const offVal = offStatus ? offStatus.value : 'OFF';
      const isOff = status === offVal.toUpperCase() || status === 'OFF' || status === '0' || status === '#000000' || status === 'BLACK';

      // Tìm giá trị Bật mặc định (ưu tiên status_default từ database/config, sau đó là Normal cho quạt, Red cho đèn, hoặc giá trị đầu tiên không phải OFF)
      let onVal = 'ON';
      const currentDefault = (dev.config && dev.config.status_default) || dev.status_default;
      if (currentDefault && currentDefault !== offVal && !['OFF', 'CLOSE', '0', '#000000', 'BLACK'].includes(currentDefault.toUpperCase())) {
        onVal = currentDefault;
      } else if (isFan) {
        onVal = '60';
      } else if (isNeo) {
        onVal = dev.statuses.some(s => s.value === '#FF0000') ? '#FF0000' : 'RED';
      } else {
        const firstOn = dev.statuses.find(s => s.value !== offVal);
        if (firstOn) onVal = firstOn.value;
      }

      // html = `<div style="display: flex; flex-direction: column; align-items: center; gap: 1rem; width: 100%;">`;
      html += `<button class="${isOff ? 'btn-on' : 'btn-off'}" onclick="controlDevice('${isOff ? onVal : offVal}')">
        ${isOff ? 'Bật thiết bị' : 'Tắt thiết bị'}
      </button>`;

      // Chỉ hiện Filter nếu đang Bật và có nhiều hơn 1 trạng thái Bật
      const onStatuses = dev.statuses.filter(s => s.value !== offVal);
      if (!isOff && onStatuses.length > 1) {
        html += `<div style="display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; background: #1e293b; padding: 0.5rem; border-radius: 8px; width: 100%;">`;
        onStatuses.forEach(s => {
          let activeStyle = '';
          if (status === s.value.toUpperCase()) {
            activeStyle = 'background: var(--blue); color: #fff; box-shadow: 0 0 10px rgba(56, 189, 248, 0.5);';
          } else {
            activeStyle = 'background: #334155; color: #cbd5e1;';
          }
          html += `<button style="padding: 0.5rem 1rem; border: none; border-radius: 4px; cursor: pointer; font-weight: 500; transition: all 0.2s; ${activeStyle}" onclick="controlDevice('${s.value}')">${s.label}</button>`;
        });
        html += `</div>`;
      }
      html += `</div>`;
      // Ẩn trigger tabs cho tất cả — đồng bộ với cửa
      triggerTabs.style.display = 'none';
      hintEl.classList.add('hidden');
    }
  } else {
    if (dev.feed_id.includes('led')) {
      html = `
        <button class="btn-color red" onclick="controlDevice('RED')">Đỏ</button>
        <button class="btn-color blue" onclick="controlDevice('BLUE')">Xanh D.</button>
        <button class="btn-color green" onclick="controlDevice('GREEN')">Xanh L.</button>
        <button class="btn-color yellow" onclick="controlDevice('YELLOW')">Vàng</button>
        <button class="btn-off" onclick="controlDevice('OFF')">Tắt</button>
      `;
    } else if (dev.feed_id.includes('fan')) {
      const isOff = status === 'OFF';
      html = `<button class="${isOff ? 'btn-on' : 'btn-off'}" onclick="controlDevice('${isOff ? 'ON' : 'OFF'}')">
        ${isOff ? 'Bật Quạt' : 'Tắt Quạt'}
      </button>`;
    } else if (dev.feed_id.includes('status') || dev.feed_id.includes('door')) {
      const isClosed = status === 'CLOSE' || status === 'OFF';
      html = `<button class="${isClosed ? 'btn-on' : 'btn-off'}" onclick="${isClosed ? 'openFaceScanModal()' : "controlDevice('CLOSE', 'Manual')"}">
        ${isClosed ? 'Mở Cửa' : 'Đóng Cửa'}
      </button>`;
    } else {
      // Default fallback toggle
      const isOff = status === 'OFF' || status === 'CLOSE';
      html = `<button class="${isOff ? 'btn-on' : 'btn-off'}" onclick="controlDevice('${isOff ? 'ON' : 'OFF'}')">
        ${isOff ? 'Bật' : 'Tắt'}
      </button>`;
    }
    // Ẩn trigger tabs cho tất cả fallback — đồng bộ với cửa
    triggerTabs.style.display = 'none';
    hintEl.classList.add('hidden');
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
      const dev = state.devicesMap[state.device];
      const label = getDeviceStatusLabel(dev, state.deviceStatus);
      setLedBadge('device-status-badge', 'device-status-text', state.deviceStatus, label);
      if (dev) renderDeviceButtons(dev);
    }
  } catch { }

  // Load config
  await loadDeviceConfig();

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

function toggleAutoModeOptions() {
  const mode = document.getElementById('config-mode').value;
  const timeoutInput = document.getElementById('config-auto-timeout');
  const statusSelect = document.getElementById('config-default-status');

  if (mode === 'none') {
    timeoutInput.value = 0;
    timeoutInput.disabled = true;
    timeoutInput.style.opacity = '0.5';
  } else {
    timeoutInput.disabled = false;
    timeoutInput.style.opacity = '1';
  }

  const labelEl = document.getElementById('config-status-label');
  if (mode === 'timer') {
    labelEl.textContent = 'Trạng thái trở về (khi hết hẹn giờ)';
  } else {
    labelEl.textContent = 'Trạng thái mặc định khi bật';
  }

  // Lọc danh sách trạng thái
  if (!state.device) return;
  const dev = state.devicesMap[state.device];
  if (!dev) return;

  const currentVal = statusSelect.value;
  statusSelect.innerHTML = '';

  let statusesToShow = [];
  if (dev.statuses && dev.statuses.length > 0) {
    if (mode === 'none' || mode === 'auto') {
      // Chỉ hiển thị trạng thái "BẬT" (không phải OFF/CLOSE)
      statusesToShow = dev.statuses.filter(s => !['OFF', '0', 'CLOSE', 'C', '#000000', 'BLACK'].includes(s.value.toUpperCase()));
    } else if (mode === 'timer') {
      // Chế độ hẹn giờ (timer): Chỉ cho phép trạng thái "TẮT" (OFF/CLOSE) theo yêu cầu cuối cùng
      statusesToShow = dev.statuses.filter(s => ['OFF', '0', 'CLOSE', 'C', '#000000', 'BLACK'].includes(s.value.toUpperCase()));
    } else {
      statusesToShow = dev.statuses;
    }
  }

  if (statusesToShow.length === 0) {
    if (mode === 'none' || mode === 'auto') {
      statusesToShow = [{ value: 'ON', label: 'ON' }];
    } else if (mode === 'timer') {
      statusesToShow = [{ value: 'OFF', label: 'OFF' }];
    } else {
      statusesToShow = [{ value: 'ON', label: 'ON' }, { value: 'OFF', label: 'OFF' }];
    }
  }

  statusesToShow.forEach(s => {
    statusSelect.innerHTML += `<option value="${s.value}">${s.label}</option>`;
  });

  // Giữ lại giá trị đang chọn nếu nó vẫn tồn tại trong danh sách mới
  const activeValue = (dev.config && mode === 'timer') ? dev.config.default_status :
    (dev.config ? dev.config.status_default : currentVal);

  if (statusesToShow.some(s => s.value === activeValue)) {
    statusSelect.value = activeValue;
  } else if (statusesToShow.length > 0) {
    statusSelect.value = statusesToShow[0].value;
  }
}

async function loadDeviceConfig() {
  if (!state.device) return;
  const dev = state.devicesMap[state.device];
  if (!dev) return;

  try {
    const r = await ApiService.getDeviceConfig(state.device);
    if (r.ok && r.data) {
      dev.config = r.data; // Lưu config vào state
      document.getElementById('config-mode').value = r.data.mode || 'none';
      document.getElementById('config-auto-timeout').value = r.data.auto_timeout;

      toggleAutoModeOptions(); // Gọi hàm này để render lại danh sách trạng thái phù hợp với mode và chọn value đúng

      // Render lại button với config mới nhất để nút "Bật" ưu tiên status_default
      renderDeviceButtons(dev);
    }
  } catch (e) {
    console.error("Lỗi khi load cấu hình thiết bị", e);
  }
}

async function saveDeviceConfig() {
  const mode = document.getElementById('config-mode').value;
  let timeoutVal = parseInt(document.getElementById('config-auto-timeout').value) || 0;
  const selectedVal = document.getElementById('config-default-status').value;
  const fb = document.getElementById('config-feedback');
  fb.textContent = '';

  if ((mode === 'timer' || mode === 'auto') && timeoutVal <= 0) {
    fb.style.color = 'var(--red)';
    fb.textContent = '✗ Thời gian chờ phải lớn hơn 0';
    return;
  }
  if (mode === 'none') {
    timeoutVal = 0;
  }

  const dev = state.devicesMap[state.device];
  let default_status = dev && dev.config ? dev.config.default_status : 'OFF';
  let status_default = dev && dev.config ? dev.config.status_default : 'ON';

  if (mode === 'timer') {
    default_status = selectedVal;
  } else {
    status_default = selectedVal;
    default_status = selectedVal; // Sync cả 2 cho None/Auto
  }

  try {
    const r = await ApiService.updateDeviceConfig(state.device, default_status, status_default, mode, timeoutVal);
    if (r.ok) {
      fb.style.color = 'var(--green)';
      fb.textContent = '✓ Lưu cấu hình thành công';
      if (dev && dev.config) {
        dev.config.default_status = default_status;
        dev.config.status_default = status_default;
        dev.config.mode = mode;
        dev.config.auto_timeout = timeoutVal;
        renderDeviceButtons(dev); // Render lại để nút "Bật" nhận status_default mới
      }
    } else {
      fb.style.color = 'var(--red)';
      fb.textContent = `✗ ${r.data.detail || 'Lỗi lưu cấu hình'}`;
    }
  } catch {
    fb.style.color = 'var(--red)';
    fb.textContent = '✗ Lỗi kết nối';
  }
  setTimeout(() => fb.textContent = '', 3000);
}

function selectTrigger(btn) {
  document.querySelectorAll('.trigger-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.trigger = btn.dataset.trigger;
  const hint = TRIGGER_HINTS[state.trigger];
  const hintEl = document.getElementById('control-hint');
  if (hint) { hintEl.textContent = hint; hintEl.classList.remove('hidden'); }
  else { hintEl.classList.add('hidden'); }
  // Re-render nút thiết bị để phản ánh trigger mới
  const dev = state.devicesMap[state.device];
  if (dev) renderDeviceButtons(dev);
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
    const username = ApiService.getUser();
    const r = await ApiService.sendLed(state.device, finalValue, trigger, username);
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

  const type = document.getElementById('comp-type') ? document.getElementById('comp-type').value : 'DEFAULT';
  let statuses = [];
  if (type === 'LED_NEO') {
    statuses = [
      { value: '#FF0000', label: 'Đỏ' },
      { value: '#0000FF', label: 'Xanh dương' },
      { value: '#00FF00', label: 'Xanh lá' },
      { value: '#FFFF00', label: 'Vàng' },
      { value: '#000000', label: 'Đen (Tắt)' }
    ];
  } else if (type === 'FAN_MULTI') {
    statuses = [
      { value: '0', label: 'Tắt' },
      { value: '30', label: 'Low' },
      { value: '60', label: 'Normal' },
      { value: '100', label: 'High' }
    ];
  } else if (type === 'DOOR') {
    statuses = [
      { value: 'A', label: 'Mở cửa' },
      { value: 'C', label: 'Đóng cửa' }
    ];
  } else {
    statuses = [
      { value: 'ON', label: 'Bật' },
      { value: 'OFF', label: 'Tắt' }
    ];
  }

  errEl.style.color = '#94a3b8';
  errEl.textContent = 'Đang kiểm tra Adafruit...';

  try {
    const r = await ApiService.addComponent(id, name, feed, desc, statuses);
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
let webcamStream = null;
let isFaceLoginMode = false;

async function openFaceScanModal() {
  if (!isFaceLoginMode) {
    document.getElementById('face-scan-title').textContent = 'Xác thực khuôn mặt';
  }
  document.getElementById('scan-status').textContent = 'Đang khởi động Camera...';
  document.getElementById('scan-line').classList.add('hidden');
  document.getElementById('btn-start-scan').classList.remove('hidden');
  document.getElementById('face-scan-modal').classList.remove('hidden');

  try {
    webcamStream = await navigator.mediaDevices.getUserMedia({ video: true });
    const video = document.getElementById('webcam-video');
    video.srcObject = webcamStream;
    document.getElementById('scan-status').textContent = 'Sẵn sàng quét khuôn mặt';
  } catch (err) {
    document.getElementById('scan-status').textContent = 'Không thể truy cập camera';
    document.getElementById('btn-start-scan').classList.add('hidden');
  }
}

function closeFaceScanModal() {
  if (faceScanTimeout) clearTimeout(faceScanTimeout);
  if (webcamStream) {
    webcamStream.getTracks().forEach(track => track.stop());
    webcamStream = null;
  }
  isFaceLoginMode = false;
  document.getElementById('face-scan-modal').classList.add('hidden');
}

function toggleMirror(videoId) {
  const video = document.getElementById(videoId);
  if (video) video.classList.toggle('mirror');
}

function openFaceLoginModal() {
  isFaceLoginMode = true;
  document.getElementById('face-scan-title').textContent = 'Đăng nhập bằng khuôn mặt';
  openFaceScanModal();
}

// ── Face Registration ──
let registerStream = null;
let registerBlobs = [];
const REG_MAX_FRAMES = 5;

async function openFaceRegisterModal() {
  document.getElementById('reg-status').textContent = 'Đang khởi động Camera...';
  document.getElementById('reg-status').style.color = '#94a3b8';
  document.getElementById('reg-count').textContent = `0/${REG_MAX_FRAMES}`;
  updateRegProgressBar(0);
  document.getElementById('btn-start-register').classList.remove('hidden');
  document.getElementById('face-register-modal').classList.remove('hidden');

  try {
    registerStream = await navigator.mediaDevices.getUserMedia({ video: true });
    const video = document.getElementById('register-video');
    video.srcObject = registerStream;
    document.getElementById('reg-status').textContent = 'Sẵn sàng đăng ký khuôn mặt';
  } catch (err) {
    document.getElementById('reg-status').textContent = 'Không thể truy cập camera';
    document.getElementById('btn-start-register').classList.add('hidden');
  }
}

function closeFaceRegisterModal() {
  if (registerStream) {
    registerStream.getTracks().forEach(track => track.stop());
    registerStream = null;
  }
  document.getElementById('face-register-modal').classList.add('hidden');
}

function updateRegProgressBar(percent) {
  const circle = document.getElementById('reg-progress-bar');
  if (!circle) return;
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;
  circle.style.strokeDashoffset = offset;
}

async function startFaceRegister() {
  const btn = document.getElementById('btn-start-register');
  const statusEl = document.getElementById('reg-status');
  btn.classList.add('hidden');
  statusEl.textContent = 'Đang lấy mẫu khuôn mặt...';
  statusEl.style.color = '#94a3b8';
  registerBlobs = [];

  const video = document.getElementById('register-video');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;

  try {
    for (let i = 1; i <= REG_MAX_FRAMES; i++) {
      document.getElementById('reg-count').textContent = `${i}/${REG_MAX_FRAMES}`;
      updateRegProgressBar((i / REG_MAX_FRAMES) * 100);

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      registerBlobs.push(blob);

      await new Promise(resolve => setTimeout(resolve, 600));
    }

    statusEl.textContent = 'Đang xử lý dữ liệu...';
    statusEl.style.color = '#3b82f6';

    const formData = new FormData();
    const username = ApiService.getUser();
    if (!username) throw new Error("Chưa đăng nhập");

    formData.append('full_name', username);
    registerBlobs.forEach((blob, idx) => {
      formData.append('files', blob, `face_${idx}.jpg`);
    });

    const r = await ApiService.registerFace(formData);
    if (r.ok && r.data.status === 'success') {
      statusEl.style.color = '#4ade80';
      statusEl.textContent = '✓ Đăng ký thành công!';
      setTimeout(() => {
        closeFaceRegisterModal();
      }, 2000);
    } else {
      statusEl.style.color = '#f87171';
      statusEl.textContent = `✗ ${r.data.message || 'Lỗi đăng ký'}`;
      btn.classList.remove('hidden');
    }
  } catch (err) {
    statusEl.style.color = '#f87171';
    statusEl.textContent = `✗ ${err.message || 'Lỗi kết nối server'}`;
    btn.classList.remove('hidden');
  }
}

let faceScanInterval = null;
let scanAttempts = 0;
const MAX_ATTEMPTS = 5;

function startFaceScan() {
  document.getElementById('btn-start-scan').classList.add('hidden');
  document.getElementById('scan-line').classList.remove('hidden');
  document.getElementById('scan-status').textContent = 'Đang nhận diện... (0/5)';
  document.getElementById('scan-status').style.color = '#94a3b8';
  scanAttempts = 0;

  const video = document.getElementById('webcam-video');
  const canvas = document.getElementById('webcam-canvas');
  const ctx = canvas.getContext('2d');

  if (faceScanInterval) clearInterval(faceScanInterval);

  faceScanInterval = setInterval(() => {
    if (scanAttempts >= MAX_ATTEMPTS) {
      clearInterval(faceScanInterval);
      document.getElementById('scan-status').style.color = '#f87171';
      document.getElementById('scan-status').textContent = `✗ Không tìm thấy khuôn mặt sau ${MAX_ATTEMPTS} lần thử`;
      document.getElementById('btn-start-scan').classList.remove('hidden');
      document.getElementById('scan-line').classList.add('hidden');
      return;
    }

    scanAttempts++;
    document.getElementById('scan-status').textContent = `Đang nhận diện... (${scanAttempts}/${MAX_ATTEMPTS})`;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(async (blob) => {
      try {
        let r;
        if (isFaceLoginMode) {
          r = await ApiService.faceLogin(blob);
          if (r.ok && r.data.status === "success") {
            clearInterval(faceScanInterval);
            document.getElementById('scan-status').style.color = '#4ade80';
            document.getElementById('scan-status').textContent = `✓ Chào mừng trở lại, ${r.data.fullname}!`;

            ApiService.setAuth(r.data.token, r.data.username);
            setTimeout(() => {
              closeFaceScanModal();
              startApp(r.data.username); // Chuyển vào dashboard
            }, 1500);
            return;
          }
        } else {
          const username = ApiService.getUser();
          r = await ApiService.recognizeFace(blob, username);
          // Backend mới trả về { status: "success", user: {...}, ai_data: {...} }
          if (r.ok && r.data.status === "success") {
            const user = r.data.user;
            const ai = r.data.ai_data;

            clearInterval(faceScanInterval); // Dừng quét khi thành công
            document.getElementById('scan-status').style.color = '#4ade80';
            document.getElementById('scan-status').textContent = `✓ Xác thực thành công: ${user.fullname} (${(ai.score * 100).toFixed(1)}%)`;

            // Gửi lệnh Mở (A hoặc OPEN)
            setTimeout(() => {
              const dev = state.devicesMap[state.device];
              const openVal = (dev && dev.statuses && dev.statuses.some(s => s.value === 'A')) ? 'A' : 'OPEN';
              controlDevice(openVal, 'Face');
              closeFaceScanModal();
              document.getElementById('scan-status').style.color = '#94a3b8';
            }, 1500);
            return;
          }
        }

        // Nếu không thành công (fail), lấy dữ liệu AI (nếu có) từ phản hồi cuối cùng (r)
        const resData = (typeof r !== 'undefined') ? r.data : null;
        const ai = resData ? resData.ai_data : null;

        if (ai) {
          if (ai.name !== "Unknown") {
            // Nhận diện ra tên nhưng không có trong DB
            document.getElementById('scan-status').style.color = '#fb923c';
            document.getElementById('scan-status').textContent = `Người lạ: ${ai.name} (${(ai.score * 100).toFixed(1)}%) - Thử lại (${scanAttempts}/${MAX_ATTEMPTS})`;
          } else {
            // AI trả về Unknown
            document.getElementById('scan-status').style.color = '#f87171';
            document.getElementById('scan-status').textContent = `Phát hiện người lạ (Unknown) - Thử lại (${scanAttempts}/${MAX_ATTEMPTS})`;
          }
        } else {
          // Không tìm thấy khuôn mặt trong ảnh
          document.getElementById('scan-status').style.color = '#94a3b8';
          document.getElementById('scan-status').textContent = `Không tìm thấy khuôn mặt - Thử lại (${scanAttempts}/${MAX_ATTEMPTS})`;
        }
      } catch (err) {
        console.error("Lỗi AI Service:", err);
      }
    }, 'image/jpeg');
  }, 1500); // Thử lại mỗi 1.5 giây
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

function setLedBadge(badgeId, textId, status, label = null) {
  if (status === null) return;
  const displayLabel = label || status;
  // Kiểm tra các giá trị được coi là Tắt (bao gồm cả giá trị phần cứng mới)
  const isOff = ['OFF', '0', 'CLOSE', 'C', '#000000', 'BLACK'].includes(status.toUpperCase());

  const badge = document.getElementById(badgeId);
  if (badge) {
    badge.className = isOff ? 'badge off' : 'badge on';
  }
  setText(textId, `Trạng thái: ${displayLabel}`);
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
// ── Voice Register ────────────────────────────────────────────────────────────

const VREG_PROMPTS = [
  'Bật đèn phòng khách',
  'Tắt đèn phòng khách',
  'Bật quạt',
  'Tắt quạt',
  'Mở cửa',
];
const VREG_TOTAL = VREG_PROMPTS.length;

let vregIndex = 0;          // câu hiện tại (0-based)
let vregRecorder = null;
let vregChunks = [];
let vregIsRecording = false;
let vregStream = null;

function openVoiceRegisterModal() {
  vregIndex = 0;
  vregIsRecording = false;
  document.getElementById('voice-register-modal').classList.remove('hidden');
  renderVregPrompts();
  updateVregUI();
}

function closeVoiceRegisterModal() {
  stopVregStream();
  document.getElementById('voice-register-modal').classList.add('hidden');
}

function renderVregPrompts() {
  const container = document.getElementById('vreg-prompts');
  container.innerHTML = VREG_PROMPTS.map((p, i) => `
    <div id="vreg-prompt-${i}" style="
      display:flex; align-items:center; gap:10px;
      padding:8px 12px; border-radius:8px;
      background: var(--bg); border:1px solid var(--border);
      color: var(--text-2); font-size:0.85rem;
      transition: all 0.3s;
    ">
      <span id="vreg-check-${i}" style="font-size:1rem;">⬜</span>
      <span>${i + 1}. "${p}"</span>
    </div>
  `).join('');
}

function updateVregUI() {
  const statusEl = document.getElementById('vreg-status');
  const micIcon = document.getElementById('vreg-mic-icon');
  const progressBar = document.getElementById('vreg-progress-bar');
  const micBtn = document.getElementById('vreg-mic-btn');

  // Highlight câu hiện tại
  VREG_PROMPTS.forEach((_, i) => {
    const row = document.getElementById(`vreg-prompt-${i}`);
    if (!row) return;
    if (i < vregIndex) {
      row.style.background = '#163321';
      row.style.borderColor = 'var(--green)';
      row.style.color = 'var(--green)';
      document.getElementById(`vreg-check-${i}`).textContent = '✅';
    } else if (i === vregIndex) {
      row.style.background = '#172a4d';
      row.style.borderColor = 'var(--blue)';
      row.style.color = '#e2e8f0';
    } else {
      row.style.background = 'var(--bg)';
      row.style.borderColor = 'var(--border)';
      row.style.color = 'var(--text-2)';
      document.getElementById(`vreg-check-${i}`).textContent = '⬜';
    }
  });

  progressBar.style.width = `${(vregIndex / VREG_TOTAL) * 100}%`;

  if (vregIndex >= VREG_TOTAL) {
    statusEl.textContent = '✅ Đã đăng ký đủ mẫu giọng nói!';
    statusEl.style.color = 'var(--green)';
    micBtn.disabled = true;
    micBtn.style.opacity = '0.4';
    return;
  }

  if (vregIsRecording) {
    micIcon.textContent = '⏹️';
    statusEl.textContent = `🔴 Đang ghi... Đọc: "${VREG_PROMPTS[vregIndex]}"`;
    statusEl.style.color = '#f87171';
    micBtn.style.background = '#451a1e';
    micBtn.style.borderColor = '#f87171';
  } else {
    micIcon.textContent = '🎙️';
    statusEl.textContent = `Nhấn mic để ghi câu ${vregIndex + 1}`;
    statusEl.style.color = 'var(--text-2)';
    micBtn.style.background = 'var(--bg-card2)';
    micBtn.style.borderColor = 'var(--border)';
    micBtn.disabled = false;
    micBtn.style.opacity = '1';
  }
}

async function toggleVoiceRegRecord() {
  if (vregIndex >= VREG_TOTAL) return;

  if (!vregIsRecording) {
    // Bắt đầu ghi
    try {
      vregStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      vregChunks = [];
      vregRecorder = new MediaRecorder(vregStream);
      vregRecorder.ondataavailable = e => { if (e.data.size > 0) vregChunks.push(e.data); };
      vregRecorder.onstop = handleVregStop;
      vregRecorder.start();
      vregIsRecording = true;
      updateVregUI();
    } catch (err) {
      document.getElementById('vreg-status').textContent = '✗ Không truy cập được microphone';
      document.getElementById('vreg-status').style.color = '#f87171';
    }
  } else {
    // Dừng ghi
    vregIsRecording = false;
    vregRecorder.stop();
    updateVregUI();
  }
}

async function handleVregStop() {
  // Tạo blob TRƯỚC khi dừng stream
  const blob = new Blob(vregChunks, { type: 'audio/webm' });
  stopVregStream();

  const statusEl = document.getElementById('vreg-status');
  statusEl.textContent = 'Đang gửi lên server...';
  statusEl.style.color = 'var(--blue)';

  try {
    const r = await ApiService.enrollVoice(blob);
    if (r.ok) {
      // Thành công — hiện tick, đợi 800ms rồi chuyển câu tiếp
      document.getElementById(`vreg-check-${vregIndex}`).textContent = '✅';
      statusEl.textContent = `✓ Câu ${vregIndex + 1} đã lưu!`;
      statusEl.style.color = 'var(--green)';
      await new Promise(r => setTimeout(r, 800));
      vregIndex++;
      updateVregUI();
    } else {
      statusEl.textContent = `✗ ${r.data.detail || 'Lỗi đăng ký, thử lại'}`;
      statusEl.style.color = '#f87171';
      updateVregUI();
    }
  } catch {
    statusEl.textContent = '✗ Lỗi kết nối server';
    statusEl.style.color = '#f87171';
    updateVregUI();
  }
}

function stopVregStream() {
  if (vregStream) {
    vregStream.getTracks().forEach(t => t.stop());
    vregStream = null;
  }
}

// ── Voice Control ─────────────────────────────────────────────────────────────

let voiceRecorder = null;
let voiceChunks = [];
let voiceIsRecording = false;
let voiceStream = null;

function openVoiceModal() {
  voiceIsRecording = false;

  document.getElementById('voice-modal-mic-icon').textContent = '🎙️';
  document.getElementById('voice-modal-status').textContent = 'Nhấn mic rồi nói lệnh';
  document.getElementById('voice-modal-status').style.color = 'var(--text-2)';
  document.getElementById('voice-modal-result').style.display = 'none';
  document.getElementById('voice-modal').classList.remove('hidden');
}

function closeVoiceModal() {
  stopVoiceStream();
  document.getElementById('voice-modal').classList.add('hidden');
}

async function toggleVoiceRecord() {
  if (!voiceIsRecording) {
    // Bắt đầu ghi
    try {
      voiceStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceChunks = [];
      voiceRecorder = new MediaRecorder(voiceStream);
      voiceRecorder.ondataavailable = e => { if (e.data.size > 0) voiceChunks.push(e.data); };
      voiceRecorder.onstop = handleVoiceStop;
      voiceRecorder.start();
      voiceIsRecording = true;

      document.getElementById('voice-modal-mic-icon').textContent = '⏹️';
      document.getElementById('voice-modal-status').textContent = '🔴 Đang ghi... Nói lệnh của bạn';
      document.getElementById('voice-modal-status').style.color = '#f87171';
      document.getElementById('voice-modal-result').style.display = 'none';
      document.getElementById('voice-modal-mic-btn').style.background = '#451a1e';
    } catch (err) {
      document.getElementById('voice-modal-status').textContent = '✗ Không truy cập được microphone';
      document.getElementById('voice-modal-status').style.color = '#f87171';
    }
  } else {
    // Dừng ghi
    voiceIsRecording = false;
    voiceRecorder.stop();
    document.getElementById('voice-modal-mic-icon').textContent = '🎙️';
    document.getElementById('voice-modal-status').textContent = 'Đang xử lý...';
    document.getElementById('voice-modal-status').style.color = 'var(--blue)';
    document.getElementById('voice-modal-mic-btn').style.background = 'var(--bg-card2)';
  }
}

async function handleVoiceStop() {
  stopVoiceStream();
  const blob = new Blob(voiceChunks, { type: 'audio/webm' });
  const statusEl = document.getElementById('voice-modal-status');
  const resultEl = document.getElementById('voice-modal-result');
  const statusBox = document.getElementById('voice-result-status-box');
  const speakerBox = document.getElementById('voice-result-speaker-box');

  try {
    const r = await ApiService.recognizeVoice(blob);
    resultEl.style.display = 'flex';

    if (!r.ok) {
      statusBox.style.background = '#451a1e';
      statusBox.style.color = '#f87171';
      statusBox.textContent = `✗ ${r.data.detail || 'Lỗi nhận dạng'}`;
      speakerBox.textContent = '';
      statusEl.textContent = 'Thử lại';
      return;
    }

    const { authorized, command, matched_phrase } = r.data;

    if (!authorized) {
      statusBox.style.background = '#451a1e';
      statusBox.style.color = '#f87171';
      statusBox.textContent = '✗ Giọng nói không được xác thực';
      speakerBox.textContent = 'Bạn chưa đăng ký giọng nói hoặc giọng không khớp';
      statusEl.textContent = 'Thử lại';
      return;
    }

    if (!command) {
      statusBox.style.background = '#1e2d1a';
      statusBox.style.color = '#facc15';
      statusBox.textContent = `⚠️ Xác thực OK — Không nhận ra lệnh, hãy thử lại`;
      speakerBox.textContent = '';
      statusEl.textContent = 'Thử lại';
      return;
    }

    // Tìm thiết bị phù hợp tự động dựa trên lệnh
    const dev = findDeviceByCommand(command);
    if (!dev) {
      statusBox.style.background = '#1e2d1a';
      statusBox.style.color = '#facc15';
      statusBox.textContent = `⚠️ Lệnh "${voiceCommandLabel(command)}" — không tìm thấy thiết bị phù hợp`;
      speakerBox.textContent = '';
      statusEl.textContent = 'Thử lại';
      return;
    }

    // Map command sang giá trị điều khiển
    const deviceValue = mapCommandToValue(command, dev);
    statusBox.style.background = '#163321';
    statusBox.style.color = 'var(--green)';
    statusBox.textContent = `✓ ${voiceCommandLabel(command)} — ${dev.name}`;
    speakerBox.textContent = '';
    statusEl.textContent = 'Đang thực thi...';

    // Nếu là lệnh mở cửa → yêu cầu xác thực khuôn mặt (đồng bộ với điều khiển thủ công)
    if (command === 'OPEN_DOOR') {
      statusEl.textContent = '✓ Xác thực giọng nói OK — Vui lòng xác thực khuôn mặt để mở cửa';
      statusEl.style.color = 'var(--blue)';
      // Lưu device cửa vào state để face scan biết điều khiển thiết bị nào
      state.device = dev.id_device;
      setTimeout(() => {
        closeVoiceModal();
        openFaceScanModal();
      }, 1500);
    } else if (deviceValue) {
      await sendVoiceCommand(dev.id_device, deviceValue);
      statusEl.textContent = '✓ Đã thực thi lệnh';
      statusEl.style.color = 'var(--green)';
      setTimeout(() => closeVoiceModal(), 2000);
    } else {
      statusEl.textContent = `Lệnh "${command}" chưa được ánh xạ tới thiết bị`;
      statusEl.style.color = 'var(--orange)';
    }
  } catch (err) {
    console.error('Voice control error:', err);
    statusBox.style.background = '#451a1e';
    statusBox.style.color = '#f87171';
    statusBox.textContent = `✗ ${err.message || 'Lỗi kết nối server'}`;
    speakerBox.textContent = '';
    statusEl.textContent = 'Thử lại';
    resultEl.style.display = 'flex';
  }
}

function stopVoiceStream() {
  if (voiceStream) {
    voiceStream.getTracks().forEach(t => t.stop());
    voiceStream = null;
  }
}

// ── Voice command label helper ─────────────────────────────────────────────
// Chuyển command code sang tên tiếng Việt thân thiện để hiển thị
function voiceCommandLabel(command) {
  const LABELS = {
    'TURN_ON_LIGHT': 'Bật đèn',
    'TURN_OFF_LIGHT': 'Tắt đèn',
    'LIGHT_RED': 'Đèn màu đỏ',
    'LIGHT_BLUE': 'Đèn màu xanh dương',
    'LIGHT_GREEN': 'Đèn màu xanh lá',
    'LIGHT_YELLOW': 'Đèn màu vàng',
    'TURN_ON_FAN': 'Bật quạt',
    'TURN_OFF_FAN': 'Tắt quạt',
    'FAN_LOW': 'Quạt tốc độ thấp',
    'FAN_NORMAL': 'Quạt tốc độ vừa',
    'FAN_HIGH': 'Quạt tốc độ cao',
    'OPEN_DOOR': 'Mở cửa',
    'CLOSE_DOOR': 'Đóng cửa',
  };
  return LABELS[command] || command;
}

// ── Voice: Tự tìm thiết bị phù hợp dựa trên lệnh ────────────────────────
const COMMAND_TO_DEVICE_TYPE = {
  'TURN_ON_LIGHT': 'led', 'TURN_OFF_LIGHT': 'led',
  'LIGHT_RED': 'led', 'LIGHT_BLUE': 'led', 'LIGHT_GREEN': 'led', 'LIGHT_YELLOW': 'led',
  'TURN_ON_FAN': 'fan', 'TURN_OFF_FAN': 'fan',
  'FAN_LOW': 'fan', 'FAN_NORMAL': 'fan', 'FAN_HIGH': 'fan',
  'OPEN_DOOR': 'door', 'CLOSE_DOOR': 'door',
};

function findDeviceByCommand(command) {
  const type = COMMAND_TO_DEVICE_TYPE[command];
  if (!type) return null;
  return Object.values(state.devicesMap).find(dev => {
    const feed = dev.feed_id.toLowerCase();
    const id = dev.id_device.toLowerCase();
    if (type === 'led') return feed.includes('led') || feed.includes('neo') || id.includes('led');
    if (type === 'fan') return feed.includes('fan') || id.includes('fan');
    if (type === 'door') return feed.includes('door') || feed.includes('status') || id.includes('door');
    return false;
  }) || null;
}

function mapCommandToValue(command, dev) {
  const statuses = (dev && dev.statuses) ? dev.statuses : [];
  const offStatus = statuses.find(s => ['OFF', '0', 'C', 'CLOSE', '#000000', 'BLACK'].includes(s.value.toUpperCase()));
  const offVal = offStatus ? offStatus.value : 'OFF';
  const onStatuses = statuses.filter(s => s.value !== offVal);
  const defaultOnVal = (dev && dev.config && dev.config.status_default) || (onStatuses[0] ? onStatuses[0].value : 'ON');

  const findStatus = (keywords) => {
    for (const kw of keywords) {
      const found = statuses.find(s =>
        s.value.toUpperCase().includes(kw) || s.label.toUpperCase().includes(kw)
      );
      if (found) return found.value;
    }
    return null;
  };

  const map = {
    'TURN_ON_LIGHT': defaultOnVal, 'TURN_OFF_LIGHT': offVal,
    'LIGHT_RED': findStatus(['RED', 'ĐỎ', 'FF0000']) || 'RED',
    'LIGHT_BLUE': findStatus(['BLUE', 'XANH DƯƠNG', '0000FF']) || 'BLUE',
    'LIGHT_GREEN': findStatus(['GREEN', 'XANH LÁ', '00FF00']) || 'GREEN',
    'LIGHT_YELLOW': findStatus(['YELLOW', 'VÀNG', 'FFFF00']) || 'YELLOW',
    'TURN_ON_FAN': defaultOnVal, 'TURN_OFF_FAN': offVal,
    'FAN_LOW': findStatus(['30', 'LOW', 'CHẬM']) || '30',
    'FAN_NORMAL': findStatus(['60', 'NORMAL', 'VỪA']) || '60',
    'FAN_HIGH': findStatus(['100', 'HIGH', 'NHANH']) || '100',
    'OPEN_DOOR': findStatus(['A', 'OPEN', 'MỞ']) || 'A',
    'CLOSE_DOOR': findStatus(['C', 'CLOSE', 'ĐÓNG']) || 'C',
  };
  return map[command] || null;
}

// Gửi lệnh Voice trực tiếp tới 1 device_id cụ thể (không phụ thuộc state.device)
async function sendVoiceCommand(deviceId, value) {
  const username = ApiService.getUser();
  const r = await ApiService.sendLed(deviceId, value, 'Voice', username);
  if (!r.ok) throw new Error(r.data.detail || 'Lỗi điều khiển');
  // Nếu đang xem đúng thiết bị này thì cập nhật UI
  if (state.device === deviceId) {
    state.deviceStatus = value.toUpperCase();
    const dev = state.devicesMap[state.device];
    if (dev) renderDeviceButtons(dev);
    setTimeout(() => loadDevices(), 600);
  }
}