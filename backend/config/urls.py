from django.conf import settings
from django.conf.urls.static import static
from django.urls import path
from core import views, google_auth

urlpatterns = [
    path('api/auth/google/config/', google_auth.config),
    path('api/auth/google/start/', google_auth.start),
    path('api/auth/google/callback/', google_auth.callback),
    path('api/drive/status/', google_auth.drive_status),
    path('api/drive/backup/', google_auth.drive_backup),
    path('api/auth/csrf/', views.csrf),
    path('api/auth/register/', views.register),
    path('api/auth/login/', views.login),
    path('api/auth/refresh/', views.refresh),
    path('api/auth/logout/', views.logout),
    path('api/me/', views.me),
    path('api/profiles/<slug:nickname>/', views.public_profile),
    path('api/workspace/', views.workspace),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
