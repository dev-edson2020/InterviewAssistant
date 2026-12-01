"""Captura isolada: todos os dados e o áudio são simulados; bloqueia redes externas."""
import base64
import hashlib
import io
import json
import sys
import time
import wave
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding='utf-8')
OUTPUT = Path(__file__).resolve().parent
BASE = 'http://127.0.0.1:4200'
SUPABASE = 'https://bvhoxbqroxqvslbibdvr.supabase.co'  # URL validada pelo app; todas as chamadas são interceptadas.
USER_ID = '11111111-1111-4111-8111-111111111111'
PREP_ID = '22222222-2222-4222-8222-222222222222'
USER = {'id': USER_ID, 'aud': 'authenticated', 'role': 'authenticated',
        'email': 'simulacao@example.test', 'app_metadata': {}, 'user_metadata': {},
        'created_at': '2026-01-01T00:00:00Z'}
PREP = {'id': PREP_ID, 'title': 'Preparação simulada', 'summary': 'Somente para captura',
        'icon': 'code', 'topics': ['general'], 'responses': [{'count': 4}]}
RESPONSES = [
    {'id': f'{n:08d}-3333-4333-8333-333333333333', 'title': title,
     'content': content, 'category': 'Geral', 'icon': icon,
     'updated_at': '2026-01-01T00:00:00Z', 'sort_order': n}
    for n, title, content, icon in [
        (1, 'Sobre mim (simulado)', 'Apresentação profissional e trajetória simulada.', 'user'),
        (2, 'Experiência (simulada)', 'Principais experiências e projetos de exemplo.', 'briefcase'),
        (3, 'APIs REST (simulado)', 'Conceitos, práticas e segurança de exemplo.', 'code'),
        (4, 'Angular (simulado)', 'Arquitetura e serviços de exemplo.', 'code'),
    ]
]
def digest(text):
    return '\\x' + hashlib.sha256(text.encode()).hexdigest()

LIBRARY = [{'response_id': item['id'], 'state': 'ready', 'storage_path': f'{idx}.wav',
            'duration_seconds': 15, 'error_message': None}
           for idx, item in enumerate(RESPONSES[:3])]
HASHES = [{'storage_path': f'{idx}.wav',
           'source_hash': digest(item['content'] if idx < 2 else 'Texto anterior simulado')}
          for idx, item in enumerate(RESPONSES[:3])]

