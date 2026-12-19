import os,sys,sqlite3,json,io,csv,time,secrets,threading,hashlib,re,base64,traceback
from pathlib import Path
from datetime import datetime
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse,parse_qs,quote
from http.cookies import SimpleCookie
from contextlib import contextmanager
import ipaddress
os.chdir(Path(__file__).parent)
sys.path.insert(0,str(Path('vendor').absolute()))
LAN=None
if '--lan' in sys.argv:
    LAN=ipaddress.ip_interface(sys.argv[sys.argv.index('--lan')+1])
    if LAN.version!=4 or not any(LAN.network.subnet_of(ipaddress.ip_network(cidr)) for cidr in ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16']):
        raise ValueError('仅支持局域网 IPv4 网段')
ROOT=Path(os.getenv('APP_DATA','runtime/局域网数据' if LAN else 'data'))
ROOT.mkdir(exist_ok=True,parents=True)
PORT=int(os.getenv('APP_PORT','8624'))
BASE='http://127.0.0.1:'+str(PORT)
PUBLIC='http://'+str(LAN.ip)+':'+str(PORT) if LAN else BASE
COOKIE='local24'
class UserIssue(ValueError):
    def __init__(self,message,fields=None):
        super().__init__(message)
        self.fields=fields or {}

def check_fields(fields):
    if fields:raise UserIssue('请修正以下 '+str(len(fields))+' 项后再次提交。',fields)

def require(x,m='输入不符合要求，请检查后重试'):
    if not x: raise UserIssue(m)
def clean(x,n=40):
    require(isinstance(x,str) and 0<len(x.strip())<=n and '\0' not in x,'请填写完整信息并检查长度')
    return x.strip()
def uid(): return secrets.token_hex(8)
def digest(b):return hashlib.sha256(b).hexdigest()
def unpack(x): return json.loads(x)
def pack(x): return json.dumps(x,ensure_ascii=False)
def csvdata(rows):
    buf=io.StringIO(newline='')
    for row in rows:csv.writer(buf).writerow([("'" if re.match(r'^[\s]*[=\-+@]',str(v)) else '')+str(v) for v in row])
    return buf.getvalue().encode('utf-8-sig')
def file(b,t='image/png',n=''):return b,t,n
@contextmanager
def db(write=False):
    c=sqlite3.connect(ROOT/'store.db',timeout=20)
    c.row_factory=sqlite3.Row
    try:
        c.execute('begin immediate' if write else 'begin')
        yield c
        c.commit()
    finally:c.close()
def init(sql):
    with db() as c:c.executescript(sql+';pragma user_version=1;')
def serve(api,ready=None):
    class EventServer(ThreadingHTTPServer):
        # Several phones can request the scripts and map at the same time.
        request_queue_size=128
    class Request(BaseHTTPRequestHandler):
        timeout=15
        def log_message(self,*a):pass
        def do_GET(self):self.handle_api(False)
        def do_POST(self):self.handle_api(True)
        def handle_api(self,post):
            try:
                remote=self.server.server_address[0]!='127.0.0.1'
                host=self.headers.get('Host')
                require(len(self.headers.get_all('Host',[]))==1 and len(self.headers.get_all('Origin',[]))<=1,'请求来源异常')
                if remote:
                    require(LAN and ipaddress.ip_address(self.client_address[0]) in LAN.network and host==PUBLIC[7:],'仅限本地网络访问')
                else:
                    require(self.client_address[0]=='127.0.0.1' and host in (BASE[7:],'localhost:'+str(PORT)),'仅限本机访问')
                require(self.headers.get('Origin') in (None,'http://'+host),'拒绝跨站访问')
                if post:
                    require(self.headers.get('Origin')=='http://'+host and self.headers.get_content_type()=='application/json','请求来源无效')
                route=urlparse(self.path)
                if remote:
                    require(route.path in (('/join','/cancel','/read','/ack','/backup','/restore','/feedback') if post else ('/','/style.css','/ui.js','/screen.css','/guest.js','/map.js','/streets.json','/poster','/view','/favicon.ico')),'当前地址仅开放活动报名及本人站内信')
                    if route.path=='/':require(re.fullmatch('[a-f0-9]{16}',parse_qs(route.query).get('e',[''])[0]),'请扫码进入指定活动')
                cookie='guest24_'+str(PORT) if remote else COOKIE
                cookies=SimpleCookie(self.headers.get('Cookie',''))
                sid=cookies[cookie].value if cookie in cookies else ''
                new=not re.fullmatch('[a-f0-9]{48}',sid)
                if new:sid=secrets.token_hex(24)
                if route.path=='/favicon.ico':result=file(b'','image/x-icon')
                elif route.path=='/':
                    result=file(Path('web08/guest.html' if remote or 'e' in parse_qs(route.query) else 'web08/station.html' if 'desk' in parse_qs(route.query) else 'web08/index.html').read_bytes(),'text/html; charset=utf-8')
                elif route.path=='/streets.json':
                    result=file(Path('web08/streets.json.gz').read_bytes(),'application/json; charset=utf-8')
                elif route.path in ('/style.css','/ui.js','/screen.css','/guest.js','/host.js','/map.js'):
                    asset=Path('style.css') if route.path=='/style.css' else Path('web08')/route.path[1:]
                    result=file(asset.read_bytes(),'text/css' if route.path.endswith('css') else 'text/javascript; charset=utf-8')
                else:
                    if post:
                        require(self.headers.get('X-App')=='24' and not new,'浏览器未保留本场身份。请允许本站 Cookie，用原浏览器重新打开链接再提交。')
                        n=int(self.headers.get('Content-Length','0'))
                        require(0<n<=(4096 if remote else 32000),'请求过大或内容为空')
                        args=unpack(self.rfile.read(n))
                        require(type(args)==dict)
                    else:args={k:v[0] for k,v in parse_qs(route.query).items()}
                    result=api(route.path,args,digest((('guest24/' if remote else '')+sid).encode()),post)
                if not isinstance(result,tuple):result=file(pack(result).encode(),'application/json; charset=utf-8')
                status=200
            except Exception as e:
                issue=isinstance(e,UserIssue)
                message=str(e) if issue else '服务暂时无法处理，请检查输入并刷新状态后重试。'
                result=file(pack({'error':message,'fields':e.fields if issue else {}}).encode(),'application/json; charset=utf-8')
                status=400 if issue else 503
                new=False
            b,t,n=result
            self.send_response(status)
            if status==200 and (new or route.path=='/'):self.send_header('Set-Cookie',cookie+'='+sid+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000')
            self.send_header('X-Frame-Options','DENY')
            self.send_header('Cross-Origin-Resource-Policy','same-origin')
            if n:self.send_header('Content-Disposition',"attachment; filename*=UTF-8''"+quote(n))
            if status==200 and route.path=='/streets.json':self.send_header('Content-Encoding','gzip')
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Length',str(len(b)))
            self.send_header('Content-Type',t)
            self.end_headers()
            try:self.wfile.write(b)
            except OSError:pass
    srv=EventServer(('127.0.0.1',PORT),Request)
    print(BASE,flush=True)
    if LAN:
        mobile=EventServer((str(LAN.ip),PORT),Request)
        threading.Thread(target=mobile.serve_forever,daemon=True).start()
        print('手机报名仅限 '+str(LAN.network),flush=True)
    landing=ready() if ready else ''
    if '--open' in sys.argv:
        import webbrowser
        webbrowser.open(BASE+landing)
    srv.serve_forever()
