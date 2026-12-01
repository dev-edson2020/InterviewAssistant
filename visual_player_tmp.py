import json,time,base64,hashlib,io,wave
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('screenshots/conclusao-final');out.mkdir(parents=True,exist_ok=True)
uid='11111111-1111-4111-8111-111111111111'; prep='22222222-2222-4222-8222-222222222222'; rid='33333333-3333-4333-8333-333333333333'; answer='Exemplo de audio simulado para validar a interface.'
def enc(v): return base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
user={'id':uid,'aud':'authenticated','role':'authenticated','email':'demo@example.test','app_metadata':{},'user_metadata':{},'created_at':'2026-01-01T00:00:00Z'}
token=enc({'alg':'none'})+'.'+enc({'sub':uid,'session_id':'visual-test','exp':int(time.time())+3600})+'.x'
session={'access_token':token,'refresh_token':'visual-test','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':user}
buf=io.BytesIO()
with wave.open(buf,'wb') as wav: wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(8000);wav.writeframes(b'\0\0'*80000)
sound=buf.getvalue(); digest='\\x'+hashlib.sha256(answer.encode()).hexdigest()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 ctx=browser.new_context(viewport={'width':390,'height':844});ctx.add_init_script('localStorage.setItem("interview-assistant-auth", '+json.dumps(json.dumps(session))+');')
 ctx.route('**/auth-config.local.json',lambda route:route.fulfill(status=200,json={'supabaseUrl':'https://bvhoxbqroxqvslbibdvr.supabase.co','publishableKey':'sb_publishable_visualtest'}))
 def mock(route):
  u=route.request.url
  if '/auth/v1/user' in u: route.fulfill(status=200,json=user)
  elif '/storage/v1/object/sign/' in u and route.request.method == 'POST': route.fulfill(status=200,json={'signedURL':'/object/sign/interview-audios/demo.wav?token=demo'})
  elif '/storage/v1/object/sign' in u or 'demo.wav' in u: route.fulfill(status=200,body=sound,content_type='audio/wav')
  elif '/rpc/interview_audio_library' in u: route.fulfill(status=200,json=[{'response_id':rid,'state':'ready','storage_path':'demo.wav','duration_seconds':10,'error_message':None},{'response_id':'44444444-4444-4444-8444-444444444444','state':'ready','storage_path':'old.wav','duration_seconds':10,'error_message':None}])
  elif '/interview_audio_jobs?' in u: route.fulfill(status=200,json=[{'storage_path':'demo.wav','source_hash':digest},{'storage_path':'old.wav','source_hash':digest}])
  elif '/interview_deletions?' in u: route.fulfill(status=200,json=None)
  elif '/responses?' in u: route.fulfill(status=200,json=[{'id':rid,'title':'Resposta de teste','content':answer,'category':'Geral','icon':'code','updated_at':'2026-01-01T00:00:00Z'},{'id':'44444444-4444-4444-8444-444444444444','title':'Resposta alterada','content':'Texto alterado','category':'Geral','icon':'code','updated_at':'2026-01-01T00:00:00Z'},{'id':'55555555-5555-4555-8555-555555555555','title':'Sem audio','content':'Texto novo','category':'Geral','icon':'code','updated_at':'2026-01-01T00:00:00Z'}])
  elif '/preparations?' in u:
   data={'id':prep,'title':'Preparacao de teste','summary':'Demonstracao','icon':'code','topics':['general']}
   route.fulfill(status=200,json=data if 'id=eq.' in u else [data])
  elif '/interview_user_audio_preferences?' in u: route.fulfill(status=200,json=None)
  else: route.fulfill(status=200,json=[])
 ctx.route('https://bvhoxbqroxqvslbibdvr.supabase.co/**',mock)
 page=ctx.new_page();page.goto('http://127.0.0.1:4200/preparations/'+prep+'/responses',wait_until='networkidle',timeout=30000)
 page.locator('.response-card__play').first.wait_for(timeout=15000);page.locator('.response-card__play').first.click();page.locator('.persistent-player').wait_for(timeout=15000)
 page.get_by_text('Reproduzindo', exact=True).first.wait_for(timeout=10000);print('Player:',page.locator('.persistent-player').inner_text());print('metrics:',page.locator('.audio-batch__metrics').inner_text()); assert '1' in page.locator('.audio-batch__metrics').inner_text(); assert '3' in page.locator('.audio-batch__metrics').inner_text()
 page.screenshot(path=str(out/'player-simulado-390x844.png'))
 page.locator('.app-navigation a').last.click();page.wait_for_url('**/configuracoes');print('Navegou:',page.url,'player persiste:',page.locator('.persistent-player').count()); assert page.locator('.persistent-player').count() == 1; assert 'Reproduzindo' in page.locator('.persistent-player').inner_text();page.locator('select').first.select_option(prep);page.get_by_text('Total: 3',exact=False).first.wait_for(timeout=10000);print('configuracoes:',page.locator('.settings__section').first.inner_text());assert 'Alterados: 1' in page.locator('.settings__section').first.inner_text();page.screenshot(path=str(out/'player-configuracoes-simulado-390x844.png'));page.evaluate('window.scrollTo(0,document.body.scrollHeight)');print('espacamento:',page.evaluate("JSON.stringify({content:document.querySelector('.settings > button:last-child').getBoundingClientRect().bottom, player:document.querySelector('.persistent-player').getBoundingClientRect().top, nav:document.querySelector('.app-navigation').getBoundingClientRect().top})"))
 ctx.close();browser.close()
