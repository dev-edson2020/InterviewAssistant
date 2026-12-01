"""Validação local com dados e áudio simulados; nenhuma solicitação chega ao Supabase."""
import base64
import hashlib
import io
import json
import re
import sys
import time
import wave
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

sys.stdout.reconfigure(encoding='utf-8')
OUTPUT = Path(__file__).resolve().parent
BASE = 'http://127.0.0.1:4200'
# O aplicativo aceita somente o host definido na configuração; todas as chamadas
# a ele são interceptadas abaixo, sem conexão de rede.
config_source = (OUTPUT.parents[1] / 'src/app/core/auth/auth-config.ts').read_text(encoding='utf-8')
SUPABASE = re.search(r"const projectUrl = '([^']+)'", config_source).group(1)
USER_ID = '11111111-1111-4111-8111-111111111111'
USER = {'id': USER_ID, 'aud': 'authenticated', 'role': 'authenticated',
        'email': 'simulacao@example.test', 'app_metadata': {}, 'user_metadata': {},
        'created_at': '2026-01-01T00:00:00Z'}
TITLES = ['Java + Spring Boot + Angular', 'Java + Spring Boot', 'C# + .NET + Angular',
          'C# + .NET', 'Angular']
PREPARATIONS = [
    {'id': f'{i:08d}-2222-4222-8222-222222222222', 'title': title + ' (simulada)',
     'summary': 'Preparação simulada', 'icon': icon, 'topics': ['general'],
     'responses': [{'count': 2}], 'sort_order': i}
    for i, (title, icon) in enumerate(zip(TITLES, ['code', 'spring-boot', 'dotnet', 'dotnet', 'angular']), 1)
]
RESPONSES = {}
for i, preparation in enumerate(PREPARATIONS, 1):
    RESPONSES[preparation['id']] = [
        {'id': f'{i:04d}{n:04d}-3333-4333-8333-333333333333',
         'title': f'{label} da preparação {i} (simulada)',
         'content': f'{label} da preparação {i}: conteúdo exclusivamente simulado.',
         'category': 'Geral', 'icon': icon, 'updated_at': '2026-01-01T00:00:00Z', 'sort_order': n}
        for n, (label, icon) in enumerate([('Apresentação', 'user'), ('Experiência', 'briefcase')], 1)
    ]

