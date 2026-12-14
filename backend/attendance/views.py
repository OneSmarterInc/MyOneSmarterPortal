from .push import publish_calendar_announcement
from django.shortcuts import get_object_or_404
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.db.models import OuterRef, Subquery, Q
import re
from .attendance_time import current_ist
import string
import random
import smtplib
from rest_framework import viewsets, status, serializers
from django.utils import timezone
from rest_framework.decorators import api_view, authentication_classes
from rest_framework.response import Response
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from .letter_auth import issue_letter_token, LetterAuthentication
from .notifications import notify
from .alert_options import options as alert_options
from django.core.mail import send_mail, get_connection, EmailMessage
from django.conf import settings
from .models import Attendance, UserProfile, SMTPSettings, CompanySchedule, CalendarAnnouncement, LeaveRequest, LeaveAllocation
from .serializers import AttendanceSerializer


class EmployeeDetailsSerializer(serializers.Serializer):
    designation = serializers.CharField(max_length=120, allow_blank=True, required=False)
    tags = serializers.ListField(
        child=serializers.CharField(max_length=40, allow_blank=False),
        max_length=20, required=False,
    )

    def validate_tags(self, values):
        seen = set()
        result = []
        for value in values:
            if value.casefold() not in seen:
                seen.add(value.casefold())
                result.append(value)
        return result


def employee_details(data):
    details = EmployeeDetailsSerializer(data=data)
    details.is_valid(raise_exception=True)
    return details.validated_data


def validated_birth_date(value):
    value = serializers.DateField(allow_null=True).run_validation(value or None)
    if value and value > timezone.localdate():
        raise serializers.ValidationError({'date_of_birth': 'Birthday cannot be in the future.'})
    return value


@api_view(['GET', 'POST'])
def smtp_settings_view(request):
    settings_obj, created = SMTPSettings.objects.get_or_create(id=1)
    
    if request.method == 'GET':
        return Response({
            'sender_name': settings_obj.sender_name,
            'sender_email': settings_obj.sender_email,
            'reply_to_email': settings_obj.reply_to_email,
            'security_protocol': settings_obj.security_protocol,
            'smtp_host': settings_obj.smtp_host,
            'smtp_port': settings_obj.smtp_port,
            'smtp_username': settings_obj.smtp_username,
        }, status=status.HTTP_200_OK)
        
    if request.method == 'POST':
        settings_obj.sender_name = request.data.get('sender_name', settings_obj.sender_name)
        settings_obj.sender_email = request.data.get('sender_email', settings_obj.sender_email)
        settings_obj.reply_to_email = request.data.get('reply_to_email', settings_obj.reply_to_email)
        settings_obj.security_protocol = request.data.get('security_protocol', settings_obj.security_protocol)
        settings_obj.smtp_host = request.data.get('smtp_host', settings_obj.smtp_host)
        settings_obj.smtp_port = request.data.get('smtp_port', settings_obj.smtp_port)
        settings_obj.smtp_username = request.data.get('smtp_username', settings_obj.smtp_username)
        
        new_pass = request.data.get('smtp_password')
        if new_pass:
            settings_obj.smtp_password = new_pass
            
        settings_obj.save()
        return Response({'message': 'Configuration saved successfully!'}, status=status.HTTP_200_OK)

