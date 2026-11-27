from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase

from core.models import Profile, UserAgreement


class ConsentEndpointTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='consent-student')
        Profile.objects.create(user=self.user, nickname='consent-student', name='Consent', role='STUDENT')

    def test_anonymous_cannot_read_or_write_consents(self):
        self.assertEqual(self.client.get('/api/me/consents/').status_code, 401)
        self.assertEqual(self.client.post('/api/me/consents/', {'accepted': ['TERMS_PRIVACY']}, format='json').status_code, 401)

    def test_flow_lists_required_pending_and_records_receipts(self):
        self.client.force_authenticate(self.user)
        data = self.client.get('/api/me/consents/').data
        self.assertEqual({row['key'] for row in data['required']}, {'TERMS_PRIVACY', 'VIDEO_WATERMARK'})
        self.assertEqual(data['accepted'], {})
        self.assertEqual(sorted(data['pending']), ['TERMS_PRIVACY', 'VIDEO_WATERMARK'])
        response = self.client.post('/api/me/consents/', {'accepted': ['TERMS_PRIVACY']}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(list(response.data['accepted']), ['TERMS_PRIVACY'])
        self.assertEqual(response.data['pending'], ['VIDEO_WATERMARK'])
        # Re-accepting the same version keeps exactly one receipt.
        self.client.post('/api/me/consents/', {'accepted': ['TERMS_PRIVACY']}, format='json')
        self.assertEqual(UserAgreement.objects.filter(user=self.user).count(), 1)

    def test_unknown_keys_and_non_list_payloads_are_rejected(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.post('/api/me/consents/', {'accepted': ['NOPE']}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/me/consents/', {'accepted': 'TERMS_PRIVACY'}, format='json').status_code, 400)
        # Nested objects are unhashable and previously raised TypeError (500).
        self.assertEqual(self.client.post('/api/me/consents/', {'accepted': [{'key': 'TERMS_PRIVACY'}]}, format='json').status_code, 400)
        self.assertEqual(UserAgreement.objects.count(), 0)

    def test_bumped_version_reopens_only_that_agreement(self):
        self.client.force_authenticate(self.user)
        self.client.post('/api/me/consents/', {'accepted': ['TERMS_PRIVACY', 'VIDEO_WATERMARK']}, format='json')
        with override_settings(CONSENT_REQUIREMENTS={
            'TERMS_PRIVACY': '2027-01-01', 'VIDEO_WATERMARK': '2026-11-27',
        }):
            data = self.client.get('/api/me/consents/').data
            self.assertEqual(data['pending'], ['TERMS_PRIVACY'])
            self.assertIn('VIDEO_WATERMARK', data['accepted'])
            self.client.post('/api/me/consents/', {'accepted': ['TERMS_PRIVACY']}, format='json')
            self.assertEqual(UserAgreement.objects.filter(user=self.user, key='TERMS_PRIVACY').count(), 2)
