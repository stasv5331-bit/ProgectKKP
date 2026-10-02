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

// Форматирует сумму с разделителями, привычными для русской локали.
function formatCurrency(amount) {
  return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
}

function updateRange(input) {
  const progress = ((Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100;
  input.style.setProperty('--range-progress', `${progress}%`);
}

// Пересчитывает смету и сразу обновляет значения на странице.
function calculateEstimate() {
  const area = Number(areaInput.value);
  const sockets = Number(socketsInput.value);
  const wallType = form.elements.wall.value;
  const floorType = form.elements.floor.value;
  const floor = CONFIG.floors[floorType];
  const wallMultiplier = CONFIG.walls[wallType];

  const materials = (area * (CONFIG.area.materialsPerSquareMeter + floor.materialsPerSquareMeter) * wallMultiplier)
    + sockets * CONFIG.sockets.materialsPerUnit;
  const labor = (area * (CONFIG.area.laborPerSquareMeter + floor.laborPerSquareMeter) * wallMultiplier)
    + sockets * CONFIG.sockets.laborPerUnit;

  areaValue.textContent = `${area.toLocaleString('ru-RU')} м²`;
  socketsValue.textContent = sockets.toLocaleString('ru-RU');
  materialsCost.textContent = formatCurrency(materials);
  laborCost.textContent = formatCurrency(labor);
  totalCost.textContent = formatCurrency(materials + labor);
  updateRange(areaInput);
  updateRange(socketsInput);
}

form.addEventListener('input', calculateEstimate);
form.addEventListener('change', calculateEstimate);
calculateEstimate();
