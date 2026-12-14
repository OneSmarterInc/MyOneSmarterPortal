from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .letter_auth import LetterAuthentication
from .models import Notification, Announcement
from .alert_options import options
from .push import enqueue, send_after_commit
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.permissions import BasePermission
from rest_framework.pagination import PageNumberPagination


class ManagerOnly(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_superuser or getattr(getattr(request.user, 'profile', None), 'role', None) == 'manager'


@transaction.atomic
def notify(user_id, title, message, destination):
    category = {'wfh': 'wfh', 'leave': 'leave', 'recommendations': 'documents'}.get(destination, 'attendance')
    if title.startswith('Attendance correction'):
        category = 'corrections'
    if not options(user_id).get(category, True):
        return
    item = Notification.objects.create(category=category, user_id=user_id, title=title, message=message, destination=destination)
    enqueue([item])
    send_after_commit(f"decision-{item.pk}", title, message, user_id)


@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def inbox(request):
    items = Notification.objects.filter(user=request.user)
    if request.method == 'POST':
        if request.data.get('all') is True:
            items.filter(read_at__isnull=True).update(read_at=timezone.now())
            return Response({'unread_count': items.filter(read_at__isnull=True).count()})
        class ReadInput(serializers.Serializer):
            ids = serializers.ListField(child=serializers.IntegerField(min_value=1), max_length=100)
        form = ReadInput(data=request.data)
        form.is_valid(raise_exception=True)
        items.filter(pk__in=form.validated_data['ids'], read_at__isnull=True).update(read_at=timezone.now())
        return Response({'unread_count': items.filter(read_at__isnull=True).count()})
    # Unread decisions stay accessible even if there are many older read items.
    rows = list(items.filter(read_at__isnull=True)[:100])
    if len(rows) < 100:
        rows += list(items.filter(read_at__isnull=False)[:100-len(rows)])
    from .reminders import current_ist, eligible
    now = current_ist()
    prefix = f'{now.date()}:{request.user.pk}:in-'
    latest = max((n.pk for n in rows if (n.attendance_key or '').startswith(prefix)), default=None)
    if latest and (now.hour >= 21 or not eligible(now.date(), 'in-before').filter(user=request.user).exists()):
        latest = None
    return Response({'unread_count': items.filter(read_at__isnull=True).count(), 'results': [
        {'id': n.pk, 'title': n.title, 'message': n.message, 'destination': n.destination,
         'created_at': n.created_at, 'read_at': n.read_at,
         **({'checkin_day': str(now.date())} if n.pk == latest else {})} for n in rows
    ]})


class ManagerMessage(serializers.Serializer):
    recipients = serializers.ListField(child=serializers.IntegerField(min_value=1), allow_empty=False)
    message = serializers.CharField(max_length=1000)


@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
@transaction.atomic
def compose(request):
    from django.contrib.auth.models import User

    people = User.objects.filter(is_active=True, is_superuser=False,
                                 profile__role__in=['employee', 'intern']).exclude(pk=request.user.pk)
    if request.method == 'GET':
        return Response([
            {'id': person.pk, 'name': person.get_full_name() or person.username,
             'role': person.profile.role, 'code': person.profile.employee_id or person.username}
            for person in people.select_related('profile').order_by('first_name', 'last_name', 'username')
        ])

    form = ManagerMessage(data=request.data)
    form.is_valid(raise_exception=True)
    ids = set(form.validated_data['recipients'])
    recipients = list(people.filter(pk__in=ids).select_related("alert_preferences").order_by('username'))
    if len(recipients) != len(ids):
        return Response({'detail': 'The recipient list changed. Refresh and select recipients again.'}, status=400)
    return Response({'sent': dispatch(request.user, recipients, form.validated_data['message'])}, status=201)


def dispatch(owner, recipients, message):
    recipients = [p for p in recipients if getattr(getattr(p, 'alert_preferences', None),
                                                   'options', {}).get('announcements', True)]
    ids = {p.pk for p in recipients}
    sender = owner.get_full_name() or owner.username
    announcement = Announcement.objects.create(
        title=f'Message from {sender}'[:200], message=message,
        sent_at=timezone.now(), recipients=[p.get_full_name() or p.username for p in recipients])
    notifications = Notification.objects.bulk_create([
        Notification(user_id=pk, title=announcement.title, announcement=announcement,
                     message=message, category='announcements', destination='announcement')
        for pk in ids
    ])
    enqueue(notifications)
    for item in notifications:
        send_after_commit(f"decision-{item.pk}", item.title, item.message, item.user_id)
    return len(ids)



@api_view(['GET'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
def history(request):
    pages = PageNumberPagination()
    pages.page_size = 20
    rows = Announcement.objects.order_by('-sent_at', '-pk').values()
    return pages.get_paginated_response(pages.paginate_queryset(rows, request))


@api_view(['POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated, ManagerOnly])
@transaction.atomic
def recall(request, pk):
    item = get_object_or_404(Announcement.objects.select_for_update(), pk=pk)
    if item.recalled_at is None:
        item.notification_set.all().delete()
        item.recalled_at = timezone.now()
        item.recalled_by = request.user.get_full_name() or request.user.username
        item.save(update_fields=['recalled_at', 'recalled_by'])
    return Response({'recalled_at': item.recalled_at, 'recalled_by': item.recalled_by})
