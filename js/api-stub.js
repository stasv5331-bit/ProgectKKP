// Заглушка API — Степан

function checkAuthStub() {
  return true;
}

// Проверяем данные сметы
function validateEstimateStub(data) {
  if (!data || String(data.area).trim() === '' || String(data.sockets).trim() === '' || !data.wall || !data.floor) {
    return { valid: false, message: 'Заполните все поля' };
  }

  const area = Number(data.area);
  const sockets = Number(data.sockets);
  const walls = { brick: true, drywall: true };
  const floors = { laminate: true, parquet: true, tile: true };

  if (!Number.isInteger(area) || area < 10 || area > 200) {
    return { valid: false, message: 'Площадь должна быть от 10 до 200 м²' };
  }

  if (!Number.isInteger(sockets) || sockets < 0 || sockets > 50) {
    return { valid: false, message: 'Количество розеток должно быть от 0 до 50' };
  }

  if (!Object.hasOwn(walls, data.wall) || !Object.hasOwn(floors, data.floor)) {
    return { valid: false, message: 'Заполните все поля' };
  }

  return { valid: true, message: '' };
}

// Считаем смету для тестов API
function calculateEstimateStub(data) {
  const validation = validateEstimateStub(data);
  if (!validation.valid) {
    return { valid: false, message: validation.message };
  }

  const area = Number(data.area);
  const sockets = Number(data.sockets);
  const wallMultiplier = data.wall === 'brick' ? 1.15 : 1;
  const floorPrices = {
    laminate: { materials: 1800, labor: 900 },
    parquet: { materials: 5200, labor: 2400 },
    tile: { materials: 3600, labor: 2100 }
  }[data.floor];
  const materials = area * (8500 + floorPrices.materials) * wallMultiplier + sockets * 450;
  const labor = area * (6200 + floorPrices.labor) * wallMultiplier + sockets * 850;

  return {
    valid: true,
    materials: Math.round(materials),
    labor: Math.round(labor),
    total: Math.round(materials + labor)
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    checkAuthStub: checkAuthStub,
    validateEstimateStub: validateEstimateStub,
    calculateEstimateStub: calculateEstimateStub
  };
}
