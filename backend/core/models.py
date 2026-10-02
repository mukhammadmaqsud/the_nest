from django.conf import settings
from django.db import models

class Profile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    nickname = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=100)
    bio = models.TextField(max_length=1000, blank=True)
    avatar = models.ImageField(upload_to='avatars/', blank=True)
    interests = models.JSONField(default=list)
    socials = models.JSONField(default=dict)
    current_goal = models.CharField(max_length=240, blank=True)
    is_public = models.BooleanField(default=False)
    onboarding_complete = models.BooleanField(default=False)

class Workspace(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    data = models.JSONField(default=dict)
    revision = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)
