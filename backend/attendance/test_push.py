from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from .letter_auth import issue_letter_token
from .models import PushDevice
from .notifications import notify


class PushTests(TestCase):
    def setUp(self):
        self.employee = User.objects.create_user(username="push_employee")
        self.other = User.objects.create_user(username="push_other")
        self.device = {"token": "test-installation:token"}

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {issue_letter_token(user)}")
        return client

    def test_registration_requires_login_and_only_owner_can_remove(self):
        self.assertEqual(APIClient().post("/push-devices/", self.device, format="json").status_code, 401)
        employee = self.client_for(self.employee)
        self.assertEqual(employee.post("/push-devices/", self.device, format="json").status_code, 204)
        self.assertEqual(self.client_for(self.other).delete("/push-devices/", self.device, format="json").status_code, 204)
        self.assertTrue(PushDevice.objects.filter(user=self.employee).exists())
        self.assertEqual(employee.delete("/push-devices/", self.device, format="json").status_code, 204)
        self.assertFalse(PushDevice.objects.exists())

    def test_notification_sends_after_commit_to_intended_user(self):
        with patch.dict("os.environ", PORTAL_FCM_PROJECT_ID="fixture"), patch("attendance.push.deliver") as deliver:
            with self.captureOnCommitCallbacks(execute=True):
                notify(self.employee.pk, "Leave approved", "Your request was approved.", "leave")
                deliver.assert_not_called()
            project, key, title, body, user_id = deliver.call_args.args
            self.assertEqual((project, title, body, user_id), (
                "fixture", "Leave approved", "Your request was approved.", self.employee.pk,
            ))
            self.assertTrue(key.startswith("decision-"))
