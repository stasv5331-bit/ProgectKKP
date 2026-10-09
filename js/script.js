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

  if (!Number.isFinite(area) || area <= 0 ||
      !Number.isFinite(sockets) || sockets < 0 ||
      !floor || !wallMultiplier) {
    showNotification('Проверьте введённые данные', 'error');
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
}

// Сохраняем данные сметы
function saveEstimate() {
  const area = Number(document.getElementById('area').value);
  const sockets = Number(document.getElementById('sockets').value);
  const wallType = form.elements.wall.value;
  const floorType = form.elements.floor.value;
  const floor = CONFIG.floors[floorType];
  const wallMultiplier = CONFIG.walls[wallType];

  if (!Number.isFinite(area) || area <= 0 ||
      !Number.isFinite(sockets) || sockets < 0 ||
      !floor || !wallMultiplier) {
    showNotification('Проверьте введённые данные', 'error');
    return;
  }

  const materials = area * (CONFIG.area.materialsPerSquareMeter + floor.materialsPerSquareMeter) * wallMultiplier
    + sockets * CONFIG.sockets.materialsPerUnit;
  const labor = area * (CONFIG.area.laborPerSquareMeter + floor.laborPerSquareMeter) * wallMultiplier
    + sockets * CONFIG.sockets.laborPerUnit;
  const estimate = {
    area: area,
    wall: wallType,
    floor: floorType,
    sockets: sockets,
    materials: Math.round(materials),
    labor: Math.round(labor),
    total: Math.round(materials + labor)
  };

  // Имитируем отправку на сервер
  console.log('Смета для сохранения:', estimate);

  // Если пользователь не вошёл — показываем сообщение
  showNotification('Войдите, чтобы сохранить смету', 'error');
}

form.addEventListener('input', calculate);
form.addEventListener('change', calculate);
document.getElementById('save-btn').addEventListener('click', saveEstimate);
calculate();
