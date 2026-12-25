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
