from datetime import time
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from .attendance_time import current_ist
from .models import AndroidInstallation, Attendance, LeaveRequest


class WorkforceTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.manager = self.person('boss', 'manager')
        self.staff = self.person('staff', 'employee')
        self.intern = self.person('intern', 'intern')
        self.day = current_ist().date()

    def person(self, name, role):
        user = User.objects.create_user(name)
        user.profile.role = role
        user.profile.save()
        return user

    def test_manager_access(self):
        for url in ['/manager/workforce/', '/manager/app-versions/']:
            self.client = APIClient()
            self.assertEqual(self.client.get(url).status_code, 401)
            for person in (self.staff, self.intern):
                self.client.force_authenticate(person)
                self.assertEqual(self.client.get(url).status_code, 403)

    def test_live(self):
        self.person('old', 'employee')
        User.objects.filter(username='old').update(is_active=False)
        self.client.force_authenticate(self.manager)
        def read():
            return {r['name']: r for r in self.client.get('/manager/workforce/').data['rows']}
        self.assertEqual(set(read()), {'staff', 'intern'})
        self.assertEqual(read()['staff']['state'], 'No check-in')
        for user, kind in [(self.staff, 'WFH'), (self.intern, 'Leave')]:
            LeaveRequest.objects.create(user=user, request_type=kind, status='Approved',
                                        start_date=self.day, end_date=self.day, reason='private')
        rec = Attendance.objects.create(user=self.staff, check_in=time(9))
        Attendance.objects.filter(pk=rec.pk).update(date=self.day)
        rows = read()
        self.assertTrue(rows['staff']['remote'])
        self.assertEqual(rows['staff']['state'], 'Checked in')
        self.assertEqual(rows['intern']['state'], 'On leave')
        self.assertNotIn('private', str(rows))
        Attendance.objects.filter(pk=rec.pk).update(check_out=time(18))
        self.assertEqual(read()['staff']['state'], 'Checked out')
        self.client.force_authenticate(self.intern)
        self.assertIsNone(self.client.get('/attendance/today/').data['start'])

    def test_reporting(self):
        url = '/android/installation/'
        payload = dict(installation=str(uuid4()), code=6, version='1.5')
        self.assertEqual(self.client.post(url, payload).status_code, 401)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.post(url, dict(payload, code=-1)).status_code, 400)
        self.assertEqual(self.client.post(url, payload).status_code, 204)
        self.client.post(url, dict(payload, code=7, version='1.6'))
        self.assertEqual(AndroidInstallation.objects.get().code, 7)
        self.client.force_authenticate(self.manager)
        with TemporaryDirectory() as root, self.settings(MEDIA_ROOT=root):
            self.assertIsNone(self.client.get('/android/release/').data['latest'])
            path = Path(root) / 'android-updates/latest.json'
            path.parent.mkdir()
            path.write_text('{"versionCode":7,"versionName":"1.6"}')
            data = self.client.get('/manager/app-versions/').data
            self.assertEqual(data['latest']['code'], 7)
            self.assertNotIn(payload['installation'], str(data))
            self.assertEqual(sum(r['device'] is None for r in data['rows']), 2)
            self.assertEqual(next(r for r in data['rows'] if r['device'])['name'], 'staff')
