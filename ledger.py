"""Per-event scheduling, delivery receipts and anonymised closeout."""
from decimal import Decimal
from core import db, require, unpack, time, datetime, secrets, digest, clean, re

RATINGS = ('体验很好', '节奏偏快', '指引需改进')

def migrate():
    with db(True) as c:
        c.execute('''create table if not exists activity_updates(
            ticket text, v integer, body text not null, sent real not null, seen real,
            primary key(ticket,v))''')
        c.execute('''create table if not exists ticket_extra(
            ticket text primary key, recovery text unique, rating text)''')
        c.execute('''create table if not exists preparation(
            ev text, v integer, item text, primary key(ev,v,item))''')
        c.execute("create index if not exists event_tickets on tickets(ev,state)")
        c.execute('''create table if not exists desks(
            ev text primary key, invitation text, operator text, expires real)''')
        c.execute('''create table if not exists verified_at_desk(ticket text primary key)''')
        c.execute("""create trigger if not exists remove_verifier after delete on tickets
                     begin delete from verified_at_desk where ticket=old.id; end""")
        # Old databases have no auxiliary rows. Keep their IDs, cookies and reports intact.
        c.execute("""create trigger if not exists remove_details after delete on tickets
                     begin
                       delete from activity_updates where ticket=old.id;
                       delete from ticket_extra where ticket=old.id;
                       delete from inbox where ticket=old.id;
                     end""")

def station_state(c,key):
    r=c.execute('select operator,expires from desks where ev=? and expires>?',(key,time.time())).fetchone()
    return dict(active=bool(r[0]),expires=r[1]) if r else None

def station(c,path,a,sid,event,d):
    key=d['id']
    now=time.time()
    require(not event['ended'],'本场已结束')
    if path=='/revoke':
        c.execute('delete from desks where ev=?',(key,))
        return {}
    if path=='/invite':
        token=secrets.token_hex(10)
        c.execute('insert or replace into desks values(?,?,null,?)',(key,digest(token.encode()),now+600))
        return dict(code=token)
    require(sid!=event['owner'],'请在另一独立浏览器会话使用核验席。')
    if path=='/claim':
        require(isinstance(a.get('code'),str) and re.fullmatch('[a-fA-F0-9]{20}',a['code'].strip()),'请输入主办人提供的 20 位授权码，仅含数字和 A 至 F。')
        invite=digest(clean(a['code'],40).lower().encode())
        require(c.execute("""update desks set operator=?,invitation=null,expires=?
           where ev=? and invitation=? and expires>?""",(sid,now+86400,key,invite,now)).rowcount,
           '授权码无效、已使用或已过期，请联系主办人。')
    require(c.execute('select 1 from desks where ev=? and operator=? and expires>?',(key,sid,now)).fetchone(),
            '请使用主办方提供的有效授权码。')
    result=dict(point=d.get('point'),title=d['title'],date=d['date'],place=d['place'],v=d['v'])
    if path in ('/claim','/station'):return result
    require(a['v']==d['v'],'活动已变更，请重新核验。')
    code=str(a.get('tail','')).strip().lower()
    require(re.fullmatch('[a-f0-9]{6}',code),'请填写六位凭证，仅含数字和 A 至 F。')
    rows=c.execute("""select id,nick,arrived from tickets
         where ev=? and state='active' and substr(id,-6)=?""",(key,code)).fetchall()
    require(len(rows)==1,'无法唯一匹配，请核对本场凭证或联系主办方。')
    t=rows[0]
    if path=='/verify':
        require(t['id']==a['ticket'] and not t['arrived'],'记录已变更或凭证已核销，请重新查询。')
        c.execute('update tickets set arrived=? where id=?',(now,t['id']))
        c.execute('insert into verified_at_desk values(?)',(t['id'],))
        result['arrived']=now
    else:result['arrived']=t['arrived']
    result.update(ticket=t['id'],nick=t['nick'],tail=code)
    return result

def differences(old, new):
    parts=[]
    for k,label in (('date','时间'),('place','地点'),('title','主题'),('cap','名额')):
        if old[k]!=new[k]:
            parts.append(label+'　'+(old[k].replace('T',' ') if k=='date' else str(old[k]))+' → '+(new[k].replace('T',' ') if k=='date' else str(new[k])))
    if old.get('point')!=new.get('point'):
        def marker(d):
            p=d.get('point')
            return f"{p['lat']:.6f}, {p['lng']:.6f}" if p else '仅文字地址'
        parts.append('集合点已更新（纬度、经度）'+marker(old)+' → '+marker(new)+'。请核对最新位置。')
    if old['delay']!=new['delay']:
        parts.append('提醒改为'+('发布后约 '+str(new['delay'])+' 秒' if new['delay'] else '开场前 1 小时'))
    if old['copy']!=new['copy']:parts.append('活动介绍已更新，请查看本版详情。')
    return '\n'.join(parts) or '主办方已更新执行安排，集合时间与地点不变。'

def attendee_state(c,ticket,obj):
    tid=ticket['id']
    obj['updates']=[dict(r) for r in c.execute(
        'select v,body,sent,seen from activity_updates where ticket=? order by v desc',(tid,))]
    obj['history']=[dict(r) for r in c.execute(
        'select v,due,sent,seen from inbox where ticket=? and v<? order by v desc',(tid,obj['d']['v']))]
    extra=c.execute('select rating,recovery is not null from ticket_extra where ticket=?',(tid,)).fetchone()
    if extra:
        obj['rating'],obj['hasBackup']=extra

