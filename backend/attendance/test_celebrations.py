from datetime import date, datetime
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from .celebrations import daily_alerts, occurrences
from .models import Notification, PushDevice, PushDelivery


@patch('attendance.celebrations.current_ist', return_value=datetime(2026, 12, 13, 9))
class CelebrationsTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.people = []
        for role in ('employee', 'intern', 'manager'):
            user = User.objects.create_user(username=role)
            user.profile.role = role
            user.profile.date_of_birth = date(2001, 12, 13)
            user.profile.joining_date = date(2022, 1, 1)
            user.profile.save()
            PushDevice.objects.create(user=user, token=role, access_version=0)
            self.people.append(user)
        self.staff, self.intern, self.manager = self.people

    def save(self, who, **settings):
        self.client.force_authenticate(user=who)
        self.assertEqual(self.client.post('/celebrations/', settings, format='json').status_code, 200)

    def events(self, who):
        self.client.force_authenticate(user=who)
        return self.client.get('/celebrations/').json()['events']

    def test_privacy_and_multiple(self, clock):
        self.assertEqual(self.client.get('/celebrations/').status_code, 401)
        self.assertEqual(self.events(self.manager), [])
        own = self.events(self.staff)
        self.assertEqual([x['years'] for x in own], [None, 5])
        self.assertNotIn('2001', str(own))
        self.save(self.staff, share_birthday=True)
        self.save(self.intern, share_birthday=True)
        self.assertEqual(len(self.events(self.manager)), 2)
        self.save(self.staff, share_birthday=False, share_anniversary=True)
        self.assertEqual([e['kind'] for e in self.events(self.manager)], ['birthday','anniversary'])
        self.intern.is_active = False
        self.intern.save()
        self.assertEqual(len(self.events(self.manager)), 1)

    def test_company_schedule(self, clock):
        url = '/manager/celebrations/'
        body = dict(title='Festival of lights', theme='diwali', day='2026-12-13', message='Happy Diwali!')
        self.client.force_authenticate(user=self.intern)
        self.assertEqual(self.client.post(url, body).status_code, 403)
        self.client.force_authenticate(user=self.manager)
        for invalid in [dict(day='2026-12-12'), dict(theme='invalid'), dict(theme='eid'), dict(title=' ')]:
            self.assertEqual(self.client.post(url, {**body, **invalid}).status_code, 400)
        response = self.client.post(url, body)
        self.assertEqual(response.status_code, 201)
        item = url + str(response.data['id']) + '/'
        self.assertEqual(len(self.client.get(url).data['events']), 1)
        self.assertEqual(self.events(self.manager), [])
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(self.client.delete(item).status_code, 403)
        self.assertEqual(self.client.put(item, body).status_code, 403)
        feed = '/celebrations/?company=1'
        self.assertTrue(any(e.get('theme') == 'diwali' for e in self.client.get(feed).data['events']))
        self.assertEqual(daily_alerts(), 3)
        self.assertEqual(daily_alerts(), 0)
        self.client.force_authenticate(user=self.manager)
        body['day'] = '2027-01-15'
        self.assertEqual(self.client.put(item, body).status_code, 200)
        self.assertEqual(self.client.get(feed).data['events'], [])
        self.assertEqual(self.client.delete(item).status_code, 204)
        self.assertEqual(self.client.get(url).data['events'], [])

    def test_automatic_brand_scope(self, clock):
        url = '/manager/celebrations/'
        self.client.force_authenticate(user=self.manager)
        body = dict(title='Great work', theme='achievement', day='2026-12-13')
        self.assertEqual(self.client.post(url, body).status_code, 400)
        body['recipient'] = self.staff.pk
        self.assertEqual(self.client.post(url, body).status_code, 201)
        for kind in ('birthday','anniversary','welcome'):
            self.assertEqual(self.client.post(url, dict(body, theme=kind)).status_code, 400)
        for person in self.people:
            self.client.force_authenticate(user=person)
            result = self.client.get('/celebrations/?company=1').json()
            self.assertEqual(result['joined'], '2022-01-01' if person != self.manager else None)
            awards = [e for e in result['events'] if e['kind']=='company']
            self.assertEqual(len(awards), int(person==self.staff))
            if awards:
                self.assertTrue(awards[0]['own'])

    def test_private_alerts(self, clock):
        self.assertEqual(daily_alerts(), 2)
        self.assertFalse(Notification.objects.filter(user=self.manager).exists())

    def test_alerts_once(self, clock):
        self.save(self.intern, share_birthday=True)
        self.save(self.staff, alerts=False)
        clock.return_value = datetime(2026, 12, 13, 8, 59)
        self.assertEqual(daily_alerts(), 0)
        clock.return_value = datetime(2026, 12, 13, 9)
        self.assertEqual(daily_alerts(), 2)
        self.assertEqual(daily_alerts(), 0)
        self.assertEqual(PushDelivery.objects.count(), 2)
        self.assertFalse(Notification.objects.filter(user=self.staff).exists())
        self.assertNotIn('intern', Notification.objects.get(user=self.manager).message)
        clock.return_value = datetime(2026, 12, 14, 9)
        self.assertEqual(daily_alerts(), 0)
        clock.return_value = datetime(2027, 12, 13, 9)
        self.assertEqual(daily_alerts(), 2)

    def test_leap_and_first_year(self, clock):
        p = self.staff.profile
        p.date_of_birth = date(2000, 2, 29)
        p.joining_date = date(2027, 2, 28)
        self.assertEqual(list(occurrences(p, date(2027, 2, 28), 0)),
                         [('birthday', date(2027, 2, 28), None)])
        self.assertEqual(len(list(occurrences(p, date(2028, 2, 27)))), 2)
