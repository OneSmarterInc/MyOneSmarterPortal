from datetime import datetime, timedelta
from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from .alert_options import channel, DEFAULTS
from .attendance_time import IST
from .models import Notification, ScheduledAnnouncement, Announcement
from .notifications import notify
from .scheduled import advance, run_due


class Scheduling(TestCase):
    url = '/notifications/scheduled/'

    def setUp(self):
        self.client = APIClient()
        self.staff = User.objects.create_user('staff')
        self.manager = User.objects.create_user('manager')
        for person, role in ((self.staff,'employee'),(self.manager,'manager')):
            person.profile.role = role
            person.profile.save()
        self.client.force_authenticate(user=self.manager)
        self.payload = dict(message='Team meeting', recipients=[self.staff.pk], audience='selected',
                            next_send=(timezone.now()+timedelta(days=1)).isoformat(), frequency='once')

    def test_once(self):
        self.assertEqual(self.client.post(self.url,self.payload,format='json').status_code,201)
        self.assertFalse(Announcement.objects.exists())
        ScheduledAnnouncement.objects.update(next_send=timezone.now())
        run_due()
        run_due()
        self.assertEqual(Notification.objects.get().user_id,self.staff.pk)
        self.assertFalse(ScheduledAnnouncement.objects.exists())

    def test_edit_and_cancel(self):
        data = self.client.post(self.url,self.payload,format='json').json()
        url = self.url+str(data['id'])+'/'
        data['frequency'] = 'daily'
        self.assertEqual(self.client.put(url,data,format='json').status_code,200)
        self.assertEqual(self.client.delete(url,data,format='json').status_code,409)
        self.assertEqual(self.client.delete(url,{'revision':2},format='json').status_code,204)

    def test_group_recurrence(self):
        self.payload.update(audience='employee',frequency='weekly', recipients=[])
        self.client.post(self.url,self.payload,format='json')
        ScheduledAnnouncement.objects.update(next_send=timezone.now()-timedelta(days=19))
        run_due()
        self.assertEqual(Notification.objects.count(),1)
        self.assertGreater(ScheduledAnnouncement.objects.get().next_send,timezone.now())
        jan = datetime(2027,1,31,0,30,tzinfo=IST)
        feb = advance(jan,'monthly',31)
        self.assertEqual(feb.day,28)
        self.assertEqual(advance(feb,'monthly',31).day,31)

    def test_permissions(self):
        self.payload.update(next_send=timezone.now().isoformat())
        self.assertEqual(self.client.post(self.url,self.payload,format='json').status_code,400)
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(self.client.get(self.url).status_code,403)

    def test_preferences(self):
        self.client.force_authenticate(user=self.staff)
        url = '/notifications/preferences/'
        settings = self.client.get(url).json()
        self.assertEqual(settings,DEFAULTS)
        settings.update(leave=False,quiet=True,sound=False)
        self.assertEqual(self.client.put(url,settings,format='json').status_code,200)
        notify(self.staff.pk,'Leave approved','Test','leave')
        self.assertFalse(Notification.objects.exists())
        self.assertIsNone(channel(settings,datetime(2027,1,1,2)))
        self.assertEqual(channel(settings,datetime(2027,1,1,12)),'portal_vibrate')
