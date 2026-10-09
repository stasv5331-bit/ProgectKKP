// Коэффициенты и базовые цены расчёта легко изменить здесь.
const CONFIG = {
  area: {
    materialsPerSquareMeter: 8500,
    laborPerSquareMeter: 6200,
  },
  walls: {
    brick: 1.15,
    drywall: 1,
  },
  floors: {
    laminate: { materialsPerSquareMeter: 1800, laborPerSquareMeter: 900 },
    parquet: { materialsPerSquareMeter: 5200, laborPerSquareMeter: 2400 },
    tile: { materialsPerSquareMeter: 3600, laborPerSquareMeter: 2100 },
  },
  sockets: {
    materialsPerUnit: 450,
    laborPerUnit: 850,
  },
};

const form = document.querySelector('#repair-form');
const areaInput = document.querySelector('#area');
const socketsInput = document.querySelector('#sockets');
const areaValue = document.querySelector('#area-value');
const socketsValue = document.querySelector('#sockets-value');
const materialsCost = document.querySelector('#materials-cost');
const laborCost = document.querySelector('#labor-cost');
const totalCost = document.querySelector('#total-cost');
const saveButton = document.getElementById('save-btn');
const isAuthorized = false; // имитация: пользователь не авторизован

// Форматирует сумму с разделителями, привычными для русской локали.
function formatCurrency(amount) {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

function updateRange(input) {
  const progress = ((Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100;
  input.style.setProperty('--range-progress', `${progress}%`);
}

function showNotification(message, type = 'success') {
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;
  document.body.appendChild(notification);

  setTimeout(() => {
    notification.classList.add('hidden');
    setTimeout(() => notification.remove(), 350);
  }, 3000);
}

function getEstimateData() {
  const area = Number(areaInput.value);
  const sockets = Number(socketsInput.value);
  const wallType = form.elements.wall.value;
  const floorType = form.elements.floor.value;
  const floor = CONFIG.floors[floorType];
  const wallMultiplier = CONFIG.walls[wallType];

  if (!Number.isFinite(area) || area <= 0) {
    throw new Error('Некорректные данные: площадь должна быть больше нуля.');
  }

  if (!Number.isFinite(sockets) || sockets < 0) {
    throw new Error('Некорректные данные: количество розеток не может быть отрицательным.');
  }

  const materials = (area * (CONFIG.area.materialsPerSquareMeter + floor.materialsPerSquareMeter) * wallMultiplier)
    + sockets * CONFIG.sockets.materialsPerUnit;
  const labor = (area * (CONFIG.area.laborPerSquareMeter + floor.laborPerSquareMeter) * wallMultiplier)
    + sockets * CONFIG.sockets.laborPerUnit;
  const total = materials + labor;

  return {
    area,
    sockets,
    wallType,
    floorType,
    materials,
    labor,
    total,
    createdAt: new Date().toISOString(),
  };
}

// Пересчитывает смету и сразу обновляет значения на странице.
function calculate() {
  try {
    const estimateData = getEstimateData();

    areaValue.textContent = `${estimateData.area.toLocaleString('ru-RU')} м²`;
    socketsValue.textContent = estimateData.sockets.toLocaleString('ru-RU');
    materialsCost.textContent = formatCurrency(estimateData.materials);
    laborCost.textContent = formatCurrency(estimateData.labor);
    totalCost.textContent = formatCurrency(estimateData.total);
    updateRange(areaInput);
    updateRange(socketsInput);
  } catch (error) {
    console.error('Произошла ошибка при расчёте', error);

    if (error instanceof Error && /площадь|некорректные|0/.test(error.message)) {
      showNotification('Проверьте введённые данные', 'error');
      return;
    }

    showNotification('Произошла ошибка при расчёте', 'error');
  }
}

function saveEstimate() {
  try {
    const estimateData = getEstimateData();

    if (!isAuthorized) {
      showNotification('Войдите, чтобы сохранить смету', 'error');
      return;
    }

    // Имитация отправки данных в заглушку API без реального сетевого запроса.
    console.log('Сохранение сметы через API_STUB:', estimateData);
    if (typeof getConfigFromApiStub === 'function') {
      console.log('Данные заглушки API:', getConfigFromApiStub());
    }

    showNotification('Смета сохранена', 'success');
  } catch (error) {
    console.error('Ошибка сохранения сметы:', error);
    showNotification(error.message || 'Не удалось сохранить смету.', 'error');
  }
}

form.addEventListener('input', calculate);
form.addEventListener('change', calculate);
document.getElementById('save-btn').addEventListener('click', saveEstimate);
calculate();
