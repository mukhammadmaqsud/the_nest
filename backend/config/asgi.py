import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

from django.core.asgi import get_asgi_application
django_application = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import OriginValidator
from django.conf import settings
from django.urls import path
from messaging.consumers import MessengerConsumer

application = ProtocolTypeRouter({
    'http': django_application,
    'websocket': OriginValidator(URLRouter([
        path('ws/messenger/', MessengerConsumer.as_asgi()),
    ]), settings.WEBSOCKET_ALLOWED_ORIGINS),
})

# Deliberately outside AppConfig.ready(): collectstatic/migrate/tests must not
# launch background jobs. On Render Free the next wake catches up a missed day.
from core.automatic_backup import start_scheduler
start_scheduler()
