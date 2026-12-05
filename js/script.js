// Логика клиента — Стас

// Цены и коэффициенты для расчёта
const CONFIG = {
  area: {
    materialsPerSquareMeter: 8500,
    laborPerSquareMeter: 6200
  },
  walls: {
    brick: 1.15,
    drywall: 1
  },
  floors: {
    laminate: { materialsPerSquareMeter: 1800, laborPerSquareMeter: 900 },
    parquet: { materialsPerSquareMeter: 5200, laborPerSquareMeter: 2400 },
    tile: { materialsPerSquareMeter: 3600, laborPerSquareMeter: 2100 }
  },
  sockets: {
    materialsPerUnit: 450,
    laborPerUnit: 850
  }
};

const form = document.getElementById('repair-form');
const apiBase = location.port === '8000' ? location.origin : 'http://localhost:8000';
let session = null;
let lastSavedEstimate = null;

async function requestApi(path, method = 'GET', body) {
  const headers = {};
  if (session) headers.Authorization = 'Bearer ' + session.token;
  if (body) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(apiBase + path, { method, headers, body: body && JSON.stringify(body) });
  } catch {
    throw new Error('Сервер недоступен. Проверьте запуск FastAPI.');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(typeof error.detail === 'string' ? error.detail : 'Проверьте введённые данные');
  }
  return response;
}

function readEstimate() {
  const params = {
    area: Number(form.elements.area.value),
    wall_type: form.elements.wall.value,
    floor_material: form.elements.floor.value,
    sockets: Number(form.elements.sockets.value)
  };
  if (!validateEstimateStub({
    area: form.elements.area.value,
    sockets: form.elements.sockets.value,
    wall: params.wall_type,
    floor: params.floor_material
  }).valid) throw new Error('Проверьте параметры сметы');
  return params;
}

async function storeEstimate() {
  if (!session) throw new Error('Войдите, чтобы сохранить смету');
  const params = readEstimate();
  const response = await requestApi('/save_estimate', 'POST', params);
  const saved = await response.json();
  lastSavedEstimate = { params: JSON.stringify(params), id: saved.id };
  return saved;
}

// Показываем уведомление
function showNotification(message, type) {
  const notification = document.createElement('div');
  notification.className = 'notification ' + type;
  notification.textContent = message;
  document.body.appendChild(notification);

  setTimeout(function () {
    notification.classList.add('hidden');
    setTimeout(function () {
      notification.remove();
    }, 300);
  }, 3000);
}

// Считаем стоимость сметы
function calculate() {
  // Тут получаем значения из формы
  const area = Number(document.getElementById('area').value);
  const sockets = Number(document.getElementById('sockets').value);
  const wallType = form.elements.wall.value;
  const floorType = form.elements.floor.value;
  const floor = CONFIG.floors[floorType];
  const wallMultiplier = CONFIG.walls[wallType];
  const validation = validateEstimateStub({
    area: document.getElementById('area').value,
    sockets: document.getElementById('sockets').value,
    wall: wallType,
    floor: floorType
  });

  if (!validation.valid || sockets > 50 || !floor || !wallMultiplier) {
    showNotification(validation.message || 'Проверьте введённые данные', 'error');
    return;
  }

  // Считаем стоимость материалов и работы
  const materials = area * (CONFIG.area.materialsPerSquareMeter + floor.materialsPerSquareMeter) * wallMultiplier
    + sockets * CONFIG.sockets.materialsPerUnit;
  const labor = area * (CONFIG.area.laborPerSquareMeter + floor.laborPerSquareMeter) * wallMultiplier
    + sockets * CONFIG.sockets.laborPerUnit;

  // Обновляем текст на странице
  document.getElementById('area-value').textContent = Math.round(area) + ' м²';
  document.getElementById('sockets-value').textContent = Math.round(sockets);
  document.getElementById('materials-cost').textContent = Math.round(materials) + ' ₽';
  document.getElementById('labor-cost').textContent = Math.round(labor) + ' ₽';
  document.getElementById('total-cost').textContent = Math.round(materials + labor) + ' ₽';
  document.getElementById('details-materials').textContent = Math.round(materials).toLocaleString('ru-RU') + ' ₽';
  document.getElementById('details-labor').textContent = Math.round(labor).toLocaleString('ru-RU') + ' ₽';
  document.getElementById('details-total').textContent = Math.round(materials + labor).toLocaleString('ru-RU') + ' ₽';
}

