# Бэкенд для калькулятора ремонта - Степан
# Сервер на FastAPI с подключением к PostgreSQL

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.security import APIKeyHeader
from fastapi.middleware.cors import CORSMiddleware
import psycopg2
from datetime import datetime
import openpyxl
from openpyxl.styles import Font, Alignment
import os
from pathlib import Path
from io import BytesIO
from contextlib import closing
import logging
import hashlib
import hmac
import secrets
from typing import Literal
from pydantic import BaseModel, Field
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI(title='Калькулятор стоимости ремонта квартиры')
logger = logging.getLogger('uvicorn.error')
project_root = Path(__file__).resolve().parents[1]
for directory in ('js', 'css'):
    app.mount('/' + directory, StaticFiles(directory=project_root / directory), name=directory)

if os.getenv('SENTRY_DSN'):
    import sentry_sdk
    sentry_sdk.init(dsn=os.environ['SENTRY_DSN'], send_default_pii=False)


@app.get('/calculator', include_in_schema=False)
def calculator_page():
    return FileResponse(project_root / 'index.html')


@app.get('/about.html', include_in_schema=False)
def about_page():
    return FileResponse(project_root / 'about.html')


def local_password():
    path = Path(__file__).with_name('.pgpassword')
    return path.read_text(encoding='utf-8').strip() if path.is_file() else None


class EstimateParameters(BaseModel):
    area: int = Field(strict=True, ge=10, le=200)
    wall_type: Literal['brick', 'drywall']
    floor_material: Literal['laminate', 'parquet', 'tile']
    sockets: int = Field(strict=True, ge=0, le=50)


def calculate_cost(data: EstimateParameters):
    floor_materials, floor_labor = {
        'laminate': (1800, 900), 'parquet': (5200, 2400), 'tile': (3600, 2100)
    }[data.floor_material]
    multiplier = 1.15 if data.wall_type == 'brick' else 1
    materials = data.area * (8500 + floor_materials) * multiplier + data.sockets * 450
    labor = data.area * (6200 + floor_labor) * multiplier + data.sockets * 850
    return {
        'materials_cost': int(materials + 0.5),
        'labor_cost': int(labor + 0.5),
        'total_cost': int(materials + labor + 0.5),
    }


@app.post('/calculate', tags=['Сметы'])
def calculate_estimate(data: EstimateParameters):
    return calculate_cost(data)

# разрешаем запросы с фронтенда
app.add_middleware(
    CORSMiddleware,
    allow_origins=['http://localhost:8000', 'http://127.0.0.1:8000'],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# параметры подключения к базе данных
DB_CONFIG = {
    'host': os.getenv('PGHOST', 'localhost'),
    'database': os.getenv('PGDATABASE', 'repair_calculator'),
    'user': os.getenv('PGUSER', 'postgres'),

    'password': os.getenv('PGPASSWORD') or local_password(),
    'port': int(os.getenv('PGPORT', '5432'))
}

# подключаемся к базе
def get_db_connection():
    try:
        conn = psycopg2.connect(**DB_CONFIG)
        return conn
    except Exception as e:
        print('Ошибка подключения к БД:', e)
        return None

class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=8, max_length=128)


def password_digest(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600_000)


def session_user(authorization: str = Header(default='')):
    prefix, _, token = authorization.partition(' ')
    if prefix.lower() != 'bearer' or not token or len(token) > 100:
        raise HTTPException(401, 'Войдите в личный кабинет')
    digest = hashlib.sha256(token.encode()).digest()
    with closing(require_database()) as conn, conn.cursor() as cursor:
        cursor.execute(
            'SELECT username FROM app_sessions WHERE token = %s AND expires_at > NOW()',
            (digest,),
        )
        row = cursor.fetchone()
    if row is None:
        raise HTTPException(401, 'Сессия истекла. Войдите снова')
    return row[0], digest


def require_database():
    conn = get_db_connection()
    if conn is None:
        raise HTTPException(503, 'База данных недоступна')
    return conn


