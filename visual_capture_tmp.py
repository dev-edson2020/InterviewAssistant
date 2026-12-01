import json, time, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path('screenshots/validacao-visual'); out.mkdir(parents=True, exist_ok=True)
user={'id':'11111111-1111-4111-8111-111111111111','aud':'authenticated','role':'authenticated','email':'demo@example.test','app_metadata':{},'user_metadata':{},'created_at':'2026-01-01T00:00:00Z'}
def enc(x): return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
token=enc({'alg':'none','typ':'JWT'})+'.'+enc({'sub':user['id'],'session_id':'visual-test','exp':int(time.time())+3600})+'.x'
session={'access_token':token,'refresh_token':'visual-test','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':user}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--no-sandbox'])
 for w,h in [(360,800),(390,844),(412,915),(1440,900)]:
  for name,path in [('login','/login'),('preparacoes','/'),('respostas','/preparations/java-spring-angular/responses'),('editor','/preparations/java-spring-angular/responses/new'),('configuracoes','/configuracoes')]:
   ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1)
   if name!='login':
    ctx.add_init_script('localStorage.setItem("interview-assistant-auth", '+json.dumps(json.dumps(session))+');')
    def mock(route):
     url=route.request.url
     if '/auth/v1/user' in url: route.fulfill(status=200,json=user)
     elif '/rpc/' in url: route.fulfill(status=404,json={'code':'PGRST202','message':'mock'})
     else: route.fulfill(status=200,json=[])
    ctx.route('https://bvhoxbqroxqvslbibdvr.supabase.co/**',mock)
    ctx.route('**/auth-config.local.json',lambda route:route.fulfill(status=200,json={'supabaseUrl':'https://bvhoxbqroxqvslbibdvr.supabase.co','publishableKey':'sb_publishable_visualtest'}))
   else:
    ctx.route('https://bvhoxbqroxqvslbibdvr.supabase.co/**',lambda route:route.abort())
   page=ctx.new_page(); page.goto('http://127.0.0.1:4200'+path,wait_until='networkidle',timeout=30000)
   page.screenshot(path=str(out / f'{name}-{w}x{h}.png'),full_page=True)
   print(name,w,h,'url:',page.url,'title:',page.title(),'h1:',page.locator('h1').all_text_contents(),'horizontal:',page.evaluate('document.documentElement.scrollWidth > innerWidth'))
   ctx.close()
 browser.close()