// Скачиваем текущую смету в PDF
function downloadEstimatePdf() {
  // обновляем смету перед созданием PDF
  calculate();

  // получаем значения из формы
  const area = Number(document.getElementById('area').value);
  const wall = form.elements.wall.value;
  const floor = form.elements.floor.value;
  const sockets = Number(document.getElementById('sockets').value);

  // получаем значения из блока сметы
  const materialsText = document.getElementById('materials-cost').textContent;
  const laborText = document.getElementById('labor-cost').textContent;
  const totalText = document.getElementById('total-cost').textContent;

  // названия для PDF
  const wallName = wall === 'brick' ? 'Кирпич' : 'Гипсокартон';
  const floorName = floor === 'laminate' ? 'Ламинат' : (floor === 'parquet' ? 'Паркет' : 'Плитка');
  const date = new Date().toLocaleDateString('ru-RU');

  // создаем отдельный блок для печати
  const oldPrintBlock = document.getElementById('pdf-print-block');
  if (oldPrintBlock) {
    oldPrintBlock.remove();
  }

  const printBlock = document.createElement('div');
  printBlock.id = 'pdf-print-block';
  printBlock.innerHTML =
    '<h1>Смета ремонта квартиры</h1>' +
    '<p><b>Площадь квартиры:</b> ' + area + ' м²</p>' +
    '<p><b>Тип стен:</b> ' + wallName + '</p>' +
    '<p><b>Материал пола:</b> ' + floorName + '</p>' +
    '<p><b>Количество розеток:</b> ' + sockets + ' шт</p>' +
    '<table>' +
      '<tr><th>Позиция</th><th>Стоимость</th></tr>' +
      '<tr><td>Материалы</td><td>' + materialsText + '</td></tr>' +
      '<tr><td>Работа</td><td>' + laborText + '</td></tr>' +
      '<tr><td><b>Итого</b></td><td><b>' + totalText + '</b></td></tr>' +
    '</table>' +
    '<p>Дата формирования: ' + date + '</p>' +
    '<p>Ориентировочная оценка. Итоговая стоимость зависит от объекта.</p>';
  document.body.appendChild(printBlock);

  // скрываем остальную страницу при печати
  const printStyle = document.createElement('style');
  printStyle.id = 'pdf-print-style';
  printStyle.textContent =
    '@media print {' +
      'body * { visibility: hidden; }' +
      '#pdf-print-block, #pdf-print-block * { visibility: visible; }' +
      '#pdf-print-block { position: absolute; left: 0; top: 0; width: 100%; font-family: Arial, sans-serif; color: #333; }' +
      '#pdf-print-block h1 { color: #276c56; }' +
      '#pdf-print-block table { width: 100%; border-collapse: collapse; margin: 20px 0; }' +
      '#pdf-print-block th, #pdf-print-block td { border: 1px solid #333; padding: 10px; text-align: left; }' +
      '#pdf-print-block th:last-child, #pdf-print-block td:last-child { text-align: right; }' +
    '}';
  document.head.appendChild(printStyle);

  // печать и сохранение через браузер в PDF
  window.print();

  // очищаем временные элементы
  setTimeout(function () {
    printBlock.remove();
    printStyle.remove();
  }, 500);
  showNotification('Выберите «Сохранить как PDF» в окне печати', 'success');
}