def start_session(cursor, username):
    token = secrets.token_urlsafe(32)
    cursor.execute(
        "INSERT INTO app_sessions (token, username, expires_at) VALUES (%s, %s, NOW() + INTERVAL '8 hours')",
        (hashlib.sha256(token.encode()).digest(), username),
    )
    return {'token': token, 'username': username}


@app.post('/register', tags=['Личный кабинет'])
def register(data: Credentials):
    username = data.username.strip()
    if not username:
        raise HTTPException(422, 'Введите логин')
    salt = secrets.token_bytes(16)
    digest = password_digest(data.password, salt)
    with closing(require_database()) as conn, conn, conn.cursor() as cursor:
        cursor.execute(
            'INSERT INTO app_users (username, salt, digest) VALUES (%s, %s, %s) ON CONFLICT DO NOTHING',
            (username, salt, digest),
        )
        if not cursor.rowcount:
            raise HTTPException(409, 'Такой логин уже зарегистрирован')
        return start_session(cursor, username)


@app.post('/login', tags=['Личный кабинет'])
def login(data: Credentials):
    username = data.username.strip()
    with closing(require_database()) as conn, conn, conn.cursor() as cursor:
        cursor.execute('SELECT salt, digest FROM app_users WHERE username = %s', (username,))
        row = cursor.fetchone()
        salt = bytes(row[0]) if row else bytes(16)
        digest = password_digest(data.password, salt)
        if row is None or not hmac.compare_digest(digest, bytes(row[1])):
            raise HTTPException(401, 'Неверный логин или пароль')
        return start_session(cursor, username)


@app.post('/logout', tags=['Личный кабинет'])
def logout(session=Depends(session_user)):
    with closing(require_database()) as conn, conn, conn.cursor() as cursor:
        cursor.execute('DELETE FROM app_sessions WHERE token = %s', (session[1],))
    return {'success': True}


@app.get('/my_estimates', tags=['Личный кабинет'])
def my_estimates(session=Depends(session_user)):
    with closing(require_database()) as conn, conn.cursor() as cursor:
        cursor.execute(
            'SELECT id, area, total_cost, created_at FROM estimates WHERE username = %s ORDER BY id DESC',
            (session[0],),
        )
        return [
            {'id': row[0], 'area': row[1], 'total': row[2], 'date': row[3].strftime('%d.%m.%Y')}
            for row in cursor.fetchall()
        ]


@app.delete('/my_estimates/{estimate_id}', tags=['Личный кабинет'])
def delete_my_estimate(estimate_id: int, session=Depends(session_user)):
    with closing(require_database()) as conn, conn, conn.cursor() as cursor:
        cursor.execute('DELETE FROM estimates WHERE id = %s AND username = %s', (estimate_id, session[0]))
        if not cursor.rowcount:
            raise HTTPException(404, 'Смета не найдена')
    return {'success': True}


