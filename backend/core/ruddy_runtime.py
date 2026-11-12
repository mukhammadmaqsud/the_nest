"""Owner-only metadata probe: no generation, learner content or credential output."""
import requests
from django.conf import settings
from .ruby_ai import enabled

MESSAGES = {
    'ok': 'Kalit va modelga kirish tekshirildi. Bu javob yaratish yoki xizmat doimiy ishlashining kafolati emas.',
    'ai_not_configured': 'Render Environment: RUBY_AI_ENABLED, GEMINI_API_KEY va GEMINI_MODEL sozlamalarini tekshiring.',
    'ai_credentials': 'Gemini kaliti yoki loyiha ruxsati rad etildi. Kalitning loyiha, API va cheklovlarini tekshiring.',
    'ai_model': 'Model topilmadi yoki matnli javob yaratishni qo‘llamaydi. GEMINI_MODEL ni loyihangizda mavjud modelga sozlang.',
    'ai_quota': 'Gemini so‘rov chegarasiga yetilgan. Google AI Studio loyihasidagi kvota va billingni tekshiring.',
    'ai_provider': 'Gemini hozir xizmat xatosini qaytaryapti. Keyinroq qayta tekshiring.',
    'ai_timeout': 'Gemini belgilangan vaqtda javob bermadi.',
    'ai_network': 'Serverdan Gemini xizmatiga ulanib bo‘lmadi.',
    'ai_invalid_response': 'Gemini model ma’lumotini kutilgan formatda qaytarmadi.',
}


def runtime_check():
    code = 'ai_not_configured'
    if enabled():
        try:
            with requests.get(
                f'https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}',
                headers={'x-goog-api-key': settings.GEMINI_API_KEY},
                timeout=(3, 5), allow_redirects=False,
            ) as response:
                if response.status_code in (401, 403):
                    code = 'ai_credentials'
                elif response.status_code == 404:
                    code = 'ai_model'
                elif response.status_code == 429:
                    code = 'ai_quota'
                elif response.status_code != 200:
                    code = 'ai_provider'
                elif len(response.content) > 100000:
                    code = 'ai_invalid_response'
                else:
                    data = response.json()
                    code = 'ok' if 'generateContent' in data.get('supportedGenerationMethods', []) else 'ai_model'
        except requests.Timeout:
            code = 'ai_timeout'
        except requests.RequestException:
            code = 'ai_network'
        except (ValueError, TypeError, AttributeError):
            code = 'ai_invalid_response'
    return {'code': code, 'message': MESSAGES[code]}
