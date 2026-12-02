"""Yandex Cloud Functions entry point: index.handler. No request logging."""
import base64
import json
import urllib.error
import urllib.request
from uuid import UUID

ORIGINS = {'https://levmich.studio', 'https://www.levmich.studio'}
FORM_ID = '6b0fdfb9c45c070edfc9bc89'
SERVICES = {
    'vibe-site': '9008995457186846', 'website': '1796202517639',
    'branding': '1796202532330', 'app': '1796202545597',
    'bot': '1796202559670', 'other': '1796202572794',
}
CHANNELS = {'telegram': 'Telegram', 'vk': 'Р’РљРѕРЅС‚Р°РєС‚Рµ', 'phone': 'РўРµР»РµС„РѕРЅ', 'email': 'Email'}


def form_payload(payload):
    if not isinstance(payload, dict):
        raise ValueError()
    service = payload.get('service')
    contact = payload.get('contact', '').strip()
    details = payload.get('details', '').strip()
    UUID(payload['requestId'])
    if (service not in SERVICES or not 1 <= len(contact) <= 240 or len(details) > 700
            or not any(c.isalnum() for c in contact) or payload.get('website')):
        raise ValueError()
    label = CHANNELS.get(payload.get('channel'), '')
    return {
        'answer_choices_9008995457186836': [SERVICES[service]],
        'answer_short_text_9008995457340542': f'{label}: {contact}' if label else contact,
        'answer_short_text_9008995457387342': details,
    }


def handler(event, context):
    headers = {k.lower(): v for k, v in (event.get('headers') or {}).items()}
    origin = headers.get('origin', '')
    response_headers = {'Content-Type': 'application/json; charset=utf-8',
                        'Cache-Control': 'no-store', 'Vary': 'Origin'}
    if origin in ORIGINS:
        response_headers.update({'Access-Control-Allow-Origin': origin,
                                 'Access-Control-Allow-Methods': 'POST, OPTIONS',
                                 'Access-Control-Allow-Headers': 'Content-Type',
                                 'Access-Control-Max-Age': '86400'})
    def reply(status, body):
        return {'statusCode': status, 'headers': response_headers,
                'body': json.dumps(body), 'isBase64Encoded': False}
    if origin not in ORIGINS:
        return reply(403, {'ok': False})
    method = event.get('httpMethod')
    if method == 'OPTIONS':
        return reply(204, {})
    if method != 'POST':
        return reply(405, {'ok': False})
    if headers.get('content-type', '').split(';')[0] != 'application/json':
        return reply(415, {'ok': False})
    try:
        body = event.get('body') or ''
        if event.get('isBase64Encoded'):
            body = base64.b64decode(body, validate=True).decode()
        if len(body) > 16000:
            raise ValueError()
        values = form_payload(json.loads(body))
    except (AttributeError, KeyError, TypeError, ValueError):
        return reply(400, {'ok': False})
    request = urllib.request.Request(
        f'https://api.forms.yandex.net/v1/surveys/{FORM_ID}/form',
        data=json.dumps(values).encode(), headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(request, timeout=9) as upstream:
            result = json.load(upstream)
        answer_id = result.get('answer_id')
        if not isinstance(answer_id, int) or answer_id <= 0:
            return reply(502, {'ok': False})
    except (urllib.error.URLError, TimeoutError, ValueError, OSError, AttributeError):
        return reply(502, {'ok': False})
    return reply(200, {'ok': True, 'answerId': answer_id})