# создаем таблицу если её нет
def init_database():
    conn = require_database()
    cursor = conn.cursor()
    # создаем таблицу для смет
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS estimates (
            id SERIAL PRIMARY KEY,
            area REAL NOT NULL,
            wall_type VARCHAR(50) NOT NULL,
            floor_material VARCHAR(50) NOT NULL,
            sockets INTEGER NOT NULL,
            materials_cost INTEGER NOT NULL,
            labor_cost INTEGER NOT NULL,
            total_cost INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS app_users (
            username TEXT PRIMARY KEY, salt BYTEA NOT NULL, digest BYTEA NOT NULL
        );
        CREATE TABLE IF NOT EXISTS app_sessions (
            token BYTEA PRIMARY KEY, username TEXT NOT NULL REFERENCES app_users(username),
            expires_at TIMESTAMPTZ NOT NULL
        );
        CREATE TABLE IF NOT EXISTS materials (
            id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, price NUMERIC(12,2) NOT NULL CHECK (price >= 0)
        );
        INSERT INTO materials (code, name, price) VALUES
            ('laminate', 'Ламинат', 1800), ('parquet', 'Паркет', 5200), ('tile', 'Плитка', 3600)
        ON CONFLICT (code) DO NOTHING;
        ALTER TABLE estimates ADD COLUMN IF NOT EXISTS username TEXT REFERENCES app_users(username);
    ''')
    conn.commit()
    cursor.close()
    conn.close()
    logger.info('База данных инициализирована')

# Суммы вычисляются на сервере из проверенных параметров.
@app.post('/save_estimate', tags=['Сметы'])
def save_estimate(data: EstimateParameters, session=Depends(session_user)):
    conn = get_db_connection()
    if conn is None:
        raise HTTPException(status_code=503, detail='База данных недоступна')

    costs = calculate_cost(data)
    try:
        with closing(conn), conn, conn.cursor() as cursor:
            cursor.execute('SELECT username FROM app_users WHERE username = %s FOR UPDATE', (session[0],))
            cursor.execute('SELECT COUNT(*) FROM estimates WHERE username = %s', (session[0],))
            if cursor.fetchone()[0] >= 3:
                raise HTTPException(409, 'Можно сохранить не более трёх смет')
            cursor.execute('''
                INSERT INTO estimates
                    (area, wall_type, floor_material, sockets, materials_cost, labor_cost, total_cost, username)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
            ''', (
                data.area, data.wall_type, data.floor_material, data.sockets,
                costs['materials_cost'], costs['labor_cost'], costs['total_cost'], session[0],
            ))
            estimate_id = cursor.fetchone()[0]
    except psycopg2.Error as error:
        logger.exception('Ошибка записи сметы')
        raise HTTPException(status_code=500, detail='Ошибка при сохранении сметы') from error

    logger.info('Смета сохранена в PostgreSQL, id=%s', estimate_id)
    return {'success': True, 'id': estimate_id, **costs}


# получаем все сметы
api_key_header = APIKeyHeader(name='X-API-Key', auto_error=False)


def require_api_key(key=Depends(api_key_header)):
    configured = os.getenv('REPAIR_API_KEY')
    if not configured:
        raise HTTPException(503, 'Задайте REPAIR_API_KEY для служебного доступа')
    if not key or not hmac.compare_digest(key.encode(), configured.encode()):
        raise HTTPException(403, 'Требуется действующий ключ API')


class Material(BaseModel):
    code: str = Field(pattern=r'^[a-z][a-z0-9_-]{0,39}$')
    name: str = Field(min_length=1, max_length=100)
    price: float = Field(ge=0, le=999999999)


@app.get('/admin', include_in_schema=False)
def admin_page():
    return FileResponse(project_root / 'admin.html')


@app.get('/admin/materials', dependencies=[Depends(require_api_key)], tags=['Администрирование'])
def list_materials():
    with closing(require_database()) as conn, conn.cursor() as cursor:
        cursor.execute('SELECT code, name, price FROM materials ORDER BY code')
        return [dict(zip(('code', 'name', 'price'), row)) for row in cursor.fetchall()]


@app.put('/admin/materials/{code}', dependencies=[Depends(require_api_key)], tags=['Администрирование'])
def put_material(code: str, data: Material):
    if code != data.code or not data.name.strip():
        raise HTTPException(422, 'Проверьте код и название материала')
    with closing(require_database()) as conn, conn, conn.cursor() as cursor:
        cursor.execute(
            '''INSERT INTO materials (code, name, price) VALUES (%s, %s, %s)
            ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, price = EXCLUDED.price''',
            (code, data.name.strip(), data.price),
        )
    logger.info('Изменена позиция справочника материалов, код=%s', code)
    return {'success': True}


@app.get('/estimates', dependencies=[Depends(require_api_key)], tags=['Служебные методы'])
async def get_estimates():
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail='Не удалось подключиться к базе данных')

    try:
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM estimates WHERE username IS NULL ORDER BY created_at DESC LIMIT 10')
        rows = cursor.fetchall()
        cursor.close()
        conn.close()

        # формируем список смет
        estimates = []
        for row in rows:
            estimates.append({
                'id': row[0],
                'area': row[1],
                'wall_type': row[2],
                'floor_material': row[3],
                'sockets': row[4],
                'materials_cost': row[5],
                'labor_cost': row[6],
                'total_cost': row[7],
                'created_at': row[8].strftime('%d.%m.%Y %H:%M')
            })

        return {'estimates': estimates}
    except Exception as e:
        print('Ошибка при получении смет:', e)
        raise HTTPException(status_code=500, detail='Ошибка при получении смет')

# экспорт сметы в Excel
@app.get('/export_excel/{estimate_id}')
async def export_excel(estimate_id: int, session=Depends(session_user)):
    username = session[0]
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail='Не удалось подключиться к базе данных')

    try:
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM estimates WHERE id = %s AND username = %s', (estimate_id, username))
        row = cursor.fetchone()
        cursor.close()
        conn.close()

        if not row:
            raise HTTPException(status_code=404, detail='Смета не найдена')

        # создаем Excel файл
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = 'Смета'

        # заголовок
        ws['A1'] = 'СМЕТА РЕМОНТА КВАРТИРЫ'
        ws['A1'].font = Font(size=16, bold=True)
        ws['A1'].alignment = Alignment(horizontal='center')
        ws.merge_cells('A1:B1')

        # данные о квартире
        ws['A3'] = 'Площадь:'
        ws['B3'] = f'{row[1]} м²'
        ws['A4'] = 'Тип стен:'
        wall_name = {'brick': 'Кирпич', 'drywall': 'Гипсокартон'}.get(row[2], row[2])
        ws['B4'] = wall_name
        ws['A5'] = 'Материал пола:'
        floor_names = {'laminate': 'Ламинат', 'parquet': 'Паркет', 'tile': 'Плитка'}
        ws['B5'] = floor_names.get(row[3], row[3])
        ws['A6'] = 'Количество розеток:'
        ws['B6'] = f'{row[4]} шт'

        # таблица расчетов
        ws['A8'] = 'Позиция'
        ws['B8'] = 'Стоимость'
        ws['A8'].font = Font(bold=True)
        ws['B8'].font = Font(bold=True)

        ws['A9'] = 'Материалы'
        ws['B9'] = f'{row[5]:,.0f} ₽'.replace(',', ' ')
        ws['A10'] = 'Работа'
        ws['B10'] = f'{row[6]:,.0f} ₽'.replace(',', ' ')
        ws['A11'] = 'ИТОГО'
        ws['B11'] = f'{row[7]:,.0f} ₽'.replace(',', ' ')
        ws['A11'].font = Font(bold=True)
        ws['B11'].font = Font(bold=True, color='006400')

        # дата
        date_str = row[8].strftime('%d.%m.%Y')
        ws['A13'] = f'Дата формирования: {date_str}'
        ws['A13'].font = Font(size=10, color='666666')

        # ширина колонок
        ws.column_dimensions['A'].width = 25
        ws.column_dimensions['B'].width = 20

        output = BytesIO()
        wb.save(output)
        output.seek(0)
        logger.info('Сформирован Excel для сметы id=%s', estimate_id)
        return StreamingResponse(
            output,
            headers={'Content-Disposition': f'attachment; filename="smeta_{estimate_id}.xlsx"'},
            media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
    except HTTPException:
        raise
    except Exception as error:
        logger.exception('Ошибка экспорта Excel')
        raise HTTPException(status_code=500, detail='Ошибка при создании Excel файла') from error


# запускаем инициализацию при старте
@app.on_event('startup')
async def startup_event():
    init_database()

# главная страница API
@app.get('/')
async def root():
    return {'message': 'API калькулятора ремонта работает'}
