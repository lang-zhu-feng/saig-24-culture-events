from core import *
import ledger
import validation08 as validation
import qrcode
from PIL import Image,ImageDraw,ImageFont,PngImagePlugin
init('''
create table if not exists events(id text primary key,owner text,doc text,ended real,report text);
create table if not exists submissions(owner text,request text,ev text,primary key(owner,request));
create table if not exists versions(id text,v integer,doc text,primary key(id,v));
create table if not exists tickets(id text primary key,ev text,sid text,nick text,state text,created real,arrived real);
create unique index if not exists one_ticket on tickets(ev,sid) where state='active';
create table if not exists inbox(ticket text,v integer,due real,state text,body text,sent real,seen real,primary key(ticket,v))
''')
ledger.migrate()
PERSONAL={'/join','/cancel','/read','/ack','/feedback','/backup','/restore'}
STATION={'/claim','/station','/lookup','/verify'}
def spec(a,key,v,used=0):
    title,place,date,stamp,cap,budget,delay,action,material,cost,extra,staff,required,total,point,plan,copy=validation.event(a,used)
    agenda=[['集合签到、说明路线与边界',10,'领队、助教'],['观察沿街细节，两人结伴',20,'领队'],[action,35,'带队老师'],['自愿分享，交流创作过程',20,'带队老师'],['点名、清理物料并离场',5,'助教']]
    plan=clean(plan or '面向本地文化爱好者。'+action+'，每人完成一份街区观察记录。领队先确认场地许可和步行路线，避开车流、不堵门、不拍行人。助教备急救包、饮用水，天气预警则延期并在站内通知。',600)
    copy=clean(copy or f'邀你参加「{title}」！用 90 分钟{action}。欢迎零基础参加，结伴出发，留下你眼中的江岸。',400)
    return dict(point=point,unit=cost,extra=extra,staff=staff,required=required,id=key,v=v,title=title,place=place,date=date,stamp=stamp,cap=cap,budget=budget,delay=delay,agenda=agenda,plan=plan,copy=copy,total=total,material=f'{material} {cap} 份 × {cost} 元，备用耗材与急救补给 24 元，场地及其他固定费用 {extra} 元',link=PUBLIC+'/?e='+key)
def schedule(c,t,d):
    now=time.time()
    when=now+d['delay'] if d['delay'] else max(now,d['stamp']-3600)
    msg=f"「{d['title']}」将于 {d['date'].replace('T',' ')} 开始。集合地点为 {d['place']}。请提前十分钟到达。如临时有变，请在此页取消。"
    if d.get('point'):msg+=f" 公开集合点（纬度、经度）{d['point']['lat']:.6f}, {d['point']['lng']:.6f}，请查看本页地图。"
    c.execute('insert into inbox values(?,?,?,?,?,null,null)',(t,d['v'],min(when,d['stamp']),'pending',msg))
def deliver():
    with db(True) as c:
        now=time.time()
        c.execute('''update inbox set state='sent',sent=? where state='pending' and due<=? and exists
        (select 1 from tickets t join events e on e.id=t.ev where t.id=inbox.ticket and t.state='active'
        and e.ended is null and json_extract(e.doc,'$.v')=inbox.v)''',(now,now))
        c.execute("delete from desks where expires<=?",(now,))
        for row in c.execute("select id,doc from events where ended is null and json_extract(doc,'$.stamp')+5400<?",(now-604800,)).fetchall():
            report=ledger.closeout(c,unpack(row['doc']),stats(c,row['id']),{})
            report['auto']=True
            c.execute('update events set ended=?,report=? where id=?',(now-604801,pack(report),row['id']))
        c.execute("delete from tickets where ev in (select id from events where ended<?)",(now-604800,))
def ticker():
    while True:
        try:deliver()
        except sqlite3.Error:print('站内信投递暂缓，下轮自动重试',flush=True)
        time.sleep(.7)
