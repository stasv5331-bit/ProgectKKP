const assert = require('node:assert/strict');
const api = require('./js/api-stub.js');

const validData = {
  area: 10,
  wall: 'brick',
  floor: 'laminate',
  sockets: 2
};

const estimate = api.calculateEstimateStub(validData);
assert.equal(estimate.valid, true);
assert.equal(estimate.materials, 119350);
assert.equal(estimate.labor, 83350);
assert.equal(estimate.total, 202700);

assert.equal(api.validateEstimateStub(validData).valid, true);
assert.equal(api.validateEstimateStub({ ...validData, area: 0 }).valid, false);
assert.equal(api.validateEstimateStub({ ...validData, sockets: 51 }).valid, false);
assert.equal(api.validateEstimateStub({ ...validData, floor: '' }).valid, false);

console.log('Тесты API пройдены');
