import os
from pathlib import Path
import runpy
from unittest.mock import patch

from django.conf import settings
from django.test import SimpleTestCase


class GooglePolicyConfigurationTests(SimpleTestCase):
    def test_google_only_policy_does_not_depend_on_credential_availability(self):
        scenarios = [
            ('explicit-only-missing', '1', '', '', True),
            ('explicit-only-partial', '1', 'test-client', '', True),
            ('temporary-password-mode', '0', '', '', False),
            ('temporary-password-with-google', '0', 'test-client', 'test-secret', False),
            ('unconfigured-existing-install', None, '', '', False),
            ('configured-default', None, 'test-client', 'test-secret', False),
            ('explicit-only-configured', '1', 'test-client', 'test-secret', True),
            ('whitespace-is-not-configured', None, '  ', '  ', False),
        ]
        for name, policy, client_id, secret, expected in scenarios:
            with self.subTest(name=name), patch.dict(os.environ, {
                'DJANGO_DEBUG': '1', 'GOOGLE_CLIENT_ID': client_id, 'GOOGLE_CLIENT_SECRET': secret,
            }):
                if policy is None:
                    os.environ.pop('GOOGLE_AUTH_ONLY', None)
                else:
                    os.environ['GOOGLE_AUTH_ONLY'] = policy
                values = runpy.run_path(str(Path(settings.BASE_DIR) / 'config' / 'settings.py'))
                self.assertEqual(values['GOOGLE_AUTH_ONLY'], expected)
                self.assertEqual(values['GOOGLE_CLIENT_ID'], client_id.strip())
                self.assertEqual(values['GOOGLE_CLIENT_SECRET'], secret.strip())


    def test_render_never_exposes_debug_pages_even_with_a_stale_debug_variable(self):
        for render, hostname in [('true', ''), ('', 'anor-test.onrender.com')]:
            with self.subTest(render=render, hostname=hostname), patch.dict(os.environ, {
                'RENDER': render, 'RENDER_EXTERNAL_HOSTNAME': hostname,
                'DJANGO_DEBUG': '1', 'DJANGO_SECRET_KEY': 'test-render-only-secret',
            }):
                values = runpy.run_path(str(Path(settings.BASE_DIR) / 'config' / 'settings.py'))
                self.assertFalse(values['DEBUG'])
                self.assertTrue(values['SESSION_COOKIE_SECURE'])
                self.assertTrue(values['CSRF_COOKIE_SECURE'])
