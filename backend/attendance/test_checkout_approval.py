from datetime import time, datetime, timezone
from unittest.mock import patch
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Attendance


class CheckoutApprovalTests(TestCase):
    def setUp(self):
        clock = patch('attendance.attendance_time.timezone.now', return_value=datetime(2026,10,28,12,30,tzinfo=timezone.utc))
        clock.start(); self.addCleanup(clock.stop)
        self.client = APIClient()
        self.user = User.objects.create_user('employee')
        self.record = Attendance.objects.create(user=self.user, check_in=time(9), status='Present')
        self.url = f'/attendance/{self.record.pk}/'

    def patch(self, data):
        response = self.client.patch(self.url, data, format='json')
        self.assertEqual(response.status_code, 200)
        self.record.refresh_from_db()
        return response

    def test_checkout_after_approved_checkin_requires_review(self):
        self.patch({'check_out': '18:00:00'})
        self.assertEqual(self.record.status, 'Pending')
        self.assertEqual(self.record.check_out, time(18))
        self.assertEqual(self.client.get(self.url).data['status'], 'Pending')
        self.patch({'status': 'Present'})
        self.assertEqual(self.record.status, 'Present')

    def test_late_checkin_checkout_can_be_approved_as_late(self):
        self.record.status = 'Late'
        self.record.save()
        self.patch({'check_out': '18:00:00'})
        self.assertEqual(self.record.status, 'Pending')
        self.patch({'status': 'Late'})
        self.assertEqual(self.record.status, 'Late')

    def test_client_cannot_autoapprove_new_checkout_in_same_request(self):
        self.patch({'check_out': '18:00:00', 'status': 'Present'})
        self.assertEqual(self.record.status, 'Pending')
        manager = User.objects.create_user('reviewer')
        manager.profile.role = 'manager'
        manager.profile.save()
        self.client.force_authenticate(user=manager)
        self.patch({'status': 'Rejected'})
        self.assertEqual(self.record.status, 'Rejected')
        self.assertEqual(self.record.check_in, time(9))
        self.assertIsNone(self.record.check_out)

    def test_legacy_checkout_cannot_change_time_or_approve_a_request(self):
        self.patch({'check_out': '18:00:00'})
        self.patch({'check_out': '18:00:00', 'status': 'Present'})
        self.assertEqual(self.record.status, 'Pending')
        self.patch({'status': 'Present'})
        self.patch({'check_out': '18:30:00', 'status': 'Present'})
        self.assertEqual(self.record.status, 'Present')
        self.assertEqual(self.record.check_out, time(18))

    def test_pending_checkin_remains_pending_on_checkout(self):
        self.record.status = 'Pending'
        self.record.save()
        self.patch({'check_out': '18:00:00'})
        self.assertEqual(self.record.status, 'Pending')

    def test_created_record_with_checkout_requires_review(self):
        response = self.client.post('/attendance/', {'user': self.user.pk, 'check_in': '09:00:00', 'check_out': '18:00:00', 'status': 'Present'}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['status'], 'Pending')

    def test_checkin_approval_and_unrelated_edits_unchanged(self):
        self.patch({'status': 'Late'})
        self.assertEqual(self.record.status, 'Late')
        self.patch({'check_in': '09:30:00'})
        self.assertEqual(self.record.status, 'Late')
        self.assertEqual(self.record.check_in, time(9))

class PunchRetryTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.employee = User.objects.create_user('worker')
        self.manager = User.objects.create_user('boss')
        self.manager.profile.role = 'manager'
        self.manager.profile.save()
        self.clock = patch('attendance.attendance_time.timezone.now',
                           return_value=datetime(2026,12,14,8,0,tzinfo=timezone.utc))
        self.now = self.clock.start()
        self.addCleanup(self.clock.stop)
        self.row = self.punch('check_in')
        self.url = f"/attendance/{self.row['id']}/"

    def punch(self, action):
        self.client.force_authenticate(user=self.employee)
        result = self.client.post('/attendance/punch/', {'action':action}, format='json')
        self.assertEqual(result.status_code,200,result.data)
        return result.data['record']

    def review(self, **fields):
        self.client.force_authenticate(user=self.manager)
        return self.client.patch(self.url,{'status':'Rejected',**fields}, format='json')

    def test_checkin_retry(self):
        self.assertEqual(self.review().status_code,200)
        row = Attendance.objects.get()
        self.assertIsNone(row.check_in)
        self.assertEqual(row.status,'Rejected')
        self.assertEqual(self.client.get('/attendance/').data,[])
        self.assertEqual(self.client.get('/attendance/?include_rejected=1').data[0]['status'],'Rejected')
        self.now.return_value = self.now.return_value.replace(minute=12)
        retry = self.punch('check_in')
        self.assertEqual(retry['check_in'],'13:42:00')
        self.assertEqual(retry['status'],'Pending')
        self.assertEqual(retry['id'],row.pk)
        self.assertEqual(self.review(expected_check_in='13:30:00').status_code,400)
        self.assertEqual(Attendance.objects.count(),1)

    def test_checkout_retry_and_stale_review(self):
        self.punch('check_out')
        self.assertEqual(self.review(expected_check_out=None).status_code,400)
        self.assertEqual(self.review().status_code,200)
        self.assertEqual(self.review().status_code,400)
        self.assertEqual(Attendance.objects.get().check_in,time(13,30))
        self.assertIsNone(Attendance.objects.get().check_out)
        self.now.return_value = self.now.return_value.replace(hour=12)
        retry = self.punch('check_out')
        self.assertEqual(retry['check_out'],'17:30:00')
        self.assertEqual(retry['check_in'],'13:30:00')
        self.assertEqual(retry['status'],'Pending')

    def test_rejected_checkout_still_closes_at_cutoff(self):
        from .auto_checkout import auto_checkout
        self.punch('check_out')
        self.assertEqual(self.review().status_code,200)
        self.now.return_value = self.now.return_value.replace(hour=16)
        self.assertEqual(auto_checkout(),1)
        self.assertEqual(Attendance.objects.get().check_out,time(21))

    def test_reject_auto_checkout_does_not_reopen_review(self):
        from .auto_checkout import auto_checkout
        self.now.return_value = self.now.return_value.replace(hour=16)
        self.assertEqual(auto_checkout(),1)
        self.assertEqual(self.review().status_code,200)
        self.assertEqual(auto_checkout(),0)
        self.assertEqual(Attendance.objects.get().status,'Rejected')

    def test_actual_absence_and_permissions(self):
        self.assertEqual(self.client.patch(self.url,{'status':'Rejected'},format='json').status_code,403)
        self.assertEqual(self.review(status='Absent',mark_absent=True).status_code,200)
        self.assertEqual(Attendance.objects.get().status,'Absent')