def encode(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')

token = encode({'alg': 'none', 'typ': 'JWT'}) + '.' + encode({
    'sub': USER_ID, 'session_id': 'simulada', 'exp': int(time.time()) + 3600}) + '.x'
session = {'access_token': token, 'refresh_token': 'simulada', 'token_type': 'bearer',
           'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'user': USER}
buffer = io.BytesIO()
with wave.open(buffer, 'wb') as wav:
    wav.setnchannels(1)
    wav.setsampwidth(2)
    wav.setframerate(8000)
    wav.writeframes(b'\0\0' * 8000 * 120)
SOUND = buffer.getvalue()
blocked_mutations = []
blocked_network = []

def mock(route):
    request = route.request
    parsed = urlsplit(request.url)
    path, query, method = parsed.path, parse_qs(parsed.query), request.method
    if parsed.hostname in ('127.0.0.1', 'localhost'):
        if path.endswith('/auth-config.local.json'):
            route.fulfill(json={'supabaseUrl': SUPABASE, 'publishableKey': 'sb_publishable_simulada'})
        elif method in ('GET', 'HEAD'):
            route.continue_()
        else:
            blocked_mutations.append((method, path))
            route.abort()
        return
    if parsed.hostname != urlsplit(SUPABASE).hostname:
        blocked_network.append(parsed.hostname)
        route.abort()
        return
    if path.endswith('/auth/v1/user') and method == 'GET':
        route.fulfill(json=USER)
    elif path.endswith('/rpc/interview_import_examples') and method == 'POST':
        # Resposta enlatada: o RPC nunca é executado nem grava dados.
        route.fulfill(json=[])
    elif path.endswith('/rpc/interview_audio_library') and method == 'POST':
        prep_id = request.post_data_json.get('p_preparation')
        items = RESPONSES.get(prep_id, [])
        route.fulfill(json=[{'response_id': r['id'], 'state': 'ready',
                             'storage_path': r['id'] + '.wav', 'duration_seconds': 120,
                             'error_message': None} for r in items])
    elif path.endswith('/interview_audio_jobs') and method == 'GET':
        prep_id = query.get('preparation_id', ['eq.'])[0].removeprefix('eq.')
        route.fulfill(json=[{'storage_path': r['id'] + '.wav',
                             'source_hash': '\\x' + hashlib.sha256(r['content'].encode()).hexdigest()}
                            for r in RESPONSES.get(prep_id, [])])
    elif path.endswith('/interview_deletions') or path.endswith('/interview_user_audio_preferences'):
        if method == 'GET':
            route.fulfill(json=None)
        else:
            blocked_mutations.append((method, path))
            route.fulfill(status=403, json={'message': 'Mutação bloqueada na simulação'})
    elif '/storage/v1/object/sign/' in path and method == 'POST':
        route.fulfill(json={'signedURL': '/object/sign/interview-audios/simulado.wav?token=simulado'})
    elif path.endswith('.wav') and method == 'GET':
        route.fulfill(body=SOUND, content_type='audio/wav')
    elif path.endswith('/responses') and method == 'GET':
        prep_id = query.get('preparation_id', ['eq.'])[0].removeprefix('eq.')
        route.fulfill(json=RESPONSES.get(prep_id, []))
    elif path.endswith('/preparations') and method == 'GET':
        prep_id = query.get('id', [''])[0].removeprefix('eq.')
        route.fulfill(json=next((p for p in PREPARATIONS if p['id'] == prep_id), None)
                      if prep_id else PREPARATIONS)
    elif method not in ('GET', 'HEAD'):
        blocked_mutations.append((method, path))
        route.fulfill(status=403, json={'message': 'Mutação bloqueada na simulação'})
    else:
        route.fulfill(json=[])

def assert_geometry(page):
    geometry = page.evaluate('''() => {
      const player = document.querySelector('.persistent-player').getBoundingClientRect();
      const nav = document.querySelector('.app-navigation').getBoundingClientRect();
      return {playerTop: player.top, playerBottom: player.bottom, navTop: nav.top,
              navBottom: nav.bottom, viewport: innerHeight,
              overflow: document.documentElement.scrollWidth > innerWidth};
    }''')
    assert geometry['playerBottom'] <= geometry['navTop'] + 1, geometry
    assert geometry['navBottom'] <= geometry['viewport'] + 1, geometry
    assert not geometry['overflow'], geometry
    return geometry

def screen(page, name):
    page.screenshot(path=str(OUTPUT / f'{name}-simulada-390x844.png'))
    print('CAPTURA:', name)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',
                                headless=True, args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    context = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1,
                                  service_workers='block')
    context.add_init_script('localStorage.setItem("interview-assistant-auth", ' + json.dumps(json.dumps(session)) + ');')
    context.add_init_script('''(() => {
      const create = Document.prototype.createElement;
      Document.prototype.createElement = function(...args) {
        const element = create.apply(this, args);
        if (String(args[0]).toLowerCase() === 'audio') window.__simulatedTestAudio = element;
        return element;
      };
    })();''')
    context.route('**/*', mock)
    page = context.new_page()
    page.goto(BASE, wait_until='networkidle', timeout=30000)
    nav = page.locator('nav[aria-label="Navegação principal"]')
    expect(page.locator('main.home')).to_be_visible()
    expect(page.locator('.home-preparation')).to_contain_text(PREPARATIONS[0]['title'])
    expect(page.locator('.home-audio')).to_contain_text('Gerenciamento de Áudios')
    expect(page.locator('.home-audio')).to_contain_text('Atualizados')
    expect(page.locator('.home-audio')).to_contain_text('Alterados')
    expect(page.locator('.home-audio')).to_contain_text('Total')
    expect(page.locator('.home-audio__button')).to_have_text('⟳ Regenerar áudios', use_inner_text=True)
    expect(page.locator('.home-responses')).to_contain_text(RESPONSES[PREPARATIONS[0]['id']][0]['title'])
    expect(nav.get_by_text('Início', exact=True).locator('..')).to_have_attribute('aria-current', 'page')
    screen(page, 'inicio')

    nav.get_by_text('Preparações', exact=True).click()
    expect(page.locator('main.preparations')).to_be_visible()
    expect(page.locator('.preparation-card')).to_have_count(5)
    for prep in PREPARATIONS:
        expect(page.locator(f'.preparation-card[data-preparation="{prep["id"]}"]')).to_contain_text(prep['title'])
    expect(page.locator('.home-audio')).to_have_count(0)
    expect(page.locator('.response-card')).to_have_count(0)
    expect(nav.get_by_text('Preparações', exact=True).locator('..')).to_have_attribute('aria-current', 'page')
    screen(page, 'preparacoes')

    chosen = PREPARATIONS[1]
    chosen_responses = RESPONSES[chosen['id']]
    page.locator(f'.preparation-card[data-preparation="{chosen["id"]}"]').click()
    expect(page.locator('main.response-page')).to_be_visible()
    expect(page.locator('#response-page-title')).to_have_text(chosen['title'])
    expect(page.locator('.response-card')).to_have_count(2)
    expect(page.locator('.response-card').first).to_contain_text(chosen_responses[0]['title'])
    expect(page.locator('.response-card').first).to_contain_text(chosen_responses[0]['content'])
    expect(page.locator('.response-card__icon')).to_have_count(2)
    expect(page.locator('.response-card__play')).to_have_count(2)
    expect(page.locator('.response-card .card-menu-trigger')).to_have_count(2)
    expect(nav.get_by_text('Respostas', exact=True).locator('..')).to_have_attribute('aria-current', 'page')
    screen(page, 'respostas')

    page.get_by_role('link', name='Voltar às preparações').first.click()
    expect(page.locator('main.preparations')).to_be_visible()
    expect(page.locator('.preparation-card')).to_have_count(5)
    nav.get_by_text('Respostas', exact=True).click()
    expect(page.locator('main.response-page')).to_be_visible()
    expect(page.locator('#response-page-title')).to_have_text(chosen['title'])
    expect(page.locator('.response-card').first).to_contain_text(chosen_responses[0]['title'])

    page.locator('.response-card__play').first.click()
    player = page.locator('.persistent-player')
    expect(player).to_be_visible()
    expect(player).to_contain_text('Reproduzindo')
    assert page.evaluate("!!window.__simulatedTestAudio && !window.__simulatedTestAudio.paused")
    started = page.evaluate("window.__simulatedTestAudio.currentTime")
    page.wait_for_function('(start) => window.__simulatedTestAudio.currentTime > start', arg=started, timeout=10000)
    print('PLAYER SIMULADO:', assert_geometry(page))

    end_selectors = {'Início': '.home-responses__all',
                     'Preparações': '.preparation-item:last-child',
                     'Respostas': '.response-card:last-child',
                     'Ajustes': 'main.settings > button:last-child'}
    for name, selector in [('Ajustes', 'main.settings'), ('Início', 'main.home'),
                           ('Preparações', 'main.preparations'), ('Respostas', 'main.response-page'),
                           ('Ajustes', 'main.settings')]:
        before_navigation = page.evaluate('window.__simulatedTestAudio.currentTime')
        nav.get_by_text(name, exact=True).click()
        expect(page.locator(selector)).to_be_visible()
        expect(player).to_have_count(1)
        expect(player).to_contain_text('Reproduzindo')
        assert page.evaluate("!!window.__simulatedTestAudio && !window.__simulatedTestAudio.paused")
        page.wait_for_function('(start) => window.__simulatedTestAudio.currentTime > start',
                               arg=before_navigation, timeout=10000)
        assert_geometry(page)
        page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
        page.wait_for_timeout(200)
        bounds = page.evaluate('''selector => ({
          lastBottom: document.querySelector(selector).getBoundingClientRect().bottom,
          playerTop: document.querySelector('.persistent-player').getBoundingClientRect().top,
          scrollTop: window.scrollY
        })''', end_selectors[name])
        print('CONTEÚDO FINAL E PLAYER:', name, bounds)
        assert bounds['lastBottom'] <= bounds['playerTop'] + 1, (name, bounds)
        if name == 'Início':
            expect(page.locator('.home-preparation')).to_contain_text(chosen['title'])
            expect(page.locator('.home-responses')).to_contain_text(chosen_responses[0]['title'])
        if name == 'Respostas':
            expect(page.locator('#response-page-title')).to_have_text(chosen['title'])
            expect(page.locator('.response-card').first).to_contain_text(chosen_responses[0]['title'])
        print('CONTEÚDO E PLAYER OK:', name)

    expect(page.locator('main.settings h1')).to_have_text('Configurações')
    expect(page.locator('#audio-management-title')).to_have_text('Gerenciamento de áudios')
    before_return = page.evaluate('window.__simulatedTestAudio.currentTime')
    page.get_by_role('link', name=re.compile('Voltar às preparações')).click()
    expect(page.locator('main.preparations')).to_be_visible()
    expect(page.locator('.preparation-card')).to_have_count(5)
    expect(player).to_have_count(1)
    expect(player).to_contain_text('Reproduzindo')
    page.wait_for_function('(start) => window.__simulatedTestAudio.currentTime > start',
                           arg=before_return, timeout=10000)
    assert_geometry(page)
    nav.get_by_text('Ajustes', exact=True).click()
    expect(page.locator('main.settings h1')).to_have_text('Configurações')
    expect(player).to_contain_text('Reproduzindo')
    page.evaluate('window.scrollTo(0, 0)')
    print('RETORNO DE AJUSTES E PLAYER: OK')
    screen(page, 'ajustes')
    assert not blocked_mutations, f'Foram tentadas mutações: {blocked_mutations}'
    assert not blocked_network, f'Foram bloqueados outros hosts externos: {blocked_network}'
    print('RESULTADO: quatro áreas e player verificados com dados e áudio SIMULADOS; nenhuma chamada externa.')
    context.close()
    browser.close()
