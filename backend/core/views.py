import json
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction, IntegrityError
from django.middleware.csrf import get_token
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken, TokenError
from django.views.decorators.csrf import csrf_protect
from django.conf import settings
from django.middleware.csrf import CsrfViewMiddleware
from functools import wraps
from .models import Profile, Workspace

class AuthThrottle(AnonRateThrottle):
    scope = 'auth'

def require_csrf(view):
    @wraps(view)
    def checked(request, *args, **kwargs):
        middleware = CsrfViewMiddleware(lambda request: None)
        raw = request._request
        middleware.process_request(raw)
        rejection = middleware.process_view(raw, lambda request: None, (), {})
        if rejection:
            return Response({'detail': 'CSRF verification failed. Reload and retry.'}, status=403)
        return view(request, *args, **kwargs)
    return checked

class ProfileSerializer(serializers.ModelSerializer):
    focusSeconds = serializers.SerializerMethodField()
    currentGoal = serializers.CharField(source='current_goal', required=False, allow_blank=True, max_length=240)
    isPublic = serializers.BooleanField(source='is_public', required=False)
    onboardingComplete = serializers.BooleanField(source='onboarding_complete', required=False)
    class Meta:
        model = Profile
        fields = ['nickname', 'name', 'role', 'bio', 'avatar', 'interests', 'socials', 'currentGoal', 'isPublic', 'onboardingComplete', 'focusSeconds']
        read_only_fields = ['role']
    def get_focusSeconds(self, profile):
        workspace = Workspace.objects.filter(user=profile.user).first()
        if not workspace:
            return 0
        return sum(s.get('focusSeconds', 0) for s in workspace.data.get('timer', {}).get('history', []))
    def validate_avatar(self, file):
        if file.size > 2 * 1024 * 1024:
            raise serializers.ValidationError('Avatar must be smaller than 2 MB.')
        return file
    def validate_nickname(self, value):
        value = value.lower()
        if Profile.objects.filter(nickname=value).exclude(pk=self.instance.pk).exists():
            raise serializers.ValidationError('Nickname is already taken.')
        return value
    def validate_interests(self, value):
        if not isinstance(value, list) or len(value) > 20 or any(not isinstance(v, str) or len(v) > 50 for v in value):
            raise serializers.ValidationError('Use up to 20 interests, each under 50 characters.')
        return value
    def validate_socials(self, value):
        if not isinstance(value, dict) or len(value) > 10:
            raise serializers.ValidationError('Invalid social links.')
        for key, url in value.items():
            if key not in ['website', 'telegram', 'instagram', 'github', 'linkedin']:
                raise serializers.ValidationError('Unsupported social link.')
            serializers.URLField().run_validation(url)
            if not url.startswith('https://'):
                raise serializers.ValidationError('Social links must use HTTPS.')
        return value

def user_data(user):
    return {'id': str(user.pk), 'name': user.profile.name, 'email': user.email, 'role': user.profile.role, 'profile': ProfileSerializer(user.profile).data}

def session_response(user):
    token = RefreshToken.for_user(user)
    response = Response({'user': user_data(user), 'accessToken': str(token.access_token)})
    response.set_cookie('nest_refresh', str(token), httponly=True, secure=not settings.DEBUG, samesite='Lax', max_age=604800, path='/api/auth/')
    return response

@api_view(['GET'])
@permission_classes([AllowAny])
def csrf(request):
    return Response({'csrfToken': get_token(request)})

