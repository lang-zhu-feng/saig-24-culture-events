"""Validation shared by event creation, revision and registration."""
from datetime import datetime
import re,time
from core import check_fields

def text(a,k,label,limit,errors,optional=False):
    raw=a.get(k,'')
    v=raw.strip() if isinstance(raw,str) else ''
    if not v and not optional:errors[k]='请填写'+label+'，不能只填空格。'
    elif not isinstance(raw,str) or len(raw)>limit or '\0' in raw or (k in ('title','place','nick') and re.search(r'[\r\n]',raw)):
        errors[k]=label+'限 '+str(limit)+' 字，请检查长度及特殊字符。'
    return v

def signup(a):
    issues={}
    nick=text(a,'nick','本场昵称',20,issues)
    if re.search(r'\d{7}|@',nick):issues['nick']='请使用昵称，移除电话号码或邮箱。'
    if a.get('agree') is not True:issues['agree']='请先阅读并同意本场信息用途，再确认报名。'
    check_fields(issues)
    return nick

def event(a,used=0):
    errors={}
    def number(k,label,lo,hi,default=''):
        raw=str(a.get(k,default))
        if not re.fullmatch(r'[0-9]{1,8}',raw) or not lo<=int(raw)<=hi:
            errors[k]=f'{label}请填 {lo} 至 {hi} 的整数。'
            return lo
        return int(raw)
    title=text(a,'title','活动主题',20,errors)
    place=text(a,'place','公开集合地点和入口',32,errors)
    date=a.get('date','')
    try:
        if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}',date):raise ValueError()
        stamp=datetime.strptime(date,'%Y-%m-%dT%H:%M').timestamp()
        if stamp<=time.time():errors['date']='集合时间已过，请选择晚于主办电脑当前时间的日期和时间。'
    except (TypeError,ValueError,OverflowError,OSError):
        errors['date']='请补全集合日期和时间，并检查年月日。'
        stamp=0
    point=a.get('point')
    if point is not None:
        if (not isinstance(point,dict) or set(point)!={'lat','lng'} or
            any(type(x) not in (float,int) for x in point.values()) or
            not (114.24<=point['lng']<=114.41 and 30.55<=point['lat']<=30.73)):
            errors['point']='请在江岸周边地图重新点选，或清除标记并仅发布文字地址。'
        else:point={k:round(x,6) for k,x in point.items()}
    cap=number('cap','名额',1,100)
    if 'cap' not in errors and cap<used:errors['cap']=f'已有 {used} 人报名，名额至少为 {used}。'
    budget=number('budget','预算',1,100000)
    delay=number('delay','提醒延时（秒）',0,1800,0)
    extra=number('extra','固定费',0,100000,0)
    staff=number('staff','在岗人数',1,50,3)
    photo=bool(re.search('摄影|照片|拍摄|镜头',title))
    walk=bool(re.search('走读|阅读|朗读|诗|故事',title))
    action,material,cost=('手机定格街巷光影','取景框卡纸',3) if photo else ('分组阅读并分享街巷印象','阅读手卡',4) if walk else ('画下街巷的线条和颜色','速写纸笔套装',8)
    if a.get('unit','')!='':cost=number('unit','物料单价',0,100000)
    required=2+(cap+11)//12
    if not {'staff','cap'}&errors.keys() and staff<required:
        errors['staff']=f'按当前名额至少需要 {required} 人在岗，请补齐人手或减少名额。'
    total=cost*cap+24+extra
    if not {'budget','unit','cap','extra'}&errors.keys() and total>budget:
        errors['budget']=f'预算不足，还差 {total-budget} 元。'+(f'请补至 {total} 元或降低费用。' if total<=100000 else '总额超过上限，请减少名额或降低费用。')
    plan=text(a,'plan','执行说明',600,errors,True)
    copy=text(a,'copy','宣传文案',400,errors,True)
    check_fields(errors)
    return title,place,date,stamp,cap,budget,delay,action,material,cost,extra,staff,required,total,point,plan,copy

def close(a,active):
    from decimal import Decimal
    errors={}
    expense=str(a.get('expense','')).strip()
    if expense and (not re.fullmatch(r'[0-9]{1,7}(?:\.[0-9]{1,2})?',expense) or Decimal(expense)>1000000):
        errors['expense']='支出请填 0 至 1000000 元，最多两位小数，未知可留空。'
    note=text(a,'feedback','匿名反馈',200,errors,True)
    if any(t['nick'] and t['nick'] in note for t in active) or re.search(r'\d{7}|@',note):
        errors['feedback']='请删去本场报名昵称和联系方式，仅填写匿名观察。'
    check_fields(errors)
