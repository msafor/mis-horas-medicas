"""Pruebas unitarias para la API REST de horas médicas."""

import json
import uuid
from django.test import TestCase


class AppointmentApiTests(TestCase):
    def test_health_check_and_cors_headers(self):
        response = self.client.get('/api/health/', HTTP_ORIGIN='http://localhost')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'status': 'ok'})
        self.assertEqual(response['Access-Control-Allow-Origin'], 'http://localhost')

    def test_options_preflight_returns_204(self):
        response = self.client.options(
            '/api/appointments/',
            HTTP_ORIGIN='capacitor://localhost',
        )
        self.assertEqual(response.status_code, 204)
        self.assertEqual(response['Access-Control-Allow-Origin'], 'capacitor://localhost')

    def test_crud_appointment_flow(self):
        custom_id = str(uuid.uuid4())
        payload = {
            'id': custom_id,
            'notificationBaseId': 12345678,
            'patient': 'Mamá',
            'specialty': 'Oftalmología',
            'location': 'CESFAM Los Andes',
            'date': '2026-12-20',
            'time': '10:30',
            'notes': 'Ir en ayunas',
        }

        create_res = self.client.post(
            '/api/appointments/',
            data=json.dumps(payload),
            content_type='application/json',
        )
        self.assertEqual(create_res.status_code, 201)
        created = create_res.json()['appointment']
        self.assertEqual(created['id'], custom_id)
        self.assertEqual(created['patient'], 'Mamá')
        self.assertEqual(created['time'], '10:30')

        list_res = self.client.get('/api/appointments/')
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(len(list_res.json()['appointments']), 1)

        update_res = self.client.put(
            f'/api/appointments/{custom_id}/',
            data=json.dumps({**payload, 'time': '11:15', 'notes': 'Llevar lentes'}),
            content_type='application/json',
        )
        self.assertEqual(update_res.status_code, 200)
        self.assertEqual(update_res.json()['appointment']['time'], '11:15')
        self.assertEqual(update_res.json()['appointment']['notes'], 'Llevar lentes')

        delete_res = self.client.delete(f'/api/appointments/{custom_id}/')
        self.assertEqual(delete_res.status_code, 200)
        self.assertTrue(delete_res.json()['deleted'])

        list_after = self.client.get('/api/appointments/')
        self.assertEqual(len(list_after.json()['appointments']), 0)

    def test_validation_rejects_missing_fields(self):
        response = self.client.post(
            '/api/appointments/',
            data=json.dumps({'patient': 'Mamá'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('errors', response.json())
