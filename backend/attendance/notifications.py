from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .letter_auth import LetterAuthentication
from .models import Notification


def notify(user_id, title, message, destination):
    Notification.objects.create(user_id=user_id, title=title, message=message, destination=destination)


@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def inbox(request):
    items = Notification.objects.filter(user=request.user)
    if request.method == 'POST':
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
    return Response({'unread_count': items.filter(read_at__isnull=True).count(), 'results': [
        {'id': n.pk, 'title': n.title, 'message': n.message, 'destination': n.destination,
         'created_at': n.created_at, 'read_at': n.read_at} for n in rows
    ]})


class ManagerMessage(serializers.Serializer):
    recipients = serializers.ListField(child=serializers.IntegerField(min_value=1), allow_empty=False)
    message = serializers.CharField(max_length=1000)


@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
@permission_classes([IsAuthenticated])
def compose(request):
    from django.contrib.auth.models import User

    if not (request.user.is_superuser or getattr(getattr(request.user, 'profile', None), 'role', None) == 'manager'):
        return Response({'detail': 'Manager access required.'}, status=403)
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
    if people.filter(pk__in=ids).count() != len(ids):
        return Response({'detail': 'The recipient list changed. Refresh and select recipients again.'}, status=400)
    sender = request.user.get_full_name() or request.user.username
    Notification.objects.bulk_create([
        Notification(user_id=pk, title=f'Message from {sender}'[:200],
                     message=form.validated_data['message'], destination='announcement')
        for pk in ids
    ])
    return Response({'sent': len(ids)}, status=201)
