from django.conf import settings
from django.conf.urls.static import static
from django.urls import path
from core import views

urlpatterns = [
    path('api/auth/csrf/', views.csrf),
    path('api/auth/register/', views.register),
    path('api/auth/login/', views.login),
    path('api/auth/refresh/', views.refresh),
    path('api/auth/logout/', views.logout),
    path('api/me/', views.me),
    path('api/profiles/<slug:nickname>/', views.public_profile),
    path('api/workspace/', views.workspace),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
