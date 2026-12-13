from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient


class SavedLoginTests(TestCase):
    def setUp(self):
        self.client = APIClient(HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.credentials = dict(username='staff', password='test-only-staff')
        self.user = User.objects.create_user(**self.credentials)
        self.user.profile.is_first_login = False
        self.user.profile.save()
        self.payload = {'user_id': self.user.pk}

    def login(self, mode):
        return self.client.post('/login/', dict(**self.credentials, remember=mode), format='json')

    def resume(self, **extra):
        return self.client.post('/saved-login/', {**self.payload, **extra}, format='json')

    def test_web_cookie_only(self):
        result = self.login('web')
        self.assertNotIn('saved_token', result.data)
        cookie = result.cookies[f'__Host-portal-saved-{self.user.pk}']
        self.assertTrue(cookie['httponly'] and cookie['secure'])
        self.assertEqual(self.resume().data['user_id'], self.user.pk)
        self.assertEqual(self.client.delete('/saved-login/', self.payload, format='json').status_code, 204)
        self.assertEqual(self.resume().status_code, 401)

    def test_opt_in_and_first_login(self):
        self.assertNotIn('remembered', self.login(None).data)
        self.user.profile.is_first_login = True
        self.user.profile.save()
        self.assertNotIn('saved_token', self.login('android').data)

    def test_android_login_validation(self):
        result = self.login('android')
        self.assertEqual(self.resume(saved_token=result.data['letter_token']).status_code, 401)
        self.payload['saved_token'] = result.data['saved_token']
        self.assertEqual(self.resume().data['username'], 'staff')
        self.assertEqual(self.resume(user_id=self.user.pk + 1).status_code, 401)
        self.assertEqual(self.resume(saved_token='invalid').status_code, 401)
        with patch('django.core.signing.time.time',return_value=5000000000):
            self.assertEqual(self.resume().status_code, 401)
        self.user.profile.access_version += 1
        self.user.profile.save()
        self.assertEqual(self.resume().status_code, 401)

    def test_thirty_days_since_last_login(self):
        for mode in ('web', 'android'):
            self.payload = {'user_id': self.user.pk}
            for day in (0, 29, 58, 87, 118):
                with patch('django.core.signing.time.time', return_value=1800000000 + day * 86400):
                    result = self.login(mode) if day == 0 else self.resume()
                    if day == 118:
                        self.assertEqual(result.status_code, 401)
                        continue
                    self.assertEqual(result.status_code, 200)
                    if mode == 'android':
                        self.payload['saved_token'] = result.data['saved_token']
                    else:
                        self.assertNotIn('saved_token', result.data)
                        self.assertIn(f'__Host-portal-saved-{self.user.pk}', result.cookies)

    def test_disabled_and_password_change(self):
        self.payload['saved_token'] = self.login('android').data['saved_token']
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.resume().status_code, 401)
        self.user.is_active = True
        self.user.set_unusable_password()
        self.user.save()
        self.assertEqual(self.resume().status_code, 401)
