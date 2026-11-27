import os
from pathlib import Path
from datetime import timedelta

import dj_database_url
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent
IS_RENDER = os.getenv('RENDER', '').lower() == 'true' or bool(os.getenv('RENDER_EXTERNAL_HOSTNAME'))
# A stale dashboard variable must never expose tracebacks on the public host.
DEBUG = not IS_RENDER and os.getenv('DJANGO_DEBUG', '1') == '1'
SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', 'local-development-only-change-before-deployment')
if not DEBUG and SECRET_KEY.startswith('local-'):
    raise RuntimeError('Set DJANGO_SECRET_KEY for production')
def env_list(name, default=''):
    return [value.strip() for value in os.getenv(name, default).split(',') if value.strip()]


FRONTEND_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://anordesk.uz',
    'https://www.anordesk.uz',
]
FRONTEND_ORIGINS += env_list('GOOGLE_FRONTEND_URL')


ALLOWED_HOSTS = env_list('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1')
if os.getenv('RENDER_EXTERNAL_HOSTNAME'):
    ALLOWED_HOSTS.append(os.environ['RENDER_EXTERNAL_HOSTNAME'])
INSTALLED_APPS = ['daphne', 'django.contrib.auth', 'django.contrib.contenttypes', 'django.contrib.sessions', 'django.contrib.messages', 'django.contrib.staticfiles', 'django.contrib.admin.apps.SimpleAdminConfig', 'django.contrib.postgres', 'corsheaders', 'rest_framework', 'rest_framework_simplejwt.token_blacklist', 'core.apps.CoreConfig', 'courses.apps.CoursesConfig', 'messaging.apps.MessagingConfig', 'classroom.apps.ClassroomConfig']
MIDDLEWARE = ['django.middleware.security.SecurityMiddleware', 'whitenoise.middleware.WhiteNoiseMiddleware', 'corsheaders.middleware.CorsMiddleware', 'core.request_limits.RequestLimitMiddleware', 'django.contrib.sessions.middleware.SessionMiddleware', 'django.middleware.csrf.CsrfViewMiddleware', 'django.contrib.auth.middleware.AuthenticationMiddleware', 'core.owner_access.OwnerConsoleMiddleware', 'django.middleware.common.CommonMiddleware', 'django.contrib.messages.middleware.MessageMiddleware', 'django.middleware.clickjacking.XFrameOptionsMiddleware']
TEMPLATES = [{'BACKEND': 'django.template.backends.django.DjangoTemplates', 'DIRS': [BASE_DIR / 'core' / 'templates'], 'APP_DIRS': True, 'OPTIONS': {
    'context_processors': ['django.template.context_processors.request', 'django.contrib.auth.context_processors.auth', 'django.contrib.messages.context_processors.messages'],
}}]
ROOT_URLCONF = 'config.urls'
WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'
DATABASE_URL = os.getenv('DATABASE_URL')
DATABASES = {
    'default': dj_database_url.config(
        default=f'sqlite:///{BASE_DIR / "db.sqlite3"}',
        conn_max_age=0,
        conn_health_checks=bool(DATABASE_URL),
    )
}
if not DATABASE_URL and os.getenv('POSTGRES_HOST'):
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.postgresql',
            'HOST': os.environ['POSTGRES_HOST'],
            'NAME': os.environ['POSTGRES_DB'],
            'USER': os.environ['POSTGRES_USER'],
            'PASSWORD': os.environ['POSTGRES_PASSWORD'],
            'PORT': os.getenv('POSTGRES_PORT', '5432'),
            'CONN_MAX_AGE': 0,
            'CONN_HEALTH_CHECKS': True,
        }
    }
