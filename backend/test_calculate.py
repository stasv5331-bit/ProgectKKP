import unittest

from fastapi.testclient import TestClient

from main import app


class CalculateTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.parameters = {
            'area': 60, 'wall_type': 'brick', 'floor_material': 'laminate', 'sockets': 12,
        }

    def test_known_estimate(self):
        response = self.client.post('/calculate', json=self.parameters)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            'materials_cost': 716100, 'labor_cost': 500100, 'total_cost': 1216200,
        })

    def test_invalid_parameters(self):
        for invalid in ({'area': 9}, {'area': 201}, {'area': 10.5}, {'sockets': 51},
                        {'sockets': -1}, {'sockets': True}, {'wall_type': 'wood'}, {'floor_material': 'wood'}):
            with self.subTest(invalid=invalid):
                response = self.client.post('/calculate', json=self.parameters | invalid)
                self.assertEqual(response.status_code, 422)

    def test_boundaries(self):
        for area, sockets in [(10, 0), (200, 50)]:
            response = self.client.post('/calculate', json=self.parameters | {'area': area, 'sockets': sockets})
            self.assertEqual(response.status_code, 200)

    def test_save_requires_session(self):
        response = self.client.post('/save_estimate', json=self.parameters)
        self.assertEqual(response.status_code, 401)

    def test_all_finishes(self):
        expected = {
            ('brick', 'laminate'): 1216200,
            ('brick', 'parquet'): 1554300,
            ('brick', 'tile'): 1423200,
            ('drywall', 'laminate'): 1059600,
            ('drywall', 'parquet'): 1353600,
            ('drywall', 'tile'): 1239600,
        }
        for (wall, floor), total in expected.items():
            with self.subTest(wall=wall, floor=floor):
                params = self.parameters | {'wall_type': wall, 'floor_material': floor}
                response = self.client.post('/calculate', json=params)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['total_cost'], total)

    def test_private_routes_require_session(self):
        for method, path in [('GET', '/my_estimates'), ('DELETE', '/my_estimates/1'),
                             ('GET', '/export_excel/1'), ('POST', '/logout')]:
            with self.subTest(path=path):
                self.assertEqual(self.client.request(method, path).status_code, 401)
