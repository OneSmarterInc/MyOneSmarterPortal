from datetime import datetime, time, date
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .auto_checkout import auto_checkout
from .models import (Attendance, CompanySchedule, LeaveRequest, LeaveAllocation, Notification,
                     CelebrationSettings, PushDevice, PushDelivery)
from .reminders import reminders, still_due
from .widget_summary import birthdays, holidays, leave


class AlertsTest(TestCase):
    day = date(2026, 12, 14)

    def setUp(self):
        self.user = User.objects.create_user('staff')
        self.user.profile.role = 'intern'
        self.user.profile.save()
        PushDevice.objects.create(user=self.user, token='test', access_version=0)

    def at(self, h, m):
        return datetime.combine(self.day, time(h, m))

    def punch(self, end=None):
        row = Attendance.objects.create(user=self.user, check_in=time(13), check_out=end)
        Attendance.objects.filter(pk=row.pk).update(date=self.day)
        return row

    def test_check_in_dedupe_and_delivery(self):
        self.assertEqual(reminders(self.at(12, 45)), 1)
        self.assertEqual(reminders(self.at(12, 46)), 0)
        self.assertEqual(PushDelivery.objects.count(), 1)
        self.assertEqual(reminders(self.at(13, 15)), 1)
        note = Notification.objects.first()
        self.assertTrue(still_due(note, self.at(13, 16)))
        self.punch()
        self.assertFalse(still_due(note, self.at(13, 16)))

    def test_action_requires_new_client_and_open_shift(self):
        from unittest.mock import Mock, patch
        from .management.commands.send_push import deliver
        client = APIClient()
        client.force_authenticate(self.user)
        client.post('/notifications/devices/', {'token': 'new-device', 'checkin_action': True}, format='json')
        self.assertEqual(reminders(self.at(12, 45)), 1)
        firebase = Mock()
        with patch('attendance.reminders.current_ist', return_value=self.at(12, 46)):
            deliver(firebase)
            messages = {c.kwargs['token']: c.kwargs for c in firebase.Message.call_args_list}
            self.assertIsNone(messages['new-device']['notification'])
            self.assertEqual(messages['new-device']['data']['action'], 'check_in')
            self.assertNotIn('action', messages['test']['data'])
            self.assertEqual(client.get('/notifications/').data['results'][0]['checkin_day'], str(self.day))
            self.punch()
            self.assertNotIn('checkin_day', client.get('/notifications/').data['results'][0])

    def test_early_end(self):
        CompanySchedule.objects.create(date=self.day, day_type='Half-Day', end_time=time(16))
        self.punch()
        self.assertEqual(reminders(self.at(13, 15)), 0)
        self.assertEqual(reminders(self.at(15, 45)), 1)
        self.assertEqual(reminders(self.at(16, 15)), 1)

    def test_manual(self):
        self.punch(time(17))
        self.assertEqual(reminders(self.at(20, 45)), 0)
        self.assertEqual(auto_checkout(self.at(21, 0)), 0)
        self.assertFalse(Notification.objects.exists())

    def test_auto(self):
        self.punch()
        self.assertEqual(reminders(self.at(20, 45)), 1)
        self.assertEqual(auto_checkout(self.at(21, 0)), 1)
        self.assertEqual(auto_checkout(self.at(21, 1)), 0)
        self.assertEqual(reminders(self.at(21, 15)), 0)
        self.assertEqual(Notification.objects.filter(title='Automatic checkout').count(), 1)

    def test_leave_and_holiday(self):
        LeaveAllocation.objects.create(user=self.user, leave_type='Leave', total_days=4)
        LeaveRequest.objects.create(user=self.user, start_date=self.day, end_date=self.day, status='Approved')
        self.assertEqual(reminders(self.at(12, 45)), 0)
        self.assertEqual(float(leave(self.user)[0].split()[0]), 3)
        LeaveRequest.objects.all().delete()
        CompanySchedule.objects.create(date=self.day, day_type='Holiday', description='Rest')
        self.assertEqual(reminders(self.at(12, 45)), 0)
        self.assertIn('Rest', holidays(self.day)[0])

    def test_private_widgets(self):
        other = User.objects.create_user('hidden')
        other.profile.role = 'employee'
        other.profile.date_of_birth = date(2000, 12, 14)
        other.profile.save()
        self.assertNotIn('hidden', str(birthdays(self.user, self.day)))
        CelebrationSettings.objects.create(user=other, share_birthday=True)
        self.assertIn('hidden', str(birthdays(self.user, self.day)))
        client = APIClient()
        self.assertEqual(client.get('/attendance/summary/').status_code, 401)
        client.force_authenticate(user=self.user)
        self.assertEqual(client.get('/attendance/summary/').status_code, 200)
