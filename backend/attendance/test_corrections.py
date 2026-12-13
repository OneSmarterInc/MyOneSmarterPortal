from datetime import time, timedelta

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from .attendance_time import current_ist
from .models import Attendance, Notification


class CorrectionTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('staff')
        self.manager = User.objects.create_user('boss')
        self.manager.profile.role = 'manager'
        self.manager.profile.save()
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.url = '/attendance/corrections/'
        self.day = current_ist().date() - timedelta(days=1)
        self.payload = dict(date=str(self.day), check_in='09:20', check_out='18:00', reason='Missed punch')

    def submit(self):
        result = self.client.post(self.url, self.payload, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        return self.url + str(result.data['id']) + '/'

    def test_missing_day_permissions_and_review(self):
        review = self.submit()
        self.assertEqual(self.client.post(self.url, self.payload, format='json').status_code, 409)
        self.assertFalse(Attendance.objects.exists())
        self.client.force_authenticate(User.objects.create_user('other'))
        self.assertEqual(self.client.get(self.url).data, [])
        self.assertEqual(self.client.post(review, {'decision': 'Present'}).status_code, 403)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.post(review, {'decision': 'Late'}).status_code, 200)
        self.assertEqual(self.client.post(review, {'decision': 'Late'}).status_code, 409)
        record = Attendance.objects.get()
        self.assertEqual((record.date, record.check_in, record.check_out, record.status),
                         (self.day, time(9, 20), time(18), 'Late'))
        self.assertEqual(Notification.objects.get().user_id, self.user.id)

    def test_stale_and_rejection(self):
        review = self.submit()
        row = Attendance.objects.create(user=self.user, check_in=time(9))
        Attendance.objects.filter(pk=row.pk).update(date=self.day)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.post(review, {'decision': 'Present'}).status_code, 409)
        self.assertEqual(self.client.post(review, {'decision': 'Rejected'}).status_code, 200)
        row.refresh_from_db()
        self.assertIsNone(row.check_out)
        self.client.force_authenticate(self.user)
        review = self.submit()
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.post(review, {'decision': 'Present'}).status_code, 200)
        row.refresh_from_db()
        self.assertEqual(row.check_out, time(18))

    def test_invalid_times(self):
        for end in ['08:00', '21:01', None]:
            data = dict(self.payload, check_out=end)
            self.assertEqual(self.client.post(self.url, data, format='json').status_code, 400)

    def test_bulk_atomicity(self):
        url = '/attendance/bulk-approve/'
        rows = [Attendance.objects.create(user=self.user, check_in=time(9)) for _ in range(2)]
        data = dict(status='Present', records=[dict(id=r.pk, date=str(r.date), check_in='09:00',
                                                    check_out=None) for r in rows])
        self.assertEqual(self.client.post(url, data, format='json').status_code, 403)
        self.client.force_authenticate(self.manager)
        data['records'][1]['check_out'] = '18:00'
        self.assertEqual(self.client.post(url, data, format='json').status_code, 409)
        self.assertEqual(Attendance.objects.filter(status='Pending').count(), 2)
        data['records'][1]['check_out'] = None
        self.assertEqual(self.client.post(url, data, format='json').data, {'approved': 2})
        self.assertEqual(Notification.objects.count(), 2)

    def test_read_all(self):
        Notification.objects.bulk_create([Notification(user=self.user, title='notice') for _ in range(105)])
        Notification.objects.create(user=self.manager, title='other')
        self.assertEqual(self.client.post('/notifications/', {'all': True}, format='json').data['unread_count'], 0)
        self.assertEqual(Notification.objects.get(read_at__isnull=True).user, self.manager)

