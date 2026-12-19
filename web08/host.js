const editor=$('editor').elements
const createKey=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
let choices=[],polling=false,busy=false,turn=0,lastRows='',editing=false
const fields=['title','date','place','cap','budget','unit','extra','staff','delay','plan','copy']
const kind=title=>/摄影|照片|拍摄|镜头/.test(title)?['摄影 · 取景框卡纸',3,'手机定格街巷光影']:/走读|阅读|朗读|诗|故事/.test(title)?['走读 · 阅读手卡',4,'分组阅读并分享街巷印象']:['速写 · 纸笔套装',8,'画下街巷的线条和颜色']
const action=async(k,values={})=>{
 const key=id
 await api(k,{...payload(),...values})
 if(key===id)await loadAdmin(false,k==='edit')
}
const write=fn=>run(async()=>{
 if(busy)return
 busy=true;turn++;$('recent').disabled=true
 try{await fn()}finally{busy=false;$('recent').disabled=false}
})
const mapPicker=streetMap.create($('pickMap'),true,p=>{
 updatePin(p);corrected($('pick'))
})
function updatePin(p){
 txt('pinLabel',p?'已标点 · '+p.lat.toFixed(6)+', '+p.lng.toFixed(6):'未标记 · 仅发布文字地址')
 txt('pick',p?'调整标记':'地图选点')
}
$('pick').onclick=()=>{
 $('mapSection').scrollIntoView({block:'center'})
 $('pickMap').querySelector('.locQuery').focus({preventScroll:true})
}
let submitted=false
editor.place.addEventListener('input',()=>{
 if(current?.d.point&&mapPicker.point&&mapPicker.point.lat===current.d.point.lat&&mapPicker.point.lng===current.d.point.lng&&editor.place.value.trim()!==current.d.place){
   mapPicker.marker(null);updatePin(null)
   txt('pinLabel','地点已修改，原标记已移除。请重新选点或仅发布文字。')
 }
})
function editorIssues(){
 const f=form('editor'),out={}
 const integer=(k,label,min,max)=>{
   if(!/^[0-9]{1,8}$/.test(f[k])||+f[k]<min||+f[k]>max)out[k]=label+'请填 '+min+' 至 '+max+' 的整数。'
 }
 if(!f.title.trim()||Array.from(f.title).length>20)out.title='请填写活动主题，限 20 字。'
 if(!f.date||!Number.isFinite(Date.parse(f.date))||Date.parse(f.date)<=Date.now())out.date='请选择晚于主办电脑当前时间的集合日期和时间。'
 if(!f.place.trim()||Array.from(f.place).length>32)out.place='请填写公开集合地点和入口，限 32 字。'
 integer('cap','名额',1,100);integer('budget','预算',1,100000)
 if(f.unit!==''||editor.unit.validity.badInput)integer('unit','物料单价',0,100000)
 integer('extra','固定费',0,100000);integer('staff','在岗人数',1,50)
 integer('delay','提醒延时（秒）',0,1800)
 if(!out.cap&&+f.cap<(current?.used||0))out.cap='已有 '+current.used+' 人报名，不能再降低名额。'
 if(!out.cap){
   const n=2+Math.ceil(+f.cap/12)
   if(!out.staff&&+f.staff<n)out.staff='至少需 '+n+' 人在岗，请补齐人手或减少名额。'
   const total=+f.cap*(f.unit===''?kind(f.title)[1]:+f.unit)+24+(+f.extra)
   if(!out.budget&&!out.unit&&!out.extra&&total>+f.budget)out.budget='还差 '+(total-f.budget)+' 元。'+(total<=100000?'请补至 '+total+' 元或降低费用。':'总额超过上限，请降低费用。')
 }
 return out
}
function revalidate(){
 if(!submitted)return
 const errors=editorIssues()
 showIssues($('editor'),errors,false)
 const n=Object.keys(errors).length
 say(n?'还有 '+n+' 处需要修正。':'')
}
function estimate(){
 const f=form('editor'),c=+f.cap,staff=+f.staff
 const [type,price,task]=kind(f.title)
 editor.unit.placeholder='自动 · '+price
 const unit=f.unit===''?price:+f.unit,fixed=24+(+f.extra),total=c*unit+fixed,gap=+f.budget-total
 const required=2+Math.ceil(c/12),fit=Math.min(100,unit?Math.floor((f.budget-fixed)/unit):gap<0?0:100,(staff-2)*12)
 txt('draftTitle',f.title||'请填写主题')
 put('budgetBoard','<div><small>预计总支出</small><b>¥ '+total+'</b></div><div><small>预算上限</small><b>¥ '+(+f.budget)+'</b></div><div><small>'+(gap<0?'预算缺口':'可用余量')+'</small><b>¥ '+Math.abs(gap)+'</b></div>')
 const line=type+'　'+c+' × '+unit+' 元 + 备用 24 元 + 固定 '+(+f.extra)+' 元。'+(gap<0?'还差 '+(-gap)+' 元。':'预算余量 '+gap+' 元。')+(staff<required?'还缺 '+(required-staff)+' 人在岗。':'')
 txt('estimate',line);txt('mobileEstimate',line)
 $('estimate').classList.toggle('short',gap<0||staff<required)
 $('balance').hidden=gap>=0||total>100000
 $('reduce').hidden=fit<Math.max(1,current?.used||0)||fit>=c
 $('addStaff').hidden=staff>=required
 txt('balance','补足至 '+total+' 元');txt('reduce','调至 '+fit+' 个名额');txt('addStaff','补至 '+required+' 人在岗')
 for(const [button,key,n] of [['balance','budget',total],['reduce','cap',fit],['addStaff','staff',required]]){
   $(button).onclick=()=>{editor[key].value=n;estimate();revalidate()}
 }
 txt('crew','建议至少 '+required+' 人 · 领队 1 人负责路线，老师 1 人指导，助教 '+(required-2)+' 人分组核验与清点。'+(c>0?'人均计划 '+(total/c).toFixed(2)+' 元。':''))
 put('draftAgenda',f.date?agenda({date:f.date,agenda:[['集合签到、说明路线与边界',10,'领队、助教'],['观察沿街细节，两人结伴',20,'领队'],[task,35,'带队老师'],['自愿分享，交流创作过程',20,'带队老师'],['点名、清理物料并离场',5,'助教']]},true):'')
}
$('editor').oninput=()=>{estimate();revalidate()}
function mode(edit){
 editing=edit
 const draft=!current||editing
 $('preview').hidden=$('editBox').hidden=!draft
 $('introCard').hidden=!!current
 $('back').hidden=!current
 $('event').hidden=$('people').hidden=$('execution').hidden=draft
 $('summary').hidden=!current?.report||draft
 txt('pageTitle',!current?'策划一场江岸活动':edit?'调整活动安排':current.report?'活动复盘':'主办方工作台')
 txt('create',current?'发布新版并重排提醒':'生成方案与海报')
 if(draft)mapPicker.start()
 if(current)txt('publishNote','保留报名和二维码。发布后立即通知参加人，重排提醒，本版筹备项需重新核对。')
}
function fillEditor(d){
 submitted=false;showIssues($('editor'),{},false)
 mapPicker.marker(d.point);updatePin(d.point)
 for(const k of fields)editor[k].value=d[k]??({extra:0,staff:2+Math.ceil(d.cap/12)}[k]??'')
 if(!editor.delay.value)editor.delay.add(new Option('报名后 '+d.delay+' 秒后',d.delay,true,true))
 if(d.unit===kind(d.title)[1])editor.unit.value=''
 estimate()
}
$('edit').onclick=()=>{mode(true);scrollTo(0,0)}
$('back').onclick=()=>{mode(false);scrollTo(0,0)}
$('save').onclick=()=>save(new Blob([JSON.stringify({...current.d,ready:current.ready},null,2)],{type:'application/json'}),'活动策划.json')
function filterTickets(){
 if(!current)return
 const q=$('search').value.trim().toLowerCase(),filter=$('filter').value
 let hits=0
 const matched=[]
 for(const tr of document.querySelectorAll('#tickets tr[data-ticket]')){
   const t=current.tickets[+tr.dataset.ticket]
   const match=(!q||[tr.cells[0],tr.cells[1]].some(cell=>cell.textContent.toLowerCase().includes(q)))&&
    (!filter||t.state==='active'&&(filter==='ack'?t.ack===null:filter==='arrived'?!!t.arrived:filter==='waiting'?!t.arrived:t.delivery===filter))
   tr.hidden=!match
   if(match){hits++;if(t.delivery==='pending'&&!t.arrived)matched.push(t)}
 }
 txt('live',current.report?'已结束 · 打印小结不含名单':(q||filter?'匹配 '+hits+' 条 · ':'')+'请当面核对昵称和完整六位尾号，已读不计到场。')
 const t=matched.length===1?matched[0]:null
 $('early').hidden=!t||!!current.report
 if(t){
   txt('early','待投递 · '+t.nick+' · '+t.id.slice(-6)+' ')
   const btn=document.createElement('button')
   btn.textContent='提前投递本条提醒';btn.className='alt';btn.id='sendNow'
   btn.onclick=()=>{if(confirm('立即投递给「'+t.nick+'」？原排期不再重复投递。'))write(()=>action('send',{ticket:t.id}))}
   $('early').append(btn)
 }else if(matched.length>1){$('early').hidden=false;txt('early','如需提前投递，请输入六位尾号定位一位待投递参加人。')}
}
$('search').oninput=$('filter').onchange=filterTickets
async function checkIn(ticket){
 const t=current.tickets.find(t=>t.id===ticket)
 if(!t||!confirm('已当面核对「'+t.nick+'」与凭证 '+ticket.slice(-6)+'，确认本人到场签到？'+(t.ack===null?' 尚未确认变更，请当面说明。':'')))return
 await action('arrive',{ticket})
 $('search').value='';filterTickets();say(t.nick+' 已签到，参加人页面将自动更新。')
}
function drawRows(tickets,r,d){
 const key=JSON.stringify([d.id,d.v,tickets,r])
 if(key===lastRows)return
 lastRows=key
 put('tickets',!tickets.length?(r?'无保留明细。':'还没有人报名。请分享本场海报或报名链接。'):
 '<table><tr><th>活动昵称</th><th>凭证尾号</th><th>变更确认</th><th>站内信</th><th>操作</th></tr>'+tickets.map((t,i)=>{
   const status=t.delivery==='pending'?'待投递':t.delivery==='seen'?'已读':t.delivery==='sent'?'已入箱':t.delivery==='obsolete'?'已撤销':'—'
   const date=t.seen||t.sent||t.due
   const clock=date&&t.delivery!=='obsolete'?'<small>'+stamp(date)+'</small>':''
   return '<tr data-ticket="'+i+'"><td>'+esc(t.nick||'已取消')+'</td><td>'+(t.nick?t.id.slice(-6):'—')+'</td><td>'+(t.ack===null?'<strong>待确认</strong>':t.ack?'已确认<small>'+stamp(t.ack)+'</small>':'—')+'</td><td>'+status+clock+'</td><td>'+(t.arrived?'已签到<small>'+(t.desk?'核验席 · ':'')+stamp(t.arrived)+'</small>':r||!t.nick?'—':'<button>签到</button>')+'</td></tr>'
 }).join('')+'</table>')
 for(const btn of document.querySelectorAll('#tickets button')){
   const t=tickets[+btn.closest('tr').dataset.ticket]
   btn.onclick=()=>write(()=>checkIn(t.id))
 }
 filterTickets()
}
function details(d){
 txt('publicPoint',d.point?'集合点 · '+d.point.lat.toFixed(6)+', '+d.point.lng.toFixed(6)+'（纬度、经度）':'仅文字地址 · 可在编辑页补标集合点')
 txt('heading',d.title);txt('time',info(d));txt('version','第 '+d.v+' 版')
 $('url').href=d.link;txt('link',d.link)
 $('poster').src='/poster?id='+id+'&v='+d.v;$('download').href='/poster?id='+id+'&download=1'
 txt('guide',d.link.startsWith('http://127.')?'本机模式 · 请复制链接至独立浏览器会话。':'同网模式 · 请扫本场海报，使用昵称报名。')
 put('plan','<p class="wrap">'+esc(d.plan)+'</p><h3>物料与预算</h3><p>'+esc(d.material)+'</p><b>合计 '+d.total+' 元 / 预算 '+d.budget+' 元 · 余量 '+(d.budget-d.total)+' 元</b><p>'+(d.staff?'在岗 '+d.staff+' 人，建议至少 '+d.required+' 人。':'')+'请核实场地使用许可。</p>')
 txt('copy',d.copy)
 put('schedule','<h3>活动流程 · 90 分钟</h3><table><tr><th>时间</th><th>环节</th><th>负责人</th></tr>'+agenda(d,true)+'</table>')
}
$('invite').onclick=()=>write(async()=>{
 if(current.station&&!confirm('重新生成会撤销现有核验席和旧码，确认继续？'))return
 const result=await api('invite',payload())
 txt('inviteCode',result.code)
 await loadAdmin()
})
$('revoke').onclick=()=>write(()=>action('revoke'))
function station(data){
 $('inviteBox').hidden=!!data.report
 txt('stationLink',location.origin+'/?desk='+data.d.id)
 const s=data.station
 $('revoke').hidden=!s
 if(!s||s.active)txt('inviteCode','')
 txt('grant',s?(s.active?'已领取，核验权限至 ':'待领取，授权码有效至 ')+stamp(s.expires)+'。请勿投屏或外传。':'仅授权本场，领取后 24 小时内有效。')
}
function ready(data){
 const items={site:'场地与许可',crew:'人员分工',rain:'雨备与路线',kits:'物料与急救包'}
 const key=JSON.stringify([data.d.id,data.d.v,data.ready,data.ended])
 if($('prep').dataset.key===key)return
 $('prep').dataset.key=key
 put('prep','<b>本版筹备核对 · '+data.ready.length+' / 4</b><div class="pair">'+Object.entries(items).map(([k,v])=>'<label><input type="checkbox" value="'+k+'" '+(data.ready.includes(k)?'checked':'')+(data.ended?' disabled':'')+'> '+v+'</label>').join('')+'</div>')
 for(const input of $('prep').querySelectorAll('input'))input.onchange=()=>write(async()=>{
   const done=input.checked;input.checked=!done
   await action('prepare',{item:input.value,done})
 })
}
const ratings=r=>Object.entries(r||{}).map(([k,v])=>esc(k)+' '+v+' 人').join(' · ')||'暂无到场反馈'
function report(d,r){
 const money=r.balance==null?'':' · '+(+r.balance<0?'超支 ':'结余 ')+Math.abs(+r.balance).toFixed(2)+' 元'+(r.perPerson?' · 到场人均 '+r.perPerson+' 元':'')
 put('summary','<span class="pill">江岸 · 活动复盘</span><h1>'+esc(d.title)+' · 活动小结</h1><p>'+esc(info(d))+'</p><div class="three"><article>有效报名<h2>'+r.valid+' 人</h2></article><article>签到到场<h2>'+r.attended+' 人</h2></article><article>到场率<h2>'+r.rate+'</h2></article></div><p>取消 '+r.cancelled+' 人 · 未到场 '+(r.valid-r.attended)+' 人</p>'+
 (r.delivered!=null?'<p>本版提醒入箱 '+r.delivered+' 人 · 已读 '+r.seen+' 人</p>':'')+
 (r.changes?'<p>变更确认 '+r.acknowledged+' / '+r.changes+' 人</p>':'')+
 '<h3>经费核对</h3><p>预算 '+d.budget+' 元 · 计划 '+d.total+' 元 · 实际支出 '+esc(r.expense)+(r.expense==='未收集'?'':' 元')+money+'</p><h3>反馈</h3><p>'+ratings(r.ratings)+'</p><p>主办方记录　'+esc(r.feedback)+'</p><h3>下一次改进</h3><p>'+esc(r.improve)+'</p><small>'+(r.auto?'到期归档':'主办方结束')+' · '+esc(r.ended.replace('T',' '))+' · 统计仅含本站签到记录</small><hr><div class="row"><button onclick="print()">打印小结</button><button class="alt" id="clear">清理本场报名数据</button></div>')
 $('clear').onclick=()=>{if(confirm('删除本活动所有报名、找回码、反馈明细及站内信，仅留匿名汇总？'))write(async()=>{await action('clear');say('本场明细已清理，匿名小结已保留。')})}
}
async function list(){
 choices=await api('list')
 put('recent','<option value="">本会话活动 · '+choices.length+' 场</option>'+choices.map(d=>'<option value="'+d.id+'">'+esc(d.date.replace('T',' '))+' / '+esc(d.title)+'</option>').join(''))
 $('recent').value=id||''
}
async function loadAdmin(auto=false,published=false){
 const request=++turn,key=id,next=await api('admin?id='+key)
 if(key!==id||request!==turn)return
 const same=current?.d.id===key
 const changed=same&&current.d.v!==next.d.v
 if(auto&&changed&&editing){
   $('stale').hidden=false;say('另一个主办页面已发布新版，请保留所需文案后刷新页面。');return
 }
 if(!same){$('end').reset();$('finish').open=false;$('search').value='';$('filter').value='';say()}
 current=next
 try{localStorage.setItem('lastEvent24',key)}catch{}
 const {d,tickets,report:r,used}=next
 if(!same||changed||published){fillEditor(d);details(d);mode(false)}
 if(r){report(d,r);mode(false)}
 $('stale').hidden=true
 const active=tickets.filter(t=>t.state==='active'),arrived=active.filter(t=>t.arrived).length,read=active.filter(t=>t.seen).length,received=active.filter(t=>t.sent).length
 const pending=active.filter(t=>t.ack===null).length
 const stats=r?[['有效报名',r.valid],['到场',r.attended],['到场率',r.rate]]:[[next.closed?'已截止':'可报名额',next.closed?'—':d.cap-used],['入箱 / 已读',received+' / '+read],['已签到 / 报名',arrived+' / '+used]]
 put('metrics',stats.map(([label,value])=>'<article>'+label+'<b>'+value+'</b></article>').join(''))
 txt('counts',r?'已结束 · 报名 '+r.valid+' 人 · 到场 '+r.attended+' 人':'报名 '+used+' / '+d.cap+' 人 · 变更待确认 '+pending+' 人 · 待签到 '+(used-arrived)+' 人 · '+new Date().toTimeString().slice(0,8)+' 更新')
 txt('steps',pending?'请筛选「变更待确认」核对回执，现场向未确认者说明最新安排。':!used?'核对下方筹备清单，分享本场海报。':arrived===used?'所有有效报名均已签到。请收集本场反馈，散场后核对支出。':'请参加人打开原报名页。核对六位凭证和昵称后签到，手机将自动更新。')
 $('steps').hidden=$('lookup').hidden=$('end').hidden=!!r
 $('edit').hidden=!!r||arrived>0
 $('url').hidden=$('download').hidden=!!r
 txt('ratings',ratings(next.ratings))
 txt('closing','将封存 '+used+' 个有效报名、'+arrived+' 人到场、'+(used-arrived)+' 人未到，停止报名、核验与反馈。')
 station(next);ready(next);drawRows(tickets,r,d)
}
$('recent').onchange=()=>{
 const key=$('recent').value
 if(!key){location.href='/?new=1';return}
 location.href='/?manage='+key
}
$('editor').onsubmit=e=>{e.preventDefault();write(async()=>{
 submitted=true
 if(!showIssues($('editor'),editorIssues()))return
 const values={...form('editor'),point:mapPicker.point}
 try{
 if(current){
   if(!confirm('向 '+current.used+' 位有效报名者发送变更并重排提醒？筹备清单将按新版重新核对。'))return
   if(values.title!==current.d.title){
     if(values.plan===current.d.plan)values.plan=''
     if(values.copy===current.d.copy)values.copy=''
   }
   await action('edit',values)
 }else{
   const created=await api('create',{...values,createKey})
   id=created.id;history.replaceState(null,'','/?manage='+id)
   await loadAdmin()
 }
 await list();scrollTo(0,0)
 say('本场已发布。请核对海报并分享报名入口，现场可授权独立核验席。')
 }catch(e){fieldFailure($('editor'),e)}
})}
$('end').onsubmit=e=>{
 e.preventDefault()
 const f=form('end'),errors={}
 if($('end').elements.expense.validity.badInput||(f.expense&&(!/^[0-9]{1,7}(?:\.[0-9]{1,2})?$/.test(f.expense)||+f.expense>1000000)))errors.expense='支出请填 0 至 1000000 元，最多两位小数，未知可留空。'
 if(current.tickets.some(t=>t.nick&&f.feedback.includes(t.nick))||/\d{7}|@/.test(f.feedback))errors.feedback='请移除报名昵称及联系方式，仅填写匿名观察。'
 if(!showIssues($('end'),errors))return
 if(confirm($('closing').textContent+' 结束后不可撤销，确认结束本场？'))write(async()=>{try{await action('end',f);scrollTo(0,0)}catch(e){fieldFailure($('end'),e)}})
}
setInterval(async()=>{
 if(!current||current.report||polling||busy||document.hidden)return
 polling=true
 try{await loadAdmin(true)}catch{txt('stale','连接中断，自动重试中。操作前请刷新核对。');$('stale').hidden=false}
 finally{polling=false}
},2300)
mode(false);estimate()
async function initialize(){
 $('retryLoad').hidden=true
 $('create').disabled=true
 try{
 const params=new URLSearchParams(location.search),init=location.hash.match(/^#setup=([0-9a-f]{16})\.([A-Za-z0-9_-]+)$/)
 if(init){
   id=(await api('setup',{id:init[1],token:init[2]})).id
   history.replaceState(null,'','/?manage='+id)
 }
 await list()
 if(!id&&choices.length&&!params.has('new')){
   let last
   try{last=localStorage.getItem('lastEvent24')}catch{}
   const requested=params.get('manage')
   if(requested&&!choices.some(d=>d.id===requested))throw Error('当前浏览器没有本场管理权。请用创建活动的原浏览器打开，核验员请使用独立核验地址。')
   id=(choices.find(d=>d.id===(requested||last))||choices[0]).id
 }
 if(params.has('manage')&&!id)throw Error('未找到本场管理权。请返回原浏览器或使用主办方提供的核验席链接。')
 if(id){$('recent').value=id;await loadAdmin()}
 $('create').disabled=false
 }catch(e){$('retryLoad').hidden=false;throw e}
}
$('retryLoad').onclick=()=>run(initialize)
run(initialize)