function withButton(buttonId, action) {
  const button = document.getElementById(buttonId);
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      showNotification(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });
}

async function renderSavedEstimates() {
  const list = document.getElementById('saved-estimates-list');
  list.replaceChildren();
  if (!session) return;
  const activeSession = session;
  const response = await requestApi('/my_estimates');
  const estimates = await response.json();
  if (session !== activeSession) return;
  for (const estimate of estimates) {
    const item = document.createElement('div');
    item.className = 'saved-estimate';
    const description = document.createElement('p');
    description.textContent = 'Смета от ' + estimate.date + ': ' +
      estimate.area + ' м², ' + estimate.total.toLocaleString('ru-RU') + ' ₽';
    const download = document.createElement('button');
    download.type = 'button';
    download.textContent = 'Excel';
    download.addEventListener('click', () => downloadExcel(estimate.id)
      .catch(error => showNotification(error.message, 'error')));
    const remove = document.createElement('button');
    remove.className = 'delete-estimate-btn';
    remove.type = 'button';
    remove.textContent = 'Удалить';
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        await requestApi('/my_estimates/' + estimate.id, 'DELETE');
        if (lastSavedEstimate?.id === estimate.id) lastSavedEstimate = null;
        await renderSavedEstimates();
      } catch (error) {
        remove.disabled = false;
        showNotification(error.message, 'error');
      }
    });
    item.append(description, download, remove);
    list.appendChild(item);
  }
}

async function downloadExcel(id) {
  const response = await requestApi('/export_excel/' + id);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = 'smeta_' + id + '.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showNotification('Excel-файл скачивается', 'success');
}

form.addEventListener('input', calculate);
document.getElementById('pdf-btn').addEventListener('click', downloadEstimatePdf);
withButton('save-btn', async () => {
  await storeEstimate();
  showNotification('Смета сохранена в PostgreSQL', 'success');
  await renderSavedEstimates();
});
withButton('excel-btn', async () => {
  const params = JSON.stringify(readEstimate());
  const saved = lastSavedEstimate?.params === params ? lastSavedEstimate : await storeEstimate();
  await downloadExcel(saved.id);
  await renderSavedEstimates();
});
document.getElementById('login-btn').addEventListener('click', function () {
  document.getElementById('auth-modal').style.display = 'flex';
});
document.getElementById('close-auth-modal').addEventListener('click', function () {
  document.getElementById('auth-modal').style.display = 'none';
});
async function finishAuthorization(path) {
  const username = document.getElementById('auth-login').value.trim();
  const passwordInput = document.getElementById('auth-password');
  if (!username || passwordInput.value.length < 8) {
    throw new Error('Введите логин и пароль длиной от 8 символов');
  }
  const response = await requestApi(path, 'POST', { username, password: passwordInput.value });
  session = await response.json();
  document.getElementById('user-name').textContent = session.username;
  document.getElementById('login-btn').style.display = 'none';
  document.getElementById('user-panel').style.display = 'block';
  document.getElementById('auth-modal').style.display = 'none';
  passwordInput.value = '';
  await renderSavedEstimates();
}
withButton('auth-submit', () => finishAuthorization('/login'));
withButton('register-submit', () => finishAuthorization('/register'));
withButton('logout-btn', async () => {
  try {
    await requestApi('/logout', 'POST');
  } finally {
    session = null;
    lastSavedEstimate = null;
    document.getElementById('user-name').textContent = '';
    document.getElementById('login-btn').style.display = '';
    document.getElementById('user-panel').style.display = 'none';
    await renderSavedEstimates();
  }
});
calculate();

const themeButton = document.getElementById('theme-btn');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.textContent = dark ? 'Светлая тема' : 'Тёмная тема';
}
setTheme(localStorage.getItem('repair-theme') === 'dark');
themeButton.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  localStorage.setItem('repair-theme', dark ? 'dark' : 'light');
  setTheme(dark);
});