AUTH_PASSWORD_VALIDATORS = [{'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'}, {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'}, {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'}, {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'}]
REST_FRAMEWORK = {'DEFAULT_AUTHENTICATION_CLASSES': ['core.authentication.AccountAuthentication'], 'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated'], 'DEFAULT_THROTTLE_CLASSES': ['core.request_limits.SharedAnonThrottle'], 'DEFAULT_THROTTLE_RATES': {'anon': '60/hour', 'auth': '20/hour', 'bootstrap': '600/hour'}}
SIMPLE_JWT = {'ACCESS_TOKEN_LIFETIME': timedelta(minutes=15), 'REFRESH_TOKEN_LIFETIME': timedelta(days=30), 'ROTATE_REFRESH_TOKENS': True, 'BLACKLIST_AFTER_ROTATION': True}
TIME_ZONE = 'UTC'
USE_TZ = True
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
SERIALIZATION_MODULES = {'backup_json': 'core.backup_serializer'}
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'
SUPABASE_URL = os.getenv('SUPABASE_URL', '').strip().rstrip('/')
SUPABASE_SERVICE_ROLE_KEY = os.getenv('SUPABASE_SERVICE_ROLE_KEY', '').strip()
SUPABASE_AVATAR_BUCKET = os.getenv('SUPABASE_AVATAR_BUCKET', 'avatars').strip()
# Reuse the existing server-only Storage credentials; never use the public avatar bucket.
DATABASE_BACKUP_ENABLED = os.getenv('DATABASE_BACKUP_ENABLED', '1' if IS_RENDER else '0') == '1'
DATABASE_BACKUP_BUCKET = os.getenv('DATABASE_BACKUP_BUCKET', 'anordesk-backups').strip()
DATABASE_BACKUP_RETENTION_DAYS = max(7, int(os.getenv('DATABASE_BACKUP_RETENTION_DAYS', '14')))
STATIC_URL = '/api/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    'default': {'BACKEND': 'core.avatar_storage.AvatarStorage'},
    'staticfiles': {'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage'},
}
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
CORS_ALLOWED_ORIGINS = list(dict.fromkeys(FRONTEND_ORIGINS + env_list('CORS_ALLOWED_ORIGINS')))
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = list(dict.fromkeys(FRONTEND_ORIGINS + env_list('CSRF_TRUSTED_ORIGINS')))
SESSION_COOKIE_SECURE = IS_RENDER or not DEBUG
CSRF_COOKIE_SECURE = IS_RENDER or not DEBUG
SESSION_COOKIE_AGE = 30 * 24 * 60 * 60
SESSION_EXPIRE_AT_BROWSER_CLOSE = False
COOKIE_SAMESITE = os.getenv('COOKIE_SAMESITE', 'None' if IS_RENDER or not DEBUG else 'Lax')
SESSION_COOKIE_SAMESITE = COOKIE_SAMESITE
CSRF_COOKIE_SAMESITE = COOKIE_SAMESITE
CSRF_COOKIE_HTTPONLY = False
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = IS_RENDER or not DEBUG
SECURE_HSTS_SECONDS = int(os.getenv('SECURE_HSTS_SECONDS', '31536000')) if IS_RENDER or not DEBUG else 0
SECURE_CONTENT_TYPE_NOSNIFF = True

# Google OAuth is activated only when deployment credentials are configured.
GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID', '').strip()
GOOGLE_CLIENT_SECRET = os.getenv('GOOGLE_CLIENT_SECRET', '').strip()
GOOGLE_FRONTEND_URL = os.getenv('GOOGLE_FRONTEND_URL', 'https://anordesk.uz').rstrip('/')
GOOGLE_REDIRECT_URI = os.getenv('GOOGLE_REDIRECT_URI', f'{GOOGLE_FRONTEND_URL}/api/auth/google/callback/')
# A deliberate Google-only policy must never silently allow password sign-in
# when a deployment is missing its OAuth credentials. Adding Google credentials
# keeps password sign-in available unless Google-only mode is explicitly enabled.
GOOGLE_AUTH_ONLY = os.getenv('GOOGLE_AUTH_ONLY', '0') == '1'
TEACHER_REGISTRATION_OPEN = os.getenv('TEACHER_REGISTRATION_OPEN', '0') == '1'
TEACHER_MODE_ENABLED = os.getenv('TEACHER_MODE_ENABLED', '0') == '1'
# Learning areas show an "under construction" screen while the catalogue is being built.
# Staff and the nicknames listed here keep full access; set BUILD_NOTICE=0 to lift the gate.
BUILD_NOTICE = os.getenv('BUILD_NOTICE', '0') == '1'
BUILD_NOTICE_NICKNAMES = {value.casefold() for value in env_list('BUILD_NOTICE_NICKNAMES', 'mukhammadmaqsud,muhammadmaqsud')}
# Versioned consent gates shown on first course entry / class join; bump a value to re-prompt everyone.
CONSENT_REQUIREMENTS = {
    'TERMS_PRIVACY': os.getenv('CONSENT_TERMS_VERSION', '2026-11-27'),
    'VIDEO_WATERMARK': os.getenv('CONSENT_WATERMARK_VERSION', '2026-11-27'),
}
GOOGLE_OAUTH_RATE = os.getenv('GOOGLE_OAUTH_RATE', '600/hour')
GOOGLE_OAUTH_BURST_RATE = os.getenv('GOOGLE_OAUTH_BURST_RATE', '300/min')
OWNER_CONSOLE_EMAILS = [email.casefold() for email in env_list('OWNER_CONSOLE_EMAILS')]

