from django.contrib.auth.models import User
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import current_ist
from .auto_checkout import CHECKOUT_CUTOFF
from .letter_auth import LetterAuthentication
from .models import Attendance, AttendanceCorrection
from .notifications import ManagerOnly, notify
from .serializers import AttendanceSerializer


class Correction(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    def get_name(self, item):
        return item.user.get_full_name() or item.user.username

    class Meta:
        model = AttendanceCorrection
        fields = ('id', 'name', 'date', 'check_in', 'check_out', 'reason',
                  'original_in', 'original_out', 'status', 'created_at', 'reviewed_at')
        read_only_fields = ('original_in', 'original_out', 'status', 'reviewed_at')
        extra_kwargs = {'check_out': {'required': True}}
        validators = []

    def validate(self, data):
        now = current_ist()
        day, start, end = data['date'], data['check_in'], data['check_out']
        if day > now.date() or (day == now.date() and (end or start) > now.time()):
            raise serializers.ValidationError('Future attendance cannot be requested.')
        if start >= CHECKOUT_CUTOFF or (end and not start < end <= CHECKOUT_CUTOFF):
            raise serializers.ValidationError('Check-out must follow check-in and be by 9 PM IST.')
        if not end and (day < now.date() or now.time() >= CHECKOUT_CUTOFF):
            raise serializers.ValidationError('Enter a check-out for a completed day.')
        return data


def snapshot(row):
    if not row:
        return None, None, None, ''
    return row.pk, row.check_in, row.check_out, row.status


def locked_day(user_id, day):
    User.objects.select_for_update().get(pk=user_id)
    return Attendance.objects.select_for_update().filter(user_id=user_id, date=day).order_by('-id').first()


@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
@transaction.atomic
def requests(request):
    manager = ManagerOnly().has_permission(request, None)
    items = AttendanceCorrection.objects.select_related('user')
    if request.method == 'GET':
        if not manager:
            items = items.filter(user=request.user)
        return Response(Correction(items, many=True).data)
    if manager:
        return Response({'error': 'Only staff can request a correction.'}, status=403)
    form = Correction(data=request.data)
    form.is_valid(raise_exception=True)
    day = form.validated_data['date']
    record = locked_day(request.user.pk, day)
    if items.filter(user=request.user, date=day, status='Pending').exists():
        return Response({'error': 'A request for this date is already pending.'}, status=409)
    pk, start, end, status = snapshot(record)
    if end and not form.validated_data['check_out']:
        return Response({'error': 'Include the existing or corrected check-out.'}, status=400)
    if (start, end) == (form.validated_data['check_in'], form.validated_data['check_out']):
        return Response({'error': 'Enter a changed time.'}, status=400)
    form.save(user=request.user, original_id=pk, original_in=start, original_out=end,
              original_status=status)
    return Response(form.data, status=201)


@api_view(['POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
@transaction.atomic
def review(request, pk):
    item = get_object_or_404(AttendanceCorrection.objects.select_for_update(), pk=pk)
    decision = request.data.get('decision')
    if item.user_id == request.user.pk:
        return Response({'error': 'You cannot review your own request.'}, status=403)
    if decision not in ('Present', 'Late', 'Rejected'):
        return Response({'error': 'Choose an approval or rejection.'}, status=400)
    if item.status != 'Pending':
        return Response({'error': 'This request has already been reviewed.'}, status=409)
    if decision != 'Rejected':
        row = locked_day(item.user_id, item.date)
        if snapshot(row) != (item.original_id, item.original_in, item.original_out, item.original_status):
            return Response({'error': 'Attendance changed. Reject this request and ask for a new one.'}, status=409)
        now = current_ist()
        if not item.check_out and (item.date < now.date() or now.time() >= CHECKOUT_CUTOFF):
            return Response({'error': 'Shift ended. Reject and request both times.'}, status=409)
        if row is None:
            row = Attendance.objects.create(user_id=item.user_id)
            row.date = item.date
        row.check_in, row.check_out, row.status = item.check_in, item.check_out, decision
        row.rejected_at = None
        row.save(update_fields=['date', 'check_in', 'check_out', 'status', 'rejected_at'])
    item.status = 'Rejected' if decision == 'Rejected' else 'Approved'
    item.reviewed_by = request.user
    item.reviewed_at = timezone.now()
    item.save(update_fields=['status', 'reviewed_by', 'reviewed_at'])
    notify(item.user_id, 'Attendance correction ' + item.status.lower(),
           f'Your correction for {item.date} was {item.status.lower()}.', 'dashboard')
    return Response(Correction(item).data)


class ExpectedPunch(serializers.Serializer):
    id = serializers.IntegerField(min_value=1)
    date = serializers.DateField()
    check_in = serializers.TimeField()
    check_out = serializers.TimeField(allow_null=True)


class Batch(serializers.Serializer):
    records = ExpectedPunch(many=True, allow_empty=False, max_length=100)
    status = serializers.ChoiceField(choices=['Present', 'Late'])


@api_view(['POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
@transaction.atomic
def bulk_approve(request):
    form = Batch(data=request.data)
    form.is_valid(raise_exception=True)
    expected = form.validated_data['records']
    rows = list(Attendance.objects.select_for_update().filter(
        pk__in=[r['id'] for r in expected], status='Pending').order_by('pk'))
    if len(rows) != len(expected) or any(
        (row.date, row.check_in, row.check_out) != (r['date'], r['check_in'], r['check_out'])
        for row, r in zip(rows, sorted(expected, key=lambda e: e['id']))
    ):
        return Response({'error': 'Attendance changed. Refresh and select again.'}, status=409)
    for row in rows:
        AttendanceSerializer().update(row, {'status': form.validated_data['status']})
    return Response({'approved': len(rows)})

