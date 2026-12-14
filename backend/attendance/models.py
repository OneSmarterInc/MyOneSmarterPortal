from django.conf import settings
from django.db import models, transaction, IntegrityError
import re
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver

class UserProfile(models.Model):
    ROLE_CHOICES = (
        ('student', 'Student'),
        ('manager', 'Manager'),
        ('employee', 'Employee'),
        ('intern', 'Intern'),
    )
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='student')
    access_version = models.PositiveIntegerField(default=0)
    is_first_login = models.BooleanField(default=True)
    
    # Personal Info Fields
    phone = models.CharField(max_length=20, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    profile_photo = models.ImageField(upload_to='profiles/', blank=True, null=True)
    
    # Employee Data
    employee_id = models.CharField(max_length=60, blank=True, default='', db_index=True, editable=False)
    designation = models.CharField(max_length=120, blank=True, default='')
    tags = models.JSONField(default=list, blank=True)
    joining_date = models.DateField(null=True, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(
            fields=['employee_id'], condition=models.Q(role__in=['employee', 'intern']) & ~models.Q(employee_id=''),
            name='unique_team_employee_id',
        )]

    def save(self, *args, **kwargs):
        from django.db import router
        from .employee_ids import assign_id
        database = kwargs.get('using') or router.db_for_write(type(self), instance=self)
        with transaction.atomic(using=database):
            old = type(self).objects.using(database).select_for_update().filter(pk=self.pk).first() if self.pk else None
            fields = kwargs.get('update_fields')
            if fields is not None and not fields:
                return
            role = old.role if old and fields is not None and 'role' not in fields else self.role
            previous = old.employee_id if old else ''
            self.employee_id = previous
            if role in ('employee', 'intern') and (not previous or re.fullmatch(r'[EI]-[A-HJ-NP-Z2-9]{6}', previous)):
                if old and fields is not None and 'joining_date' not in fields:
                    self.joining_date = old.joining_date
                self.employee_id = assign_id(self, database) or previous
            if fields is not None:
                kwargs['update_fields'] = set(fields) | {'employee_id'}
            return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user.username} ({self.role})"

class CelebrationSettings(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='celebrations')
    share_birthday = models.BooleanField(default=False)
    share_anniversary = models.BooleanField(default=False)
    alerts = models.BooleanField(default=True)


class CompanyCelebration(models.Model):
    THEMES = ('general', 'birthday', 'christmas', 'halloween', 'diwali', 'holi',
              'new-year', 'independence', 'republic', 'navratri',
              'anniversary', 'achievement', 'welcome', 'gratitude')
    recipient = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE,
                                  related_name='personal_celebrations')
    theme = models.CharField(max_length=24, choices=[(key, key) for key in THEMES])
    title = models.CharField(max_length=90)
    message = models.CharField(max_length=400, blank=True)
    day = models.DateField(db_index=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)

    class Meta:
        ordering = ['day', 'pk']


class CelebrationRun(models.Model):
    day = models.DateField(primary_key=True)


class EmployeeIDSequence(models.Model):
    joining_date = models.DateField(unique=True)
    next_number = models.PositiveIntegerField(default=1)


@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.create(user=instance)


class AlertPreferences(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='alert_preferences')
    options = models.JSONField(default=dict)


class ScheduledAnnouncement(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    audience = models.CharField(max_length=12)
    recipients = models.JSONField(default=list)
    message = models.TextField()
    next_send = models.DateTimeField(db_index=True)
    frequency = models.CharField(max_length=10)
    anchor = models.PositiveSmallIntegerField()
    revision = models.PositiveIntegerField(default=1)


class Announcement(models.Model):
    title = models.CharField(max_length=200)
    message = models.TextField()
    sent_at = models.DateTimeField()
    recipients = models.JSONField(default=list)
    recalled_at = models.DateTimeField(null=True)
    recalled_by = models.CharField(max_length=301, blank=True)


class Notification(models.Model):
    category = models.CharField(max_length=24, blank=True)
    attendance_key = models.CharField(max_length=96, null=True, unique=True)
    announcement = models.ForeignKey(Announcement, null=True, on_delete=models.CASCADE)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='portal_notifications')
    title = models.CharField(max_length=200)
    message = models.TextField()
    destination = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-id']
        indexes = [models.Index(fields=['user', 'read_at'], name='notification_user_read')]