@api_view(['POST'])
@authentication_classes([LetterAuthentication])
def register_user(request):
    username = request.data.get('username')
    password = request.data.get('password')
    email = request.data.get('email', '')
    role = request.data.get('role', 'student')
    if role == 'manager' and not is_manager(request.user):
        return Response({'error': 'Only managers can create manager accounts.'}, status=403)

    if not username or not password:
        return Response({'error': 'Username and password are required'}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(username=username).exists():
        return Response({'error': 'Username already exists'}, status=status.HTTP_400_BAD_REQUEST)

    joining_date = serializers.DateField(allow_null=True).run_validation(request.data.get('joining_date') or None)
    first_name = serializers.CharField(max_length=150, allow_blank=True).run_validation(request.data.get('first_name', ''))
    last_name = serializers.CharField(max_length=150, allow_blank=True).run_validation(request.data.get('last_name', ''))
    user = User.objects.create_user(username=username, password=password, email=email, first_name=first_name, last_name=last_name)
    profile, created = UserProfile.objects.get_or_create(user=user)
    profile.role = role
    profile.joining_date = joining_date
    profile.save()

    return Response({'message': 'User registered successfully!', 'role': role, 'employee_id': profile.employee_id}, status=status.HTTP_201_CREATED)

@api_view(['POST'])
@authentication_classes([LetterAuthentication])
def manager_create_user(request):
    if not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    details = employee_details(request.data)
    username = request.data.get('username')
    email = request.data.get('email')
    role = request.data.get('role', 'intern')
    joining_date = serializers.DateField(allow_null=True).run_validation(request.data.get('joining_date') or None)
    first_name = serializers.CharField(max_length=150, allow_blank=True).run_validation(request.data.get('first_name', ''))
    last_name = serializers.CharField(max_length=150, allow_blank=True).run_validation(request.data.get('last_name', ''))
    date_of_birth = validated_birth_date(request.data.get('date_of_birth'))

    if not username or not email:
        return Response({'error': 'Username and email are required.'}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(username=username).exists():
        return Response({'error': 'Username already exists.'}, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(email=email).exists():
        return Response({'error': 'Email already registered.'}, status=status.HTTP_400_BAD_REQUEST)

    # Generate an 8-character random password
    temp_password = ''.join(random.choices(string.ascii_letters + string.digits, k=8))

    # Create the User
    user = User.objects.create_user(username=username, email=email, password=temp_password, first_name=first_name, last_name=last_name)
    
    # Safely fetch or create the profile and save Employee ID
    profile, created = UserProfile.objects.get_or_create(user=user)
    profile.role = role
    profile.date_of_birth = date_of_birth
    profile.designation = details.get('designation', '')
    profile.tags = details.get('tags', [])
    if joining_date:
        profile.joining_date = joining_date
    profile.save()
    employee_id = profile.employee_id

    # Professional HTML Email Template
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; padding: 40px 20px; }}
            .card {{ max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06); border: 1px solid #e2e8f0; }}
            .header {{ background: linear-gradient(to right, #dc2626, #ef4444); padding: 40px 30px; text-align: center; }}
            .header h1 {{ color: #ffffff; margin: 0; font-size: 32px; font-weight: 900; letter-spacing: -1px; }}
            .header p {{ color: #fecaca; font-size: 11px; text-transform: uppercase; letter-spacing: 3px; margin-top: 8px; font-weight: bold; }}
            .body {{ padding: 40px 30px; }}
            .welcome-badge {{ display: inline-block; background-color: #f1f5f9; color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: bold; padding: 6px 12px; border-radius: 20px; margin-bottom: 20px; }}
            .greeting {{ color: #0f172a; margin: 0 0 15px 0; font-size: 26px; font-weight: 800; tracking: tight; }}
            .message {{ color: #475569; font-size: 16px; line-height: 1.6; margin-bottom: 30px; }}
            .credentials-box {{ background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #dc2626; border-radius: 8px; padding: 25px; margin-bottom: 35px; }}
            .credential-row {{ margin: 0 0 15px 0; color: #64748b; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: bold; }}
            .credential-row:last-child {{ margin-bottom: 0; }}
            .credential-value {{ display: block; color: #0f172a; font-family: 'Courier New', Courier, monospace; font-size: 20px; font-weight: bold; margin-top: 5px; text-transform: none; letter-spacing: 0; }}
            .btn {{ display: block; width: 100%; text-align: center; background-color: #0f172a; color: #ffffff; padding: 16px 0; text-decoration: none; border-radius: 10px; font-weight: bold; text-transform: uppercase; letter-spacing: 1.5px; font-size: 14px; transition: background-color 0.3s; }}
            .footer {{ background-color: #f8fafc; padding: 25px; text-align: center; border-top: 1px solid #e2e8f0; }}
            .footer p {{ color: #94a3b8; font-size: 12px; margin: 0; }}
        </style>
    </head>
    <body>
        <div class="card">
            <div class="header">
                <h1>MyOnesmarter</h1>
                <p>Employee Portal</p>
            </div>
            <div class="body">
                <span class="welcome-badge">Welcome Aboard</span>
                <h2 class="greeting">Hello, {username}!</h2>
                <p class="message">
                    You have been successfully registered on the MyOnesmarter Employee Portal. 
                    Your account has been configured with the role of <strong>{role.capitalize()}</strong>.
                </p>
                <div class="credentials-box">
                    <div class="credential-row">
                        Employee ID
                        <span class="credential-value">{employee_id or 'N/A'}</span>
                    </div>
                    <div class="credential-row">
                        Portal Username
                        <span class="credential-value">{username}</span>
                    </div>
                    <div class="credential-row">
                        Temporary Password
                        <span class="credential-value" style="background-color: #e2e8f0; display: inline-block; padding: 4px 10px; border-radius: 6px;">{temp_password}</span>
                    </div>
                </div>
                <a href="https://my-one-smarter-portal.vercel.app/" class="btn">Login to Portal</a>
            </div>
            <div class="footer">
                <p>This is an automated system notification. Please do not reply to this email.</p>
                <p style="margin-top: 8px;">&copy; 2026 MyOnesmarter. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
    """

    # Plain text fallback
    plain_message = f"Welcome to MyOnesmarter Employee Portal!\n\nEmployee ID: {employee_id or 'N/A'}\nUsername: {username}\nPassword: {temp_password}\nRole: {role.capitalize()}\n\nPlease log in and change your password."

    try:
        smtp_config = SMTPSettings.objects.first()
        
        if smtp_config:
            # Dynamically build the connection from the database settings
            use_tls = (smtp_config.security_protocol == 'TLS')
            use_ssl = (smtp_config.security_protocol == 'SSL')
            
            connection = get_connection(
                host=smtp_config.smtp_host,
                port=smtp_config.smtp_port,
                username=smtp_config.smtp_username,
                password=smtp_config.smtp_password,
                use_tls=use_tls,
                use_ssl=use_ssl,
                timeout=30
            )
            from_email = smtp_config.sender_email
        else:
            connection = None
            from_email = settings.EMAIL_HOST_USER

        delivered = send_mail(
            subject='Welcome to MyOnesmarter - Your Portal Credentials',
            message=plain_message,  
            from_email=from_email,
            recipient_list=[email],
            fail_silently=False,
            html_message=html_content,
            connection=connection
        )
        if delivered != 1:
            raise RuntimeError('Email backend did not confirm delivery')
    except Exception as e:
        print("Email sending failed:", e)
        authentication_error = isinstance(e, smtplib.SMTPAuthenticationError) or getattr(e, 'smtp_code', None) in (530, 535)
        reason = ('The mail server requires valid authentication. Open Email settings and save the sending mailbox username and password.'
                  if authentication_error else 'Check the mail server, sender and credentials in Email settings before trying again.')
        return Response({'message': f'Account created for {user.get_full_name().strip() or username}, but the welcome email was not sent. {reason} Do not create this account again.',
                         'email_sent': False, 'temporary_password': temp_password, 'employee_id': employee_id}, status=status.HTTP_201_CREATED)

    return Response({'message': f'Account successfully created for {username}. Credentials emailed.', 'email_sent': True, 'employee_id': employee_id}, status=status.HTTP_201_CREATED)

@api_view(['POST'])
def login_user(request):
    username = request.data.get('username')
    password = request.data.get('password')
    if not isinstance(username, str) or not isinstance(password, str) or not username.strip() or not password:
        return Response({'error': 'Enter your username and password.'}, status=status.HTTP_400_BAD_REQUEST)
    # Prefer the exact account. Only normalize when there is one unambiguous match.
    account = User.objects.filter(username=username).first()
    if account is None:
        account = User.objects.filter(username=username.strip()).first()
    if account is None:
        matches = list(User.objects.filter(username__iexact=username.strip())[:2])
        account = matches[0] if len(matches) == 1 else None
    user = authenticate(username=account.username if account else username, password=password)
    
    if user is not None:
        from .saved_login import remember
        return remember(request, user, login_response(user))

    return Response({'error': 'Invalid username or password'}, status=status.HTTP_400_BAD_REQUEST)


def login_response(user):
    if user.is_superuser:
        role = 'manager'
        is_first_login = False
    else:
        profile = user.profile if hasattr(user, 'profile') else None
        role = profile.role if profile else 'student'
        is_first_login = profile.is_first_login if profile else False

    return Response({
        'message': 'Login successful',
        'user_id': user.id,
        'letter_token': issue_letter_token(user),
        'username': user.username,
        'first_name': user.first_name, 'last_name': user.last_name,
        'full_name': user.get_full_name().strip(),
        'needs_name': not (user.first_name.strip() and user.last_name.strip()),
        'role': role,
        'is_first_login': is_first_login
    }, status=status.HTTP_200_OK)

@api_view(['POST'])
def change_password(request):
    username = request.data.get('username')
    old_password = request.data.get('old_password')
    new_password = request.data.get('new_password')

    user = authenticate(username=username, password=old_password)
    if user is not None:
        user.set_password(new_password)
        user.save()
        if hasattr(user, 'profile'):
            user.profile.is_first_login = False
            user.profile.save()
        return Response({'message': 'Password updated successfully!', 'letter_token': issue_letter_token(user)}, status=status.HTTP_200_OK)
    return Response({'error': 'Invalid current password.'}, status=status.HTTP_400_BAD_REQUEST)

def is_manager(user):
    return user.is_authenticated and (user.is_superuser or getattr(getattr(user, 'profile', None), 'role', None) == 'manager')


def visible_tags(request, user, profile):
    viewer = request.user
    can_view = viewer.is_authenticated and (
        viewer.pk == user.pk or viewer.is_superuser
        or getattr(getattr(viewer, 'profile', None), 'role', None) == 'manager'
    )
    return profile.tags if profile and can_view else []


@api_view(['GET'])
@authentication_classes([LetterAuthentication])
def get_all_users(request):
    queryset = User.objects.all() if is_manager(request.user) and request.query_params.get('include_inactive') == 'true' else User.objects.filter(is_active=True)
    users = list(queryset.select_related('profile').order_by('-date_joined'))
    from .monthly_attendance import summaries
    attendance_summary = summaries(users if is_manager(request.user) else [u for u in users if u.pk == request.user.pk])
    data = []
    for u in users:
        profile = u.profile if hasattr(u, 'profile') else None
        role = profile.role if profile else 'student'
        joining_date = profile.joining_date if profile else None
        photo_url = request.build_absolute_uri(profile.profile_photo.url) if profile and profile.profile_photo else None
        
        data.append({
            'id': u.id,
            'is_active': u.is_active,
            'username': u.username,
            'first_name': u.first_name, 'last_name': u.last_name, 'full_name': u.get_full_name().strip(),
            'email': u.email,
            'role': role,
            'employee_id': profile.employee_id if profile else '',
            'joining_date': joining_date,
            'date_of_birth': profile.date_of_birth if profile and (is_manager(request.user) or request.user.pk == u.pk) else None,
            'monthly_attendance': attendance_summary.get(u.pk),
            'designation': profile.designation if profile else '',
            'tags': visible_tags(request, u, profile),
            'profile_photo': photo_url
        })
    return Response(data, status=status.HTTP_200_OK, headers={'Cache-Control': 'private, no-store'})

@api_view(['PUT', 'DELETE'])
@authentication_classes([LetterAuthentication])
def manage_user(request, pk):
    if not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    try:
        user = User.objects.get(pk=pk)
    except User.DoesNotExist:
        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        if user.pk == request.user.pk or is_manager(user):
            return Response({'error': 'Manager accounts cannot be deleted here.'}, status=403)
        try:
            user.delete()
        except ProtectedError:
            user.is_active = False
            user.save(update_fields=['is_active'])
            return Response({'message': 'Removed from the team. Login disabled; document records retained for verification.'})
        return Response({'message': 'User deleted successfully'}, status=status.HTTP_200_OK)
    
    if request.method == 'PUT':
        if 'username' in request.data and request.data['username'] != user.username:
            return Response({'error': 'Only the account owner can change their username from their profile.'}, status=status.HTTP_403_FORBIDDEN)
        if 'employee_id' in request.data and request.data['employee_id'] != user.profile.employee_id:
            return Response({'error': 'Employee IDs are assigned automatically and cannot be edited.'}, status=status.HTTP_400_BAD_REQUEST)
        if user.is_superuser and not request.user.is_superuser and request.data.get('reset_password'):
            return Response({'error': 'Only a superuser can reset another superuser’s password.'}, status=403)
        details = employee_details(request.data)
        reset_password = request.data.get('reset_password') is True
        new_password = request.data.get('password')
        if reset_password and (not isinstance(new_password, str) or len(new_password) < 8 or not new_password.strip()):
            return Response({'error': 'Enter a temporary password with at least 8 characters.'}, status=status.HTTP_400_BAD_REQUEST)
        birth_date = validated_birth_date(request.data['date_of_birth']) if 'date_of_birth' in request.data else None
        user.email = request.data.get('email', user.email)
        
        # Profile edits (including autofilled passwords) never reset credentials.
        if reset_password:
            user.set_password(new_password)
            if hasattr(user, 'profile'):
                user.profile.is_first_login = True

        user.save()

        if hasattr(user, 'profile'):
            role = request.data.get('role')
            if role:
                user.profile.role = role
                
            joining_date = request.data.get('joining_date')
            if joining_date is not None:
                user.profile.joining_date = joining_date if joining_date != '' else None
                
            for field, value in details.items():
                setattr(user.profile, field, value)
            if 'date_of_birth' in request.data:
                user.profile.date_of_birth = birth_date
            user.profile.save()

        return Response({'message': 'Password reset successful. Employee must change it at next login.' if reset_password else 'User updated successfully', 'password_reset': reset_password, **({'letter_token': issue_letter_token(user)} if reset_password and user.pk == request.user.pk else {})}, status=status.HTTP_200_OK)
    
@api_view(['GET', 'PUT'])
@authentication_classes([LetterAuthentication])
def employee_profile(request, user_id):
    try:
        user = User.objects.get(id=user_id)
        profile, created = UserProfile.objects.get_or_create(user=user)
    except User.DoesNotExist:
        return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        photo_url = request.build_absolute_uri(profile.profile_photo.url) if profile.profile_photo else None
        return Response({
            'username': user.username,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'full_name': user.get_full_name().strip(),
            'email': user.email,
            'phone': profile.phone,
            'address': profile.address,
            'joining_date': profile.joining_date,
            'employee_id': profile.employee_id,
            'date_of_birth': profile.date_of_birth,
            'designation': profile.designation,
            'tags': visible_tags(request, user, profile),
            'profile_photo': photo_url
        }, status=status.HTTP_200_OK, headers={'Cache-Control': 'private, no-store'})

    if request.method == 'PUT':
        if 'employee_id' in request.data and request.data['employee_id'] != profile.employee_id:
            return Response({'error': 'Employee IDs are assigned automatically and cannot be edited.'}, status=status.HTTP_400_BAD_REQUEST)
        if 'username' in request.data:
            if profile.role not in ('employee', 'intern'):
                return Response({'error': 'Only employees and interns can change their own username.'}, status=status.HTTP_403_FORBIDDEN)
            if request.user.is_authenticated and request.user.pk != user.pk:
                return Response({'error': 'You can only change your own username.'}, status=status.HTTP_403_FORBIDDEN)
            password = request.data.get('current_password')
            if not user.is_active or not isinstance(password, str) or not user.check_password(password):
                return Response({'error': 'Enter your correct current password to change your username.'}, status=status.HTTP_403_FORBIDDEN)
            username = request.data.get('username')
            if not isinstance(username, str):
                return Response({'error': 'Enter a valid username.'}, status=status.HTTP_400_BAD_REQUEST)
            username = username.strip()
            try:
                User._meta.get_field('username').clean(username, user)
            except DjangoValidationError:
                return Response({'error': 'Use 1–150 characters: letters, numbers, or @ . + - _.'}, status=status.HTTP_400_BAD_REQUEST)
            if User.objects.filter(username__iexact=username).exclude(pk=user.pk).exists():
                return Response({'error': 'This username is already in use.'}, status=status.HTTP_400_BAD_REQUEST)
            try:
                with transaction.atomic():
                    user.username = username
                    user.save(update_fields=['username'])
            except IntegrityError:
                return Response({'error': 'This username is already in use.'}, status=status.HTTP_400_BAD_REQUEST)
            return Response({'message': 'Username updated successfully.', 'username': user.username}, status=status.HTTP_200_OK)
        birth_date = validated_birth_date(request.data['date_of_birth']) if 'date_of_birth' in request.data else profile.date_of_birth
        for field in ('first_name', 'last_name'):
            if field in request.data:
                value = serializers.CharField(max_length=150, allow_blank=False).run_validation(request.data[field])
                setattr(user, field, value)
        
        new_email = request.data.get('email')
        if new_email:
            user.email = new_email
            
        user.save()

        profile.phone = request.data.get('phone', profile.phone)
        profile.address = request.data.get('address', profile.address)
        profile.date_of_birth = birth_date
        
        if 'profile_photo' in request.FILES:
            profile.profile_photo = request.FILES['profile_photo']
            
        profile.save()
        return Response({'message': 'Profile updated successfully!'}, status=status.HTTP_200_OK)

@api_view(['GET'])
def get_schedules(request):
    schedules = CompanySchedule.objects.all()
    data = []
    for s in schedules:
        data.append({
            'id': s.id,
            'date': str(s.date),
            'day_type': s.day_type,
            'start_time': str(s.start_time) if s.start_time else None,
            'end_time': str(s.end_time) if s.end_time else None,
            'description': s.description
        })
    return Response(data, status=status.HTTP_200_OK)

@api_view(['GET'])
@authentication_classes([LetterAuthentication])
def calendar_announcements(request):
    if request.user.is_authenticated and not alert_options(request.user.pk).get('holidays', True):
        return Response([])
    events = CalendarAnnouncement.objects.filter(date__gte=timezone.localdate()).order_by('-id')[:200]
    return Response([{
        'id': event.id, 'date': str(event.date), 'day_type': event.day_type,
        'description': event.description,
        'start_time': str(event.start_time) if event.start_time else None,
        'end_time': str(event.end_time) if event.end_time else None
    } for event in events])


@api_view(['GET'])
@authentication_classes([LetterAuthentication])
def upcoming_calendar(request):
    if not request.user.is_authenticated:
        return Response({'error': 'Please sign in again.'}, status=401)
    today = current_ist().date()
    events = [{
        'id': f'holiday-{day.pk}', 'kind': 'holiday',
        'start_date': str(day.date), 'end_date': str(day.date),
        'title': day.description or 'Company holiday',
    } for day in CompanySchedule.objects.filter(date__gte=today, day_type='Holiday')]
    leaves = LeaveRequest.objects.filter(status='Approved', end_date__gte=today).select_related('user')
    manager = is_manager(request.user)
    if not manager:
        leaves = leaves.filter(user=request.user)
    for leave in leaves:
        if leave.request_type.strip().lower() in ('wfh', 'work from home'):
            continue
        events.append({
            'id': f'leave-{leave.pk}', 'kind': 'leave',
            'start_date': str(leave.start_date), 'end_date': str(leave.end_date),
            'title': leave.request_type,
            'employee_name': (leave.user.get_full_name().strip() or leave.user.username) if manager else '',
        })
    events.sort(key=lambda event: (event['start_date'], event['end_date'], event['id']))
    return Response(events, headers={'Cache-Control': 'private, no-store'})


@api_view(['POST'])
@authentication_classes([LetterAuthentication])
def save_schedule(request):
    if not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    date = request.data.get('date')
    day_type = request.data.get('day_type')
    start_time = request.data.get('start_time') or None
    end_time = request.data.get('end_time') or None
    description = request.data.get('description', '')

    previous = CompanySchedule.objects.filter(date=date).first()
    old_type = previous.day_type if previous else 'Working'
    old_description = previous.description if previous else ''
    old_start = str(previous.start_time) if previous and previous.start_time else ''
    old_end = str(previous.end_time) if previous and previous.end_time else ''
    schedule, created = CompanySchedule.objects.update_or_create(
        date=date,
        defaults={
            'day_type': day_type,
            'start_time': start_time,
            'end_time': end_time,
            'description': description
        }
    )
    if old_type in ('Holiday', 'Half-Day') and day_type not in ('Holiday', 'Half-Day'):
        publish_calendar_announcement(date=schedule.date, day_type='Cancelled', description=old_description or old_type)
    elif day_type in ('Holiday', 'Half-Day') and (
        old_type != day_type or (old_description or '') != (description or '')
        or old_start != (start_time or '') or old_end != (end_time or '')
    ):
        publish_calendar_announcement(date=schedule.date, day_type=day_type,
            description=description or '', start_time=schedule.start_time, end_time=schedule.end_time)
    return Response({'message': 'Schedule saved successfully!'}, status=status.HTTP_200_OK)

@api_view(['DELETE'])
@authentication_classes([LetterAuthentication])
def delete_schedule(request, date_str):
    if not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    try:
        schedule = CompanySchedule.objects.get(date=date_str)
        if schedule.day_type in ('Holiday', 'Half-Day'):
            publish_calendar_announcement(date=schedule.date, day_type='Cancelled', description=schedule.description or schedule.day_type)
        schedule.delete()
        return Response({'message': 'Schedule reset to default.'}, status=status.HTTP_200_OK)
    except CompanySchedule.DoesNotExist:
        return Response({'error': 'Schedule not found.'}, status=status.HTTP_404_NOT_FOUND)

class AttendanceViewSet(viewsets.ModelViewSet):
    authentication_classes = [LetterAuthentication]
    queryset = Attendance.objects.all().order_by('-date')
    serializer_class = AttendanceSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == 'list':
            # Reporting starts at the first actual check-in, including existing
            # accounts. Retain older rows in storage without counting them.
            first_checkin = Attendance.objects.filter(
                user_id=OuterRef('user_id'), check_in__isnull=False
            ).order_by('date').values('date')[:1]
            queryset = queryset.filter(Q(date__gte=Subquery(first_checkin)) | Q(status='Rejected'))
            # Older dashboards use the existence of a row to decide which punch to offer.
            if self.request.query_params.get('include_rejected') != '1':
                queryset = queryset.exclude(status='Rejected', check_in__isnull=True)
        return queryset

@api_view(['PATCH', 'DELETE'])
@authentication_classes([LetterAuthentication])
@transaction.atomic
def update_leave_request(request, pk):
    if not request.user.is_authenticated:
        return Response({'error': 'Please sign in again.'}, status=401)
    try:
        leave = LeaveRequest.objects.select_for_update().get(pk=pk)
        
        if not is_manager(request.user) and (request.method != 'DELETE' or leave.user_id != request.user.pk or leave.status != 'Pending'):
            return Response({'error': 'Manager access required, except to withdraw your own pending request.'}, status=403)
        if request.method == 'DELETE':
            leave.delete()
            return Response({'message': 'Leave request deleted successfully.'}, status=status.HTTP_200_OK)
            
        # Existing PATCH logic
        if request.data.get('status', leave.status) not in ('Pending', 'Approved', 'Rejected'):
            return Response({'error': 'Invalid leave status.'}, status=400)
        previous_status = leave.status
        leave.status = request.data.get('status', leave.status)
        leave.save()
        if leave.status != previous_status and leave.status in ['Approved', 'Rejected']:
            notify(leave.user_id, f'{leave.request_type} request {leave.status.lower()}',
                   f'Your {leave.request_type} request for {leave.start_date} to {leave.end_date} was {leave.status.lower()}.',
                   'wfh' if leave.request_type.lower() in ['wfh', 'work from home'] else 'leave')
        return Response({'message': 'Leave status updated successfully.'}, status=status.HTTP_200_OK)
    except LeaveRequest.DoesNotExist:
        return Response({'error': 'Leave request not found.'}, status=status.HTTP_404_NOT_FOUND)
    
@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
def leave_allocation_view(request):
    if not request.user.is_authenticated:
        return Response({'error': 'Please sign in again.'}, status=401)
    if request.method == 'POST' and not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    if request.method == 'GET':
        allocations = LeaveAllocation.objects.all().order_by('-allocated_on')
        if not is_manager(request.user):
            allocations = allocations.filter(user=request.user)
        data = [{
            'id': a.id,
            'user_id': a.user.id,
            'username': a.user.username,
            'full_name': a.user.get_full_name().strip(),
            'leave_type': a.leave_type,
            'total_days': a.total_days,
            'allocated_on': str(a.allocated_on)
        } for a in allocations]
        return Response(data, status=status.HTTP_200_OK)
    
    if request.method == 'POST':
        user_id = request.data.get('user_id')
        leave_type = request.data.get('leave_type')
        total_days = request.data.get('total_days')
        
        try:
            user = User.objects.get(id=user_id)
            LeaveAllocation.objects.create(
                user=user, 
                leave_type=leave_type, 
                total_days=total_days
            )
            return Response({'message': 'Leave allocated successfully!'}, status=status.HTTP_201_CREATED)
        except User.DoesNotExist:
            return Response({'error': 'Employee not found.'}, status=status.HTTP_404_NOT_FOUND)

@api_view(['DELETE'])
@authentication_classes([LetterAuthentication])
def delete_leave_allocation(request, pk):
    if not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    try:
        allocation = LeaveAllocation.objects.get(pk=pk)
        allocation.delete()
        return Response({'message': 'Leave allocation removed.'}, status=status.HTTP_200_OK)
    except LeaveAllocation.DoesNotExist:
        return Response({'error': 'Allocation not found.'}, status=status.HTTP_404_NOT_FOUND)

@api_view(['GET', 'POST'])
@authentication_classes([LetterAuthentication])
def leave_requests_list(request):
    if request.method == 'GET':
        if not request.user.is_authenticated:
            return Response({'error': 'Please sign in again.'}, status=401)
        leaves = LeaveRequest.objects.all().order_by('-applied_on')
        if not is_manager(request.user):
            leaves = leaves.filter(user=request.user)
        data = [{
            'id': l.id,
            'user_id': l.user.id,
            'username': l.user.username,
            'full_name': l.user.get_full_name().strip(),
            'request_type': l.request_type,
            'start_date': str(l.start_date),
            'end_date': str(l.end_date),
            'reason': l.reason,
            'status': l.status,
            'applied_on': str(l.applied_on)
        } for l in leaves]
        return Response(data, status=status.HTTP_200_OK)
    
    if request.method == 'POST':
        if str(request.data.get('request_type', '')).strip().lower() in ('wfh', 'work from home'):
            from .wfh import submit_request
            return submit_request(request)
        if not request.user.is_authenticated:
            return Response({'error': 'Please sign in again.'}, status=401)
        user_id = request.data.get('user_id')
        if not is_manager(request.user) and str(user_id) != str(request.user.pk):
            return Response({'error': 'You can only request leave for yourself.'}, status=403)
        request_type = request.data.get('request_type', 'Leave')
        start_date = request.data.get('start_date')
        end_date = request.data.get('end_date')
        reason = request.data.get('reason')
        # ADD THIS LINE to accept custom status (defaulting to 'Pending')
        status_val = request.data.get('status', 'Pending') if is_manager(request.user) else 'Pending'
        
        try:
            user = User.objects.get(id=user_id)
            LeaveRequest.objects.create(
                user=user, 
                request_type=request_type,
                start_date=start_date, 
                end_date=end_date, 
                reason=reason,
                status=status_val # ADD THIS LINE to save the approved status
            )
            if status_val in ['Approved', 'Rejected']:
                notify(user.pk, f'{request_type} request {status_val.lower()}',
                       f'Your {request_type} request for {start_date} to {end_date} was {status_val.lower()}.',
                       'wfh' if request_type.lower() in ['wfh', 'work from home'] else 'leave')
            return Response({'message': f'{request_type} request submitted successfully!'}, status=status.HTTP_201_CREATED)
        except User.DoesNotExist:
            return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)


@api_view(['POST'])
@authentication_classes([LetterAuthentication])
@transaction.atomic
def complete_name(request):
    if not request.user.is_authenticated:
        return Response({'error': 'Please sign in again.'}, status=401)
    first = serializers.CharField(max_length=150, allow_blank=False).run_validation(request.data.get('first_name'))
    last = serializers.CharField(max_length=150, allow_blank=False).run_validation(request.data.get('last_name'))
    birth_date = serializers.DateField().run_validation(request.data.get('date_of_birth'))
    if birth_date > current_ist().date():
        raise serializers.ValidationError({'date_of_birth': 'Birthday cannot be in the future.'})
    phone = serializers.CharField(max_length=20, allow_blank=False).run_validation(request.data.get('phone'))
    if not re.fullmatch(r'\+?[0-9 ()-]+', phone) or not 7 <= len(re.sub(r'\D', '', phone)) <= 15:
        raise serializers.ValidationError({'phone': 'Enter a valid phone number with 7–15 digits.'})
    user = request.user
    profile = user.profile
    profile.date_of_birth, profile.phone = birth_date, phone
    profile.save(update_fields=['date_of_birth', 'phone'])
    user.first_name, user.last_name = first, last
    user.save(update_fields=['first_name', 'last_name'])
    return Response({'first_name': first, 'last_name': last, 'full_name': user.get_full_name(), 'needs_name': False})


@api_view(['PATCH'])
@authentication_classes([LetterAuthentication])
@transaction.atomic
def user_access(request, pk):
    if not is_manager(request.user):
        return Response({'error': 'Manager access required.'}, status=403)
    user = get_object_or_404(User.objects.select_for_update(), pk=pk)
    class AccessInput(serializers.Serializer):
        is_active = serializers.BooleanField()
    form = AccessInput(data=request.data)
    form.is_valid(raise_exception=True)
    active = form.validated_data['is_active']
    if not active and user.pk == request.user.pk:
        return Response({'error': 'You cannot revoke your own access.'}, status=400)
    if user.is_superuser and not request.user.is_superuser:
        return Response({'error': 'Only a superuser can change another superuser’s access.'}, status=403)
    user.is_active = active
    user.save(update_fields=['is_active'])
    if not active and hasattr(user, 'profile'):
        user.profile.access_version += 1
        user.profile.save(update_fields=['access_version'])
    return Response({'message': 'Access restored.' if active else 'Access revoked. Existing records retained.', 'is_active': active})
