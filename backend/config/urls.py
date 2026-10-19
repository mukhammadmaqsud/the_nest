from django.conf import settings
from django.conf.urls.static import static
from django.urls import path
from core import views, google_auth
from courses import views as course_views

urlpatterns = [
    path('api/auth/google/config/', google_auth.config),
    path('api/auth/google/start/', google_auth.start),
    path('api/auth/google/callback/', google_auth.callback),
    path('api/auth/csrf/', views.csrf),
    path('api/auth/register/', views.register),
    path('api/auth/login/', views.login),
    path('api/auth/refresh/', views.refresh),
    path('api/auth/logout/', views.logout),
    path('api/me/', views.me),
    path('api/profiles/<slug:nickname>/', views.public_profile),
    path('api/workspace/', views.workspace),
    path('api/learning/recent/', course_views.recent_learning),
    path('api/learning/courses/<int:course_id>/lessons/<int:lesson_id>/', course_views.workspace_lesson),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