class Attendance(models.Model):
    STATUS_CHOICES = [
        ('Pending', 'Pending Approval'),
        ('Present', 'Present'),
        ('Absent', 'Absent'),
        ('Rejected', 'Rejected'),
        ('Late', 'Late'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE)
    date = models.DateField(auto_now_add=True)
    check_in = models.TimeField(null=True, blank=True)
    check_out = models.TimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Pending')
    rejected_at = models.DateTimeField(null=True)

    def __str__(self):
        return f"{self.user.username} - {self.date} ({self.status})"


class AttendanceCorrection(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    date = models.DateField()
    original_id = models.PositiveBigIntegerField(null=True)
    original_in = models.TimeField(null=True)
    original_out = models.TimeField(null=True)
    original_status = models.CharField(max_length=20, blank=True)
    check_in = models.TimeField()
    check_out = models.TimeField(null=True)
    reason = models.CharField(max_length=500)
    status = models.CharField(max_length=16, default='Pending')
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name='+')
    reviewed_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ['-id']
        constraints = [
            models.UniqueConstraint(fields=['user', 'date'], condition=models.Q(status='Pending'),
                                    name='unique_pending_correction')
        ]


class SMTPSettings(models.Model):
    sender_name = models.CharField(max_length=255, default='OneSmarter Support')
    sender_email = models.EmailField(default='support@onesmarter.com')
    reply_to_email = models.EmailField(blank=True, null=True)
    security_protocol = models.CharField(max_length=10, choices=[('TLS', 'TLS'), ('SSL', 'SSL'), ('None', 'None')], default='TLS')
    smtp_host = models.CharField(max_length=255, default='smtp.ionos.com')
    smtp_port = models.IntegerField(default=587)
    smtp_username = models.CharField(max_length=255, blank=True, null=True)
    smtp_password = models.CharField(max_length=255, blank=True, null=True)

    def __str__(self):
        return "Global SMTP Configuration"


class CompanySchedule(models.Model):
    TYPE_CHOICES = (
        ('Holiday', 'Holiday'),
        ('Half-Day', 'Half-Day'),
        ('Working', 'Working Day'),
    )
    date = models.DateField(unique=True)
    day_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default='Working')
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    description = models.CharField(max_length=255, blank=True, null=True)

    def __str__(self):
        return f"{self.date} - {self.day_type}"

class CalendarAnnouncement(models.Model):
    date = models.DateField(db_index=True)
    day_type = models.CharField(max_length=20)
    description = models.CharField(max_length=255, blank=True, default='')
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']


class LeaveRequest(models.Model):
    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Approved', 'Approved'),
        ('Rejected', 'Rejected'),
    ]
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    # Updated to allow any custom leave type assigned by the manager
    request_type = models.CharField(max_length=100, default='Leave') 
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Pending')
    applied_on = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} - {self.request_type} - {self.start_date} to {self.end_date} ({self.status})"
# Add this model at the very bottom of your models.py file
class LeaveAllocation(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='leave_allocations')
    leave_type = models.CharField(max_length=100) # e.g., 'Sick Leave', 'Hospitalization Leave'
    total_days = models.DecimalField(max_digits=6, decimal_places=1, default=0)
    allocated_on = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} - {self.leave_type} ({self.total_days} days)"


class RecommendationRequest(models.Model):
    document_type = models.CharField(max_length=30, default='recommendation', choices=[('recommendation', 'Letter of Recommendation'), ('attendance', 'Attendance Consideration Letter')])
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name='recommendation_requests')
    purpose = models.CharField(max_length=500)
    notes = models.TextField(blank=True, default='')
    status = models.CharField(max_length=20, default='Pending')
    draft = models.JSONField(default=dict)
    pdf = models.BinaryField(null=True, editable=False)
    revision = models.PositiveIntegerField(default=0)
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='reviewed_recommendations')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    sent_at = models.DateTimeField(null=True)
    sent_to = models.EmailField(blank=True, default='')
    rejection_reason = models.CharField(max_length=500, blank=True, default='')

    class Meta:
        ordering = ['-created_at', '-id']


class LeaveType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    days = models.DecimalField(max_digits=6, decimal_places=1)
    description = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['name', 'id']

class AndroidInstallation(models.Model):
    installation = models.UUIDField(primary_key=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='android_installations')
    code = models.PositiveIntegerField()
    version = models.CharField(max_length=32)
    last_seen = models.DateTimeField(auto_now=True)


class PushDevice(models.Model):
    checkin_action = models.BooleanField(default=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    token = models.CharField(max_length=512, unique=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)
    # A null version identifies clients using the original data-only protocol.
    access_version = models.PositiveIntegerField(null=True)


class PushDelivery(models.Model):
    notification = models.ForeignKey(Notification, on_delete=models.CASCADE)
    device = models.ForeignKey(PushDevice, on_delete=models.CASCADE)
    attempts = models.PositiveSmallIntegerField(default=0)
    retry_at = models.DateTimeField(db_index=True)