def encoded(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')

token = encoded({'alg': 'none', 'typ': 'JWT'}) + '.' + encoded({
    'sub': USER_ID, 'session_id': 'simulated', 'exp': int(time.time()) + 3600}) + '.x'
session = {'access_token': token, 'refresh_token': 'simulated', 'token_type': 'bearer',
           'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'user': USER}
buffer = io.BytesIO()
with wave.open(buffer, 'wb') as wav:
    wav.setnchannels(1)
    wav.setsampwidth(2)
    wav.setframerate(8000)
    wav.writeframes(b'\0\0' * 8000 * 120)
SOUND = buffer.getvalue()

def mock(route):
    request = route.request
    parsed = urlsplit(request.url)
    path = parsed.path
    if parsed.hostname in ('127.0.0.1', 'localhost'):
        if path.endswith('/auth-config.local.json'):
            route.fulfill(json={'supabaseUrl': SUPABASE, 'publishableKey': 'sb_publishable_simulated'})
        else:
            route.continue_()
        return
    if parsed.hostname != urlsplit(SUPABASE).hostname:
        print('EXTERNAL BLOCKED:', parsed.hostname)
        route.abort()
        return
    if path.endswith('/auth/v1/user'):
        route.fulfill(json=USER)
    elif path.endswith('/rpc/interview_audio_library'):
        route.fulfill(json=LIBRARY)
    elif path.endswith('/interview_audio_jobs'):
        route.fulfill(json=HASHES)
    elif path.endswith('/interview_deletions') or path.endswith('/interview_user_audio_preferences'):
        route.fulfill(json=None)
    elif '/storage/v1/object/sign/' in path and request.method == 'POST':
        route.fulfill(json={'signedURL': '/object/sign/interview-audios/0.wav?token=simulated'})
    elif path.endswith('.wav'):
        route.fulfill(body=SOUND, content_type='audio/wav')
    elif path.endswith('/responses'):
        route.fulfill(json=RESPONSES)
    elif path.endswith('/preparations'):
        route.fulfill(json=PREP if 'id=eq.' in parsed.query else [PREP])
    elif path.endswith('/rpc/interview_import_examples'):
        route.fulfill(status=404, json={'code': 'PGRST202', 'message': 'simulado'})
    elif request.method not in ('GET', 'HEAD'):
        print('MUTATION BLOCKED:', path)
        route.fulfill(status=403, json={'message': 'Operação bloqueada pela simulação'})
    else:
        route.fulfill(json=[])

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',
                                headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    for width, height in [(360, 800), (390, 844), (412, 915), (1440, 900)]:
        context = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1,
                                      service_workers='block')
        context.add_init_script('localStorage.setItem("interview-assistant-auth", ' + json.dumps(json.dumps(session)) + ');')
        context.route('**/*', mock)
        page = context.new_page()
        page.goto(BASE, wait_until='networkidle', timeout=30000)
        page.get_by_text('Preparação simulada', exact=True).first.wait_for(timeout=15000)
        page.wait_for_timeout(1000)
        page.screenshot(path=str(OUTPUT / f'inicio-simulado-{width}x{height}.png'))
        print('SCREENSHOT', width, height, 'URL', page.url, 'HORIZONTAL_OVERFLOW',
              page.evaluate('document.documentElement.scrollWidth > innerWidth'))
        print('NAV:', page.locator('nav[aria-label="Navegação principal"]').inner_text().replace('\n', ' | '))
        print('BODY:', page.locator('body').inner_text().replace('\n', ' | ')[:1300])
        if width == 390:
            nav = page.locator('nav[aria-label="Navegação principal"]')
            print('ACTIVE HOME:', nav.get_by_text('Início', exact=True).locator('..').get_attribute('aria-current'))
            page.get_by_role('button', name='Regenerar áudios', exact=True).click()
            dialog = page.get_by_role('dialog')
            assert 'Regenerar áudios?' in dialog.inner_text()
            dialog.get_by_role('button', name='Cancelar').click()
            print('BATCH: confirmação aberta e cancelada; nenhuma geração enviada')
            page.get_by_role('button', name='Opções de Sobre mim (simulado)').click()
            dialog = page.get_by_role('dialog')
            print('MENU:', dialog.inner_text().replace('\n', ' | '))
            assert 'Editar resposta' in dialog.inner_text() and 'Visualizar resposta' in dialog.inner_text()
            dialog.get_by_role('button', name='Cancelar').click()
            page.get_by_role('button', name='Reproduzir Sobre mim (simulado)').click()
            player = page.locator('.persistent-player')
            player.wait_for(timeout=10000)
            page.get_by_text('Reproduzindo', exact=True).first.wait_for(timeout=10000)
            print('SIMULATED PLAYER:', player.inner_text().replace('\n', ' | '))
            bounds = page.evaluate('''() => {
              const player = document.querySelector('.persistent-player').getBoundingClientRect();
              const nav = document.querySelector('.app-navigation').getBoundingClientRect();
              return {playerTop: player.top, playerBottom: player.bottom, navTop: nav.top};
            }''')
            print('SIMULATED PLAYER GEOMETRY:', bounds)
            assert bounds['playerBottom'] <= bounds['navTop'] + 1, 'Navegação sobrepõe controles do player'
            page.screenshot(path=str(OUTPUT / 'player-simulado-390x844.png'))
            for name in ('Preparações', 'Respostas', 'Ajustes', 'Início'):
                nav.get_by_text(name, exact=True).click()
                page.wait_for_timeout(800)
                print('NAVIGATION', name, page.url)
                assert player.count() == 1 and 'Reproduzindo' in player.inner_text(), 'Player não permaneceu em reprodução'
        context.close()
    browser.close()