def personal_action(c,path,a,key,sid,mine,now):
    if path=='/restore':
        code=str(a.get('code','')).strip().replace('-','').lower()
        require(re.fullmatch('[0-9a-f]{24}',code),'请填完整的 24 位找回码，不能用六位签到凭证。')
        require(not mine,'本浏览器已有本场凭证，请先核对。')
        match=c.execute("""select t.id from tickets t join ticket_extra x on t.id=x.ticket
            where t.ev=? and t.state='active' and x.recovery=?""",(key,digest(code.encode()))).fetchone()
        require(match,'找回码无效或已使用，请核对本场链接和完整找回码。')
        c.execute('update tickets set sid=? where id=?',(sid,match[0]))
        c.execute('update ticket_extra set recovery=null where ticket=?',(match[0],))
        return {}
    require(mine,'没有有效报名，请在原浏览器重新打开本场。')
    tid=mine[0]
    require(a.get('ticket',tid)==tid,'凭证已更新，请刷新核对。')
    if path=='/ack':
        require(c.execute('update activity_updates set seen=coalesce(seen,?) where ticket=? and v=?',
                          (now,tid,a['v'])).rowcount,'本版没有待确认变更')
    elif path=='/read':
        require(c.execute("""update inbox set seen=coalesce(seen,?),state='seen'
            where ticket=? and v=? and state in ('sent','seen')""",(now,tid,a['v'])).rowcount,'提醒尚未入箱，请稍后再试')
    elif path=='/cancel':
        require(not mine[1],'已签到，不可取消')
        c.execute("update tickets set state='cancelled',nick='',sid='' where id=?",(tid,))
        for table in ('inbox','activity_updates','ticket_extra'):
            c.execute('delete from '+table+' where ticket=?',(tid,))
    elif path=='/backup':
        code=secrets.token_hex(12)
        c.execute('''insert into ticket_extra(ticket,recovery) values(?,?)
            on conflict(ticket) do update set recovery=excluded.recovery''',(tid,digest(code.encode())))
        return dict(code='-'.join(code[i:i+6] for i in range(0,24,6)))
    elif path=='/feedback':
        require(mine[1],'仅限已签到参加人反馈')
        require(a.get('rating') in RATINGS,'请选择本场体验')
        c.execute('''insert into ticket_extra(ticket,rating) values(?,?)
            on conflict(ticket) do update set rating=excluded.rating''',(tid,a['rating']))
    return {}

def ratings(c,key):
    return dict(c.execute("""select rating,count(*) from ticket_extra x join tickets t
        on x.ticket=t.id where t.ev=? and t.state='active' and t.arrived is not null
        and rating is not null group by rating""",(key,)))

def roster(c,d,people):
    for t in people:
        if t['arrived']:t['desk']=bool(c.execute('select 1 from verified_at_desk where ticket=?',(t['id'],)).fetchone())
        msg=c.execute('select state,due,sent,seen from inbox where ticket=? and v=?',(t['id'],d['v'])).fetchone()
        t['delivery']=msg[0] if msg else ''
        if msg:t.update(dict(due=msg[1],sent=msg[2],seen=msg[3]))
        change=c.execute('select seen from activity_updates where ticket=? and v=?',(t['id'],d['v'])).fetchone()
        if change:t['ack']=change[0]

def closeout(c,d,people,a):
    valid=[t for t in people if t['state']=='active']
    n=len(valid)
    yes=sum(bool(t['arrived']) for t in valid)
    roster(c,d,valid)
    counts=ratings(c,d['id'])
    expense=str(a.get('expense','')).strip()
    finance={}
    if expense:
        require(re.fullmatch(r'[0-9]{1,7}(?:\.[0-9]{1,2})?',expense) and Decimal(expense)<=1000000,'支出需为 0 至 1000000 元，最多两位小数')
        value=Decimal(expense)
        finance=dict(balance=str(d['budget']-value),perPerson=format(value/yes,'.2f') if yes else None)
    tip='下次提前确认参加意向，释放空余名额。' if yes<n else '下次继续记录作品交流与反馈。'
    if not n:tip='检查报名入口和宣传范围，建议提前小规模试招。'
    elif counts.get('指引需改进'):tip='补充集合点标志物，在路口安排引导员。'
    elif counts.get('节奏偏快'):tip='缩短讲解，给创作和交流预留更多时间。'
    note=str(a.get('feedback','')).strip()[:200]
    require(not any(len(t['nick'])>=2 and t['nick'] in note for t in valid),'小结请移除报名昵称，改用匿名描述。')
    return dict(valid=n,cancelled=len(people)-n,attended=yes,rate=f'{100*yes/n:.1f}%' if n else '无报名',
                delivered=sum(bool(t.get('sent')) for t in valid),seen=sum(bool(t.get('seen')) for t in valid),
                changes=sum('ack' in t for t in valid),acknowledged=sum(bool(t.get('ack')) for t in valid),
                ratings=counts,expense=expense or '未收集',feedback=note or '未收集',improve=tip,
                ended=datetime.now().isoformat(timespec='seconds'),**finance)