# Gemini is separate from OAuth. No provider call is made until explicitly enabled.
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '').strip()
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite').strip()
RUBY_AI_ENABLED = os.getenv('RUBY_AI_ENABLED', '0') == '1'
RUBY_AI_DAILY_LIMIT = min(10, max(0, int(os.getenv('RUBY_AI_DAILY_LIMIT', '10'))))
RUBY_AI_GLOBAL_DAILY_LIMIT = int(os.getenv('RUBY_AI_GLOBAL_DAILY_LIMIT', '200'))

CORS_ALLOW_HEADERS = (*default_headers, 'x-workspace-schema', 'x-account-id', 'x-ruddy-api-key', 'x-messenger-sticker-set')

# A shared broker is required in production. In-memory layers are test overrides only.
REDIS_URL = os.getenv('REDIS_URL', 'redis://127.0.0.1:6379/0' if DEBUG else '')
CHANNEL_LAYERS = {'default': {'BACKEND': 'channels_redis.core.RedisChannelLayer', 'CONFIG': {
    # Channels blocks on BZPOPMIN for 5s while idle. redis-py 8 defaults to a
    # 5s read timeout, which can kill a healthy idle socket before Redis replies.
    'hosts': [{'address': REDIS_URL, 'socket_connect_timeout': 3, 'socket_timeout': 15}], 'capacity': 100, 'expiry': 60, 'group_expiry': 3600,
}}} if REDIS_URL else {}
CACHES = {
    'default': {'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': REDIS_URL,
                'KEY_PREFIX': 'anordesk-http', 'OPTIONS': {'socket_connect_timeout': .3, 'socket_timeout': .5}}
               if IS_RENDER and REDIS_URL else {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'},
    'messenger': {'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': REDIS_URL,
                  'OPTIONS': {'socket_connect_timeout': 3, 'socket_timeout': 3}},
}
REQUEST_LIMITS_ENABLED = os.getenv('REQUEST_LIMITS_ENABLED', '1' if IS_RENDER else '0') == '1'
REQUEST_LIMIT_TRUSTED_PROXY_HOPS = max(0, int(os.getenv('REQUEST_LIMIT_TRUSTED_PROXY_HOPS', '1' if IS_RENDER else '0')))
PASSWORD_MAX_CONCURRENT = max(1, int(os.getenv('PASSWORD_MAX_CONCURRENT', '2')))
GOOGLE_MAX_CONCURRENT = max(1, int(os.getenv('GOOGLE_MAX_CONCURRENT', '8')))
LOGGING = {'version': 1, 'disable_existing_loggers': False,
           'filters': {'expected_traffic': {'()': 'core.log_filters.ExpectedTrafficRejection'}},
           'loggers': {'django.request': {'filters': ['expected_traffic']}}}
WEBSOCKET_ALLOWED_ORIGINS = list(dict.fromkeys(FRONTEND_ORIGINS + env_list('WEBSOCKET_ALLOWED_ORIGINS')))
_backend_host = os.getenv('RENDER_EXTERNAL_HOSTNAME', '')
MESSENGER_WEBSOCKET_URL = os.getenv('MESSENGER_WEBSOCKET_URL',
    f'wss://{_backend_host}/ws/messenger/' if _backend_host else '/ws/messenger/')