def poster(d):
    im=Image.new('RGB',(1260,1782),'#522248')
    draw=ImageDraw.Draw(im)
    peach='#ffce8e'
    white='#fff8ea'
    def line(y,text,size,ink=white,x=85,width=1090):
        while True:
            f=ImageFont.truetype('msyhbd.ttc',size)
            if f.getlength(text)<=width:break
            size-=1
        draw.text((x,y),text,font=f,fill=ink,anchor='lt')
    line(90,'江岸活动    /    WORKSHOP     0'+str(d['v']),38,peach)
    line(210,d['title'],107)
    line(365,'街区观察   ·   90 分钟   ·   限 '+str(d['cap'])+' 人',48,peach)
    draw.ellipse((752,530,1110,888),fill='#ed8456')
    for i in range(6):
        x=-55+i*239
        y=680+(i%3)*57
        draw.rounded_rectangle((x,y,x+216,1330),radius=106,fill=peach if i%2 else '#cb6366')
        draw.rounded_rectangle((x+36,y+54,x+180,1330),radius=72,fill='#522248')
    draw.rectangle((0,1080,1260,1782),fill=white)
    line(1160,d['date'].replace('T','  '),53,'#522248',85,690)
    line(1270,d['place'],48,'#522248',85,690)
    line(1380,(f"集合点  {d['point']['lat']:.6f}, {d['point']['lng']:.6f}" if d.get('point') else '请按集合地点说明到场'),35,'#853760',85,690)
    line(1485,('扫码报名' if LAN else '本机报名')+'   /   站内信提醒',38,'#853760',85,690)
    line(1610,d['link'],28,'#522248',85,690)
    qr=qrcode.make(d['link'],box_size=9,border=4).convert('RGB')
    im.paste(qr,(1000-qr.width//2,1330-qr.height//2))
    line(1610,'AI生成',90,'#522248',855,370)
    buff=io.BytesIO()
    meta=PngImagePlugin.PngInfo()
    pid=d['id']+'-'+str(d['v'])
    meta.add_itxt('AIGC',pack({'AIGC':dict(Label='1',ContentProducer='Street24',ProduceID=pid,ReservedCode1='',ContentPropagator='Street24',PropagateID=pid,ReservedCode2='')}))
    im.save(buff,'PNG',pnginfo=meta,dpi=(300,300))
    return buff.getvalue()
def one(c,key,sid,owner=False):
    r=c.execute('select * from events where id=?',(key,)).fetchone()
    require(r and (not owner or r['owner']==sid),'未找到活动或本会话无管理权限')
    return r,dict(unpack(r['doc']),link=PUBLIC+'/?e='+key)
def stats(c,key):
    return [dict(r) for r in c.execute('select id,nick,state,arrived from tickets where ev=? order by created',(key,))]
def savecode(d):
    if LAN:
        root=ROOT.parent
        if (root/'手机报名.png').exists() or (root/'现场.md').exists():
            root=root/('场次-'+d['id'])
            root.mkdir(exist_ok=True)
        qr=qrcode.make(d['link'],box_size=16,border=5)
        qr.save(root/'手机报名.png')
        (root/'现场.md').write_text(f"""# 江岸活动报名

电脑主办页 {BASE}/ 。使用刚刚自动打开的浏览器，已自动选中本场。如重开请选择「{d['title']}」。

手机与电脑在同一受信任局域网，扫码打开「手机报名.png」或直接访问 {d['link']} 。请用本场昵称，勾选用途后报名。保留原浏览器页面，{'等待约 '+str(d['delay'])+' 秒' if d['delay'] else '在活动前一小时'}查看站内信并确认已读。提醒不会作为短信或微信发出。

主办页点击「刷新报名」，核对凭证尾号和提醒状态，点击「签到」，在活动结束后生成小结。不要将参与者信息公开展示。结束后可清理报名及消息。

局域网模式仅监听 {LAN.ip} 与电脑本机，来源网段限制为 {LAN.network} 。未调整防火墙。如果无法连通请核对网络隔离、本机地址和端口，或在电脑独立会话访问本机地址 {BASE}/?e={d['id']} 查看本场报名页。程序退出后本次地址不可用。同地址、端口与原库重启后，原场次继续使用原二维码。

停止服务请在服务窗口按 Ctrl+C，若后台启动可在 PowerShell 核对进程 {os.getpid()} 的命令行为本题 app.py 后执行 Stop-Process -Id {os.getpid()}。
""",encoding='utf8')
        print('公开报名地址 '+d['link'],flush=True)
def api(path,a,sid,post):
    key=a.get('id','')
    if not post:
        with db() as c:
            if path=='/list':return [unpack(r[0]) for r in c.execute('select doc from events where owner=? order by rowid desc',(sid,))]
            r,d=one(c,key,sid,path=='/admin')
            if path=='/poster':return file(poster(d),'image/png','报名海报.png' if a.get('download') else '')
            require(path in ['/view','/admin'])
            people=stats(c,key)
            now=time.time()
            obj=dict(d=d,ended=r['ended'],used=sum(t['state']=='active' for t in people),
                     now=now,closed=now>=d['stamp'] or bool(r['ended']))
            if path=='/admin':
                ledger.roster(c,d,people)
                ready=[x[0] for x in c.execute('select item from preparation where ev=? and v=?',(key,d['v']))]
                return dict(**obj,station=ledger.station_state(c,key),tickets=people,ready=ready,ratings=ledger.ratings(c,key),
                            report=unpack(r['report']) if r['report'] else None)
            obj['d']={k:d[k] for k in ('id','title','v','cap','date','place','copy','link','agenda','stamp')}
            obj['d']['point']=d.get('point')
            ticket=c.execute("select id,nick,arrived,created from tickets where ev=? and sid=? and state='active'",(key,sid)).fetchone()
            if ticket:
                m=c.execute('select state,body,sent,seen,due from inbox where ticket=? and v=?',(ticket[0],d['v'])).fetchone()
                obj['mine']=dict(ticket)
                ledger.attendee_state(c,ticket,obj)
                if m:obj['message']=dict(m) if m[0] in ('sent','seen') else dict(state=m[0],due=m[4])
            return obj
    with db(True) as c:
        if path=='/setup':
            require(LAN and c.execute("update events set owner=? where id=? and owner=?",(sid,key,'init-'+digest(clean(a['token'],60).encode()))).rowcount==1,'初始会话已使用')
            return dict(id=key)
        if path=='/create':
            request=a.get('createKey')
            if request:
                require(isinstance(request,str) and re.fullmatch('[0-9a-f]{32}',request))
                prior=c.execute('select ev from submissions where owner=? and request=?',(sid,request)).fetchone()
                if prior:return one(c,prior[0],sid,True)[1]
            key=uid()
            d=spec(a,key,1)
            c.execute('insert into events values(?,?,?,null,null)',(key,sid,pack(d)))
            c.execute('insert into versions values(?,?,?)',(key,1,pack(d)))
            if request:c.execute('insert into submissions values(?,?,?)',(sid,request,key))
            savecode(d)
            return d
        r,d=one(c,key,sid,path not in PERSONAL|STATION)
        if path in STATION|{'/invite','/revoke'}:return ledger.station(c,path,a,sid,r,d)
        if path=='/clear':
            require(r['ended'],'须先结束活动')
            c.execute('delete from inbox where ticket in (select id from tickets where ev=?)',(key,))
            c.execute('delete from tickets where ev=?',(key,))
            return {}
        require(not r['ended'],'活动已结束，记录已封存')
        require(a.get('v')==d['v'],'活动已经变更，刷新后再确认')
        now=time.time()
        people=stats(c,key)
        active=[t for t in people if t['state']=='active']
        mine=c.execute("select id,arrived from tickets where sid=? and ev=? and state='active'",(sid,key)).fetchone()
        if path=='/join':
            nick=validation.signup(a)
            if mine:return dict(id=mine[0])
            require(now<d['stamp'],'已到集合时间，报名截止。')
            require(len(active)<d['cap'],'本场刚刚满额。请保留页面，空位释放后可重试。')
            t=uid()
            codes={p['id'][-6:] for p in active}
            while t[-6:] in codes:t=uid()
            c.execute("insert into tickets values(?,?,?,?,'active',?,null)",(t,key,sid,nick,now))
            schedule(c,t,d)
            return dict(id=t)
        if path in PERSONAL:
            return ledger.personal_action(c,path,a,key,sid,mine,now)
        if path=='/prepare':
            require(a['item'] in ('site','crew','rain','kits'))
            if a.get('done') is True:
                c.execute('insert or ignore into preparation values(?,?,?)',(key,d['v'],a['item']))
            else:c.execute('delete from preparation where ev=? and v=? and item=?',(key,d['v'],a['item']))
        elif path=='/send':
            require(c.execute("""update inbox set due=?,state='sent',sent=? where ticket=? and v=? and state='pending'
              and ticket in (select id from tickets where ev=? and state='active' and arrived is null)""",
              (now,now,a['ticket'],d['v'],key)).rowcount==1,'已入箱或凭证已失效，请刷新名单')
        elif path=='/arrive':
            require(c.execute("update tickets set arrived=? where id=? and ev=? and state='active' and arrived is null",(now,a['ticket'],key)).rowcount==1,'无效或已核销')
        elif path=='/edit':
            require(not any(t['arrived'] for t in active),'已有签到，不能再改期或重排本场。请新建活动。')
            nd=spec(a,key,d['v']+1,len(active))
            c.execute('update events set doc=? where id=?',(pack(nd),key))
            c.execute('insert into versions values(?,?,?)',(key,nd['v'],pack(nd)))
            for t in active:
                c.execute("update inbox set state='obsolete' where ticket=?",(t['id'],))
                c.execute('insert into activity_updates values(?,?,?,?,null)',(t['id'],nd['v'],ledger.differences(d,nd),now))
                schedule(c,t['id'],nd)
        elif path=='/end':
            validation.close(a,active)
            report=ledger.closeout(c,d,people,a)
            c.execute('delete from desks where ev=?',(key,))
            c.execute('update events set ended=?,report=? where id=?',(now,pack(report),key))
            c.execute("update inbox set state='obsolete' where state='pending' and ticket in(select id from tickets where ev=?)",(key,))
        else:raise ValueError('未知操作')
        return {}
if __name__=='__main__':
    def ready():
        threading.Thread(target=ticker,daemon=True).start()
        return ''
    serve(api,ready)
