// Локальная заглушка вместо будущего запроса к серверу.
const API_STUB_CONFIG = {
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

// Возвращает копию настроек, имитируя тело ответа сервера без сетевого запроса.
function getConfigFromApiStub() {
  return structuredClone(API_STUB_CONFIG);
}