@csrf_protect
@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
@require_csrf
def register(request):
    email = str(request.data.get('email', '')).strip().lower()
    nickname = str(request.data.get('nickname', '')).strip().lower()
    name = str(request.data.get('name', '')).strip()
    password = request.data.get('password', '')
    try:
        role = serializers.ChoiceField(choices=Profile.Role.choices).run_validation(request.data.get('role', 'STUDENT'))
        serializers.EmailField().run_validation(email)
        serializers.SlugField(max_length=40).run_validation(nickname)
        serializers.CharField(max_length=100).run_validation(name)
        candidate = get_user_model()(username=email, email=email, first_name=name)
        validate_password(password, candidate)
        with transaction.atomic():
            user = get_user_model().objects.create_user(username=email, email=email, password=password)
            Profile.objects.create(user=user, name=name, nickname=nickname, role=role)
            Workspace.objects.create(user=user)
        return session_response(user)
    except (ValidationError, serializers.ValidationError) as error:
        return Response({'detail': str(error)}, status=400)
    except IntegrityError:
        return Response({'detail': 'Email or nickname is already registered.'}, status=400)

@csrf_protect
@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
@require_csrf
def login(request):
    user = authenticate(username=str(request.data.get('email', '')).strip().lower(), password=request.data.get('password', ''))
    if not user:
        return Response({'detail': 'Email or password is incorrect.'}, status=401)
    return session_response(user)

@csrf_protect
@api_view(['POST'])
@permission_classes([AllowAny])
@require_csrf
def refresh(request):
    try:
        token = RefreshToken(request.COOKIES.get('nest_refresh', ''))
        user = get_user_model().objects.get(pk=token['user_id'], is_active=True)
        token.blacklist()
        return session_response(user)
    except (TokenError, get_user_model().DoesNotExist):
        return Response({'detail': 'Please sign in again.'}, status=401)

@csrf_protect
@api_view(['POST'])
@permission_classes([AllowAny])
@require_csrf
def logout(request):
    try:
        RefreshToken(request.COOKIES.get('nest_refresh', '')).blacklist()
    except TokenError:
        pass
    response = Response(status=204)
    response.delete_cookie('nest_refresh', path='/api/auth/')
    return response

@api_view(['GET', 'PATCH'])
def me(request):
    if request.method == 'PATCH':
        serializer = ProfileSerializer(request.user.profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
    return Response(user_data(request.user))

@api_view(['GET'])
def public_profile(request, nickname):
    profile = Profile.objects.filter(nickname=nickname).first()
    if not profile:
        return Response({'detail': 'Profile is private or does not exist.'}, status=404)
    if not profile.is_public and profile.user_id != request.user.pk:
        return Response({'nickname': profile.nickname, 'isPublic': False})
    return Response(ProfileSerializer(profile).data)

@api_view(['GET', 'PUT'])
def workspace(request):
    with transaction.atomic():
        item, _ = Workspace.objects.get_or_create(user=request.user)
        item = Workspace.objects.select_for_update().get(pk=item.pk)
        if request.method == 'PUT':
            if request.data.get('revision') != item.revision:
                return Response({'detail': 'Workspace changed on another device. Reload to continue.', 'revision': item.revision}, status=409)
            data = request.data.get('data')
            if not isinstance(data, dict) or len(json.dumps(data)) > 10 * 1024 * 1024:
                return Response({'detail': 'Invalid or oversized workspace.'}, status=400)
            pad = data.get('nestpad', {})
            timer = data.get('timer', {})
            if not isinstance(pad, dict) or not isinstance(timer, dict):
                return Response({'detail': 'Invalid workspace structure.'}, status=400)
            for key in ['notes', 'notebooks']:
                entries = pad.get(key, [])
                if not isinstance(entries, list) or any(not isinstance(entry, dict) or not isinstance(entry.get('id'), str) for entry in entries):
                    return Response({'detail': 'Invalid notes or notebooks.'}, status=400)
            history = timer.get('history', [])
            if not isinstance(history, list) or any(not isinstance(s, dict) or not isinstance(s.get('focusSeconds'), int) or not 0 <= s['focusSeconds'] <= 10800 for s in history):
                return Response({'detail': 'Invalid session history.'}, status=400)
            item.data = data
            item.revision += 1
            item.save()
        return Response({'data': item.data, 'revision': item.revision})
