const materialForm = document.getElementById('material-form');
const adminStatus = document.getElementById('admin-status');
const materialsList = document.getElementById('materials-list');

async function materialRequest(path, method = 'GET', body) {
  const response = await fetch('/admin/materials' + path, {
    method,
    headers: {
      'X-API-Key': document.getElementById('api-key').value,
      'Content-Type': 'application/json'
    },
    body: body && JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(typeof result.detail === 'string' ? result.detail : 'Проверьте введённые данные');
  }
  return result;
}

async function loadMaterials() {
  const materials = await materialRequest('');
  materialsList.replaceChildren();
  for (const material of materials) {
    const item = document.createElement('li');
    const select = document.createElement('button');
    select.type = 'button';
    select.textContent = material.name + ' — ' + material.price + ' ₽';
    select.addEventListener('click', () => {
      for (const field of ['code', 'name', 'price']) materialForm.elements[field].value = material[field];
    });
    item.append(select);
    materialsList.append(item);
  }
  adminStatus.textContent = 'Справочник загружен';
}

document.getElementById('load-materials').addEventListener('click', () => {
  loadMaterials().catch(error => {
    materialsList.replaceChildren();
    adminStatus.textContent = error.message;
  });
});

materialForm.addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(materialForm));
  data.price = Number(data.price);
  try {
    await materialRequest('/' + encodeURIComponent(data.code), 'PUT', data);
    await loadMaterials();
    adminStatus.textContent = 'Позиция сохранена';
  } catch (error) {
    adminStatus.textContent = error.message;
  }
});
