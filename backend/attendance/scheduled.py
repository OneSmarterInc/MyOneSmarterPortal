from calendar import monthrange
from datetime import timedelta

from django.contrib.auth.models import User
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .attendance_time import IST
from .letter_auth import LetterAuthentication
from .models import ScheduledAnnouncement
from .notifications import ManagerOnly, dispatch


def audience(owner, group, ids):
    people = User.objects.filter(is_active=True, is_superuser=False,
        profile__role__in=['employee','intern']).exclude(pk=owner.pk).select_related('alert_preferences')
    if group == 'selected':
        return people.filter(pk__in=ids)
    return people if group == 'all' else people.filter(profile__role=group)


class Schedule(serializers.ModelSerializer):
    audience = serializers.ChoiceField(choices=['all','employee','intern','selected'])
    recipients = serializers.ListField(child=serializers.IntegerField(min_value=1))
    message = serializers.CharField(max_length=1000)
    frequency = serializers.ChoiceField(choices=['once','daily','weekly','monthly'])
    next_send = serializers.DateTimeField(default_timezone=IST)

    class Meta:
        model = ScheduledAnnouncement
        fields = ('id','message','frequency','next_send','audience','recipients','revision')
        read_only_fields = ('revision',)

    def validate(self, data):
        if data['next_send'] <= timezone.now():
            raise serializers.ValidationError({'detail':'Choose a future time in IST.'})
        ids = set(data['recipients']) if data['audience'] == 'selected' else set()
        people = audience(self.context['owner'], data['audience'], ids)
        if not people.exists() or (ids and people.count() != len(ids)):
            raise serializers.ValidationError({'detail':'Choose active employees or interns.'})
        data['recipients'] = sorted(ids)
        data['anchor'] = data['next_send'].day
        return data


@api_view(['GET','POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
def manage(request):
    if request.method == 'GET':
        rows = ScheduledAnnouncement.objects.filter(owner=request.user).order_by('next_send')
        return Response(Schedule(rows, many=True).data)
    form = Schedule(data=request.data, context={'owner':request.user})
    form.is_valid(raise_exception=True)
    form.save(owner=request.user)
    return Response(form.data, status=201)


@api_view(['PUT','DELETE'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
@transaction.atomic
def change(request, pk):
    row = get_object_or_404(ScheduledAnnouncement.objects.select_for_update(), owner=request.user, pk=pk)
    if request.data.get('revision') != row.revision:
        return Response({'detail':'Schedule changed. Reload and try again.'}, status=409)
    if request.method == 'DELETE':
        row.delete()
        return Response(status=204)
    form = Schedule(row, data=request.data, context={'owner':request.user})
    form.is_valid(raise_exception=True)
    form.save(revision=row.revision+1)
    return Response(form.data)


def advance(when, frequency, anchor):
    if frequency == 'monthly':
        year, month = when.year + (when.month == 12), when.month % 12 + 1
        return when.replace(year=year, month=month, day=min(anchor, monthrange(year,month)[1]))
    return when + timedelta(days=7 if frequency == 'weekly' else 1)


def run_due():
    now = timezone.now()
    due = ScheduledAnnouncement.objects.filter(next_send__lte=now)
    for pk in list(due.order_by('next_send').values_list('pk', flat=True)[:100]):
        with transaction.atomic():
            row = due.select_for_update().filter(pk=pk).first()
            if not row:
                continue
            owner = row.owner
            if not owner.is_active or not (owner.is_superuser or owner.profile.role == 'manager'):
                row.delete()
                continue
            people = list(audience(owner,row.audience,row.recipients))
            if people:
                dispatch(owner,people,row.message)
            if row.frequency == 'once':
                row.delete()
            else:
                when = row.next_send.astimezone(IST)
                while when <= now:
                    when = advance(when,row.frequency,row.anchor)
                row.next_send = when
                row.revision += 1
                row.save(update_fields=['next_send','revision'])
