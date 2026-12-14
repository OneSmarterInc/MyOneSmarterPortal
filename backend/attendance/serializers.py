from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from .models import Attendance
from django.db import transaction
from .notifications import ManagerOnly, notify
from .attendance_time import current_ist
from .auto_checkout import CHECKOUT_CUTOFF, checkout_time


class AttendanceSerializer(serializers.ModelSerializer):
    expected_check_in = serializers.TimeField(required=False, allow_null=True, write_only=True)
    expected_check_out = serializers.TimeField(required=False, allow_null=True, write_only=True)
    mark_absent = serializers.BooleanField(required=False, write_only=True)

    def validate(self, attrs):
        if self.instance is None:
            for key in ('expected_check_in', 'expected_check_out', 'mark_absent'):
                attrs.pop(key, None)
        return attrs

    class Meta:
        model = Attendance
        fields = '__all__'
        read_only_fields = ['rejected_at']

    def create(self, validated_data):
        # Legacy clients also use server IST; client time/date/status are never
        # authoritative for a new attendance submission.
        now = current_ist()
        if now.time() >= CHECKOUT_CUTOFF:
            raise serializers.ValidationError('Check-in is closed after 9:00 PM IST.')
        validated_data['check_in'] = now.time().replace(microsecond=0)
        if validated_data.get('check_out') is not None:
            validated_data['check_out'] = validated_data['check_in']
        validated_data['status'] = 'Pending'
        with transaction.atomic():
            instance = super().create(validated_data)
            Attendance.objects.filter(pk=instance.pk).update(date=now.date())
            instance.date = now.date()
            return instance

    def update(self, instance, validated_data):
        with transaction.atomic():
            instance = Attendance.objects.select_for_update().get(pk=instance.pk)
            previous = instance.status
            status = validated_data.get('status')
            manual_absence = validated_data.pop('mark_absent', False)
            for field in ('check_in', 'check_out'):
                expected = validated_data.pop('expected_'+field, getattr(instance, field))
                if expected != getattr(instance, field):
                    raise serializers.ValidationError('Attendance changed. Refresh before reviewing.')
            if status in ('Rejected', 'Absent') and 'check_out' not in validated_data:
                request = self.context.get('request')
                if not request or not ManagerOnly().has_permission(request, None):
                    raise PermissionDenied('Manager access required.')
                if not manual_absence or status == 'Rejected':
                    if previous != 'Pending' or not instance.check_in:
                        raise serializers.ValidationError('Only a pending punch can be rejected.')
                    stage = 'Check-out' if instance.check_out else 'Check-in'
                    field = 'check_out' if instance.check_out else 'check_in'
                    rejected = getattr(instance, field)
                    setattr(instance, field, None)
                    instance.status = 'Rejected'
                    now = current_ist()
                    instance.rejected_at = now
                    instance.save(update_fields=[field, 'status', 'rejected_at'])
                    retry = (f'Please {stage.lower().replace("-", " ")} again.'
                             if instance.date == now.date() and now.time() < CHECKOUT_CUTOFF
                             else 'Request an attendance correction.')
                    notify(instance.user_id, f'{stage} rejected',
                           f'Your {stage.lower()} at {rejected:%H:%M} IST on {instance.date} was rejected. {retry}',
                           'dashboard')
                    return instance
            if previous == 'Rejected' and status and 'check_out' not in validated_data:
                raise serializers.ValidationError('A new punch or time correction is required.')
            instance = self.update_record(instance, validated_data)
            if instance.status != previous and instance.status in ['Present', 'Late']:
                stage = 'Check-out' if instance.check_out else 'Check-in'
                notify(instance.user_id, f'{stage} approved',
                       f'Your {stage.lower()} for {instance.date} was approved.', 'dashboard')
            return instance

    def update_record(self, instance, validated_data):
        # Corrections go through the authenticated manager-only times endpoint.
        # Existing clients can still submit checkout, but cannot set its time.
        validated_data.pop('check_in', None)
        if 'check_out' in validated_data:
            submitted = validated_data.pop('check_out')
            validated_data.pop('status', None)
            if submitted is not None and instance.check_out is None and instance.check_in:
                validated_data['rejected_at'] = None
                validated_data['check_out'] = checkout_time(current_ist(), instance)
                validated_data['status'] = 'Pending'
        return super().update(instance, validated_data)
