from datetime import date, time
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient
from .letter_auth import issue_letter_token
from .models import Attendance, LeaveRequest, Notification, LeaveAllocation
from .attendance_time import current_ist


class NotificationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('owner')
        self.other = User.objects.create_user('other')
        self.client = APIClient()
        self.manager = User.objects.create_user('manager')
        self.manager.profile.role = 'manager'
        self.manager.profile.save()
        self.user.profile.role = 'employee'
        self.user.profile.save()

    def test_inbox_requires_auth_and_read_is_scoped_to_owner(self):
        mine = Notification.objects.create(user=self.user, title='Approved', message='Your request', destination='leave')
        other = Notification.objects.create(user=self.other, title='Private', message='Other request', destination='leave')
        self.assertEqual(self.client.get('/notifications/').status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer '+issue_letter_token(self.user))
        data = self.client.get('/notifications/?user_id='+str(self.other.pk)).data
        self.assertEqual([n['id'] for n in data['results']], [mine.pk])
        self.assertEqual(data['unread_count'], 1)
        self.client.post('/notifications/', {'ids': [mine.pk, other.pk]}, format='json')
        mine.refresh_from_db(); other.refresh_from_db()
        self.assertIsNotNone(mine.read_at)
        self.assertIsNone(other.read_at)
        self.assertEqual(self.client.get('/notifications/').data['unread_count'], 0)

    def test_checkin_and_checkout_have_separate_decisions_no_repeat_notifications(self):
        item = Attendance.objects.create(user=self.user, check_in=time(13), status='Pending')
        url = f'/attendance/{item.pk}/'
        for _ in range(2):
            self.assertEqual(self.client.patch(url, {'status':'Present'}, format='json').status_code, 200)
        self.assertEqual(list(Notification.objects.values_list('title', flat=True)), ['Check-in approved'])
        self.client.patch(url, {'check_out':'21:00:00', 'status':'Present'}, format='json')
        self.assertEqual(Notification.objects.count(), 1)
        self.client.force_authenticate(user=self.manager)
        self.client.patch(url, {'status':'Rejected'}, format='json')
        self.assertEqual(Notification.objects.first().title, 'Check-out rejected')
        self.client.patch(url, {'check_out':'20:00:00'}, format='json')
        self.client.patch(url, {'status':'Present'}, format='json')
        self.assertEqual(Notification.objects.first().title, 'Check-out approved')

    def test_checkin_rejection_and_leave_wfh_decisions(self):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer '+issue_letter_token(self.manager))
        item = Attendance.objects.create(user=self.user, check_in=time(13), status='Pending')
        self.client.patch(f'/attendance/{item.pk}/', {'status':'Absent'}, format='json')
        self.assertEqual(Notification.objects.first().title, 'Check-in rejected')
        for kind, destination in [('Annual Leave','leave'),('WFH','wfh')]:
            leave = LeaveRequest.objects.create(user=self.user, request_type=kind, start_date=date(2026,1,1), end_date=date(2026,1,2), reason='Test')
            for decision in ['Approved','Rejected']:
                count = Notification.objects.count()
                for _ in range(2):
                    self.client.patch(f'/leaves/{leave.pk}/', {'status':decision}, format='json')
                self.assertEqual(Notification.objects.count(), count+1)
                n = Notification.objects.first()
                self.assertEqual(n.destination,destination)
                self.assertEqual(n.user_id,self.user.pk)
                self.assertIn(decision.lower(),n.title)

    def test_unread_not_hidden_by_newer_read_history(self):
        old = Notification.objects.create(user=self.user,title='Unread',message='Old request',destination='leave')
        from django.utils import timezone
        Notification.objects.bulk_create([Notification(user=self.user,title='Read',message='Done',destination='leave',read_at=timezone.now()) for _ in range(105)])
        self.client.credentials(HTTP_AUTHORIZATION='Bearer '+issue_letter_token(self.user))
        data = self.client.get('/notifications/').data
        self.assertEqual(len(data['results']),100)
        self.assertEqual(data['results'][0]['id'],old.pk)
        self.assertEqual(data['unread_count'],1)

    def test_preapproved_wfh_assignment_notifies_recipient(self):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer '+issue_letter_token(self.manager))
        LeaveAllocation.objects.create(user=self.user, leave_type='Work From Home', total_days=1)
        response = self.client.post('/leaves/', {'user_id':self.user.pk, 'request_type':'Work From Home',
            'start_date':str(current_ist().date()), 'end_date':str(current_ist().date()), 'reason':'Assigned by manager', 'status':'Approved'}, format='json')
        self.assertEqual(response.status_code,201)
        self.assertEqual(Notification.objects.get(user=self.user).destination,'wfh')

    def test_manager_message_delivery_and_access(self):
        self.other.profile.role = 'intern'
        self.other.profile.save()
        url = '/notifications/compose/'
        payload = {'recipients': [self.user.pk, self.other.pk, self.user.pk], 'message': '  Come to the lab. '}
        self.assertEqual(self.client.get(url).status_code, 401)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.post(url, payload, format='json').status_code, 403)
        self.client.force_authenticate(self.manager)
        self.assertEqual({p['id'] for p in self.client.get(url).data}, {self.user.pk, self.other.pk})
        self.assertEqual(self.client.post(url, payload, format='json').data, {'sent': 2})
        for person in [self.user, self.other]:
            self.client.force_authenticate(person)
            row, = self.client.get('/notifications/').data['results']
            self.assertEqual(row['message'], 'Come to the lab.')
            self.assertEqual(row['title'], 'Message from manager')
            self.assertIsNone(row['read_at'])

    def test_invalid_broadcast_never_partially_sends(self):
        self.client.force_authenticate(self.manager)
        for ids, message in [([], 'Hi'), ([self.user.pk], '  '), ([self.user.pk, self.manager.pk], 'Hi')]:
            result = self.client.post('/notifications/compose/', {'recipients': ids, 'message': message}, format='json')
            self.assertEqual(result.status_code, 400)
        self.assertFalse(Notification.objects.exists())

    def test_recall_only_removes_selected_send_and_keeps_private_history(self):
        self.other.profile.role = 'intern'
        self.other.profile.save()
        self.client.force_authenticate(self.manager)
        payload = {'recipients': [self.user.pk, self.other.pk], 'message': 'Meeting'}
        for _ in range(2):
            self.client.post('/notifications/compose/', payload, format='json')
        history = '/notifications/history/'
        latest, older = self.client.get(history).data['results']
        url = f"{history}{older['id']}/recall/"
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(history).status_code, 403)
        self.assertEqual(self.client.post(url).status_code, 403)
        Notification.objects.filter(user=self.user).update(read_at=current_ist())
        self.client.force_authenticate(self.manager)
        for _ in range(2):
            self.assertEqual(self.client.post(url).status_code, 200)
        rows = self.client.get(history).data['results']
        self.assertIsNone(rows[0]['recalled_at'])
        self.assertEqual(rows[1]['recalled_by'], 'manager')
        self.assertEqual(rows[1]['message'], 'Meeting')
        for person in [self.user, self.other]:
            self.client.force_authenticate(person)
            self.assertEqual(len(self.client.get('/notifications/').data['results']), 1)
            self.assertEqual(Notification.objects.get(user=person).announcement_id, latest['id'])

    def test_legacy_announcement_history(self):
        from importlib import import_module
        from django.apps import apps
        for person in [self.user, self.other, self.user]:
            Notification.objects.create(user=person, title='Message from manager', message='Meeting', destination='announcement')
        decision = Notification.objects.create(user=self.user, title='Approved', message='OK', destination='leave')
        import_module('attendance.migrations.0022_announcement_history').archive_existing(apps, None)
        self.client.force_authenticate(self.manager)
        latest, older = self.client.get('/notifications/history/').data['results']
        self.assertEqual(len(older['recipients']), 2)
        self.client.post(f"/notifications/history/{older['id']}/recall/")
        self.assertTrue(Notification.objects.filter(pk=decision.pk).exists())
        self.assertEqual(Notification.objects.filter(destination='announcement').count(), 1)

    def test_android_delivery_and_recall(self):
        from unittest.mock import Mock
        from .models import PushDelivery
        from .management.commands.send_push import deliver
        url = '/notifications/devices/'
        token = {'token': 'example-device-token-for-tests'}
        self.assertEqual(self.client.post(url, token, format='json').status_code, 401)
        self.client.force_authenticate(self.user)
        for _ in range(2):
            self.assertEqual(self.client.post(url, token, format='json').status_code, 204)
        self.client.force_authenticate(self.manager)
        payload = {'recipients': [self.user.pk], 'message': 'Private message'}
        self.client.post('/notifications/compose/', payload, format='json')
        job = PushDelivery.objects.get()
        self.client.post(f'/notifications/history/{job.notification.announcement_id}/recall/')
        self.assertFalse(PushDelivery.objects.exists())
        self.client.post('/notifications/compose/', payload, format='json')
        # An in-portal read before the next minute must not cancel the device alert.
        self.client.force_authenticate(self.user)
        note = Notification.objects.get(user=self.user)
        self.client.post('/notifications/', {'ids': [note.pk]}, format='json')
        note.refresh_from_db()
        self.assertIsNotNone(note.read_at)
        firebase = Mock()
        report = Mock()
        deliver(firebase, report)
        deliver(firebase, report)
        firebase.send.assert_called_once()
        report.assert_called_once()
        self.assertIn('accepted by Firebase', report.call_args.args[0])
        self.assertEqual(firebase.Message.call_args.kwargs['token'], token['token'])
        firebase.Notification.assert_called_once_with(title=None, body=payload['message'])
        self.assertEqual(note.title, 'Message from manager')

        from .management.commands.send_push import preview
        self.assertEqual(preview('Please come to the lab.'), 'Please come to the lab.')
        long_preview = preview('📢' * 1000)
        self.assertLessEqual(len(long_preview.encode('utf-8')), 2800)
        self.assertTrue(long_preview.endswith('…'))
        self.assertFalse(PushDelivery.objects.exists())

    def test_android_account_switch_logout_and_delivery_retry(self):
        from unittest.mock import Mock
        from .models import PushDelivery, PushDevice
        from .notifications import notify
        from .management.commands.send_push import deliver
        url = '/notifications/devices/'
        token = {'token': 'another-android-device-token'}
        self.client.force_authenticate(self.user)
        self.client.post(url, token, format='json')
        notify(self.user.pk, 'Decision', 'Private details', 'leave')
        firebase = Mock()
        firebase.UnregisteredError = KeyError
        firebase.send.side_effect = TimeoutError()
        deliver(firebase)
        self.assertEqual(PushDelivery.objects.get().attempts, 1)
        self.client.force_authenticate(self.other)
        self.client.post(url, token, format='json')
        self.assertFalse(PushDelivery.objects.exists())
        self.client.delete(url, token, format='json')
        self.assertFalse(PushDevice.objects.exists())
