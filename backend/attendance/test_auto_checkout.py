from datetime import datetime, time, timedelta
from io import StringIO
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .attendance_time import IST
from .auto_checkout import auto_checkout
from .letter_auth import issue_letter_token
from .models import Attendance


class AutoCheckoutTests(TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 12, 21, tzinfo=IST)
        self.user = User.objects.create_user('auto-checkout-employee')
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + issue_letter_token(self.user))

    def record(self, **overrides):
        values = dict(user=self.user, check_in=time(13), status='Present')
        values.update(overrides)
        record = Attendance.objects.create(**values)
        Attendance.objects.filter(pk=record.pk).update(date=self.now.date())
        record.refresh_from_db()
        return record

    def test_cutoff_and_repeated_runs_preserve_approval(self):
        record = self.record()
        self.assertEqual(auto_checkout(self.now - timedelta(seconds=1)), 0)
        record.refresh_from_db()
        self.assertIsNone(record.check_out)
        self.assertEqual(auto_checkout(self.now), 1)
        record.refresh_from_db()
        self.assertEqual(record.check_out, time(21))
        self.assertEqual(record.status, 'Pending')
        record.status = 'Present'
        record.save(update_fields=['status'])
        self.assertEqual(auto_checkout(self.now + timedelta(hours=1)), 0)
        record.refresh_from_db()
        self.assertEqual(record.status, 'Present')

    def test_preserves_existing_checkouts_invalid_and_historical_records(self):
        earlier = self.record(check_out=time(18, 30))
        corrected = self.record(check_out=time(22))
        absent = self.record(status='Absent')
        missing = self.record(check_in=None)
        later = self.record(check_in=time(22))
        old = self.record()
        Attendance.objects.filter(pk=old.pk).update(date=self.now.date() - timedelta(days=1))
        future = self.record()
        Attendance.objects.filter(pk=future.pk).update(date=self.now.date() + timedelta(days=1))
        self.assertEqual(auto_checkout(self.now + timedelta(hours=2)), 0)
        for record in (earlier, corrected, absent, missing, later, old, future):
            expected = record.check_out
            record.refresh_from_db()
            self.assertEqual(record.check_out, expected)

    def test_command_uses_ist_not_server_timezone(self):
        for status in ('Pending', 'Present', 'Late'):
            self.record(status=status)
        output = StringIO()
        # 15:31 UTC is 21:01 IST.
        with patch('attendance.attendance_time.timezone.now', return_value=datetime.fromisoformat('2026-12-12T15:31:00+00:00')):
            call_command('auto_checkout', stdout=output)
        self.assertIn('3 attendance record(s)', output.getvalue())
        self.assertEqual(Attendance.objects.filter(check_out=time(21), status='Pending').count(), 3)

    def test_manual_checkout_after_cutoff_is_capped_and_retry_preserves_approval(self):
        record = self.record()
        with patch('attendance.attendance_time.timezone.now', return_value=self.now + timedelta(minutes=5)):
            response = self.client.post('/attendance/punch/', {'action': 'check_out'}, format='json')
            self.assertEqual(response.status_code, 200)
            record.refresh_from_db()
            self.assertEqual(record.check_out, time(21))
            record.status = 'Late'
            record.save(update_fields=['status'])
            self.client.post('/attendance/punch/', {'action': 'check_out'}, format='json')
        record.refresh_from_db()
        self.assertEqual(record.status, 'Late')

    def test_early_manual_checkout_is_preserved(self):
        record = self.record()
        with patch('attendance.attendance_time.timezone.now', return_value=self.now - timedelta(minutes=30)):
            self.assertEqual(self.client.post('/attendance/punch/', {'action': 'check_out'}, format='json').status_code, 200)
        self.assertEqual(auto_checkout(self.now), 0)
        record.refresh_from_db()
        self.assertEqual(record.check_out, time(20, 30))

    def test_new_checkins_are_closed_at_cutoff_on_both_endpoints(self):
        with patch('attendance.attendance_time.timezone.now', return_value=self.now):
            self.assertEqual(self.client.post('/attendance/punch/', {'action': 'check_in'}, format='json').status_code, 400)
            self.assertEqual(self.client.post('/attendance/', {'user': self.user.pk}, format='json').status_code, 400)
        self.assertFalse(Attendance.objects.exists())

    def test_legacy_checkout_also_uses_cutoff(self):
        record = self.record()
        with patch('attendance.attendance_time.timezone.now', return_value=self.now + timedelta(minutes=5)):
            response = self.client.patch(f'/attendance/{record.pk}/', {'check_out': '23:00:00'}, format='json')
        self.assertEqual(response.status_code, 200)
        record.refresh_from_db()
        self.assertEqual(record.check_out, time(21))
        self.assertEqual(record.status, 'Pending')
