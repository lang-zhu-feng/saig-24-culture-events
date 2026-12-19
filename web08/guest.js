let renderKey='',sequence=0,busy=false,fetching=false,offset=0
const guideMap=streetMap.create($('guestMap'))
$('directions').ontoggle=()=>{if($('directions').open)guideMap.start()}
const view=()=>api('view?id='+encodeURIComponent(id))
function countdown(){
 const node=$('remaining')
 if(!node||!current?.message)return
 const s=Math.ceil(current.message.due-Date.now()/1000-offset)
 node.textContent=s<=0?'正在等待投递…':s<60?'约 '+s+' 秒后送达':s<3600?'约 '+Math.ceil(s/60)+' 分钟后送达':'约 '+Math.ceil(s/3600)+' 小时后送达'
}
function display(data){
 const previous=current
 current=data
 const {d,mine,message:m,ended,used,closed,updates=[],rating,history=[]}=data
 offset=data.now-Date.now()/1000
 txt('synced','自动更新 · '+new Date().toTimeString().slice(0,8))
 txt('connection','')
 if($('cover').dataset.v!=d.v||(!$('cover').naturalWidth&&$('cover').complete)){
   $('cover').src='/poster?id='+id+'&v='+d.v;$('cover').dataset.v=d.v
 }
 txt('guestStatus',(ended?'已结束':closed?'报名截止':'已报 '+used+' / '+d.cap)+' · 第 '+d.v+' 版')
 const key=JSON.stringify([d.v,mine,m,ended,closed,used>=d.cap,updates,rating])
 if(renderKey===key)return
 renderKey=key
 const changed=previous&&previous.d.v!==d.v
 if(!previous||changed){
   guideMap.marker(d.point)
   $('directions').hidden=!d.point;$('noPin').hidden=!!d.point
   if(!d.point)$('directions').open=false
   if(changed&&mine&&!ended){
     $('directions').open=false
     $('change').scrollIntoView({block:'center'})
   }
 }
 if(changed||previous?.mine?.id!==mine?.id||mine?.arrived||ended)document.querySelector('.ticketView')?.close()
 if(previous?.mine&&!mine){
   $('signup').reset();txt('recovery','')
   say(ended?'本场报名明细已清理。':'本机已无有效报名，请检查是否转移或取消。')
 }
 if(changed&&!mine){$('agree').checked=false;say('活动信息已更新，请核对后重新勾选用途。')}
 txt('title',d.title);txt('where',d.date.replace('T',' ')+' – '+at(d.date,90)+'\n'+d.place);txt('intro',d.copy)
 $('agenda').querySelector('table').innerHTML=agenda(d)
 $('agenda').querySelector('p').textContent=d.copy
 $('signup').hidden=!!mine||closed||used>=d.cap
 $('restoreBox').hidden=!!mine||!!ended
 $('backupBox').hidden=!mine||!!ended
 $('history').hidden=!mine
 const stage=mine?.arrived?4:m?.seen?3:m?.body?2:mine?1:0
 put('journey',ended?'<b>本场已结束</b>':['报名','收信','已读','出示凭证','签到'].map((label,i)=>{
   const ok=[!!mine,!!m?.sent,!!m?.seen,!!mine?.arrived,!!mine?.arrived][i]
   return '<span class="'+(ok?'done':i===stage?'now':'')+'">'+(ok?'✓ ':'')+label+'</span>'
 }).join(''))
 put('change','')
 if(!mine){
   $('history').querySelector('div').replaceChildren()
   put('inbox',closed?'<p>本场已停止报名。</p>':used>=d.cap?'<strong>名额已满，释放名额后自动开放。</strong>':'')
   return
 }
 const notice=updates.find(x=>x.v===d.v)
 if(notice&&!ended&&!notice.seen){
   put('change','<article class="notice"><b>第 '+d.v+' 版 · '+(notice.seen?'已确认变更':'集合安排有更新')+'</b><p class="wrap">'+esc(notice.body)+'</p>'+
     (notice.seen?'<small>确认于 '+stamp(notice.seen)+' · 原凭证仍可用</small>':'<small>凭证不变，提醒已重新排期。无法参加可在下方取消。</small><button id="ack">确认本次变更</button>')+'</article>')
 }
 const code='<div class="proof">签到凭证尾号<strong>'+esc(mine.id.slice(-6))+'</strong>'+esc(mine.nick)+'</div>'
 const body=m?.body?'<p>'+esc(m.body)+'</p><small>入箱 '+stamp(m.sent)+'</small>':''
 const pending=m?.state==='pending'?'<b id="remaining"></b><p>预计 '+stamp(m.due)+' 入箱。届时重开本页确认已读。请于 '+at(d.date,-10)+' 到 '+esc(d.place)+'，由主办人或核验员核对凭证。</p>':''
 let main=''
 if(ended)main='<h2>活动已结束</h2><p>'+(mine.arrived?'已签到 · '+stamp(mine.arrived):'本场没有你的签到记录。')+'</p>'
 else if(mine.arrived)main='<h2>已签到 · 欢迎参加</h2><p>主办方已于 '+stamp(mine.arrived)+' 确认到场，无需再次出示凭证。</p>'+
   '<b>本场体验如何？</b><div id="rating">'+['体验很好','节奏偏快','指引需改进'].map(x=>'<button class="alt" aria-pressed="'+(rating===x)+'">'+x+'</button>').join('')+'</div><small>'+(rating?'反馈已记录，结束前可修改':'自愿反馈，仅作本场汇总')+'</small>'+pending
 else if(m?.seen)main='<h2>已读 · 下一步到场签到</h2><p>提醒已确认，尚未签到。请在 '+at(d.date,-10)+' 到 '+esc(d.place)+'，向主办人或核验员出示凭证，等本页显示「已签到」。</p>'+code
 else if(m?.body)main='<h2>站内信已送达</h2>'+body+'<button id="read">确认已读</button><small>到场后还需出示凭证。</small>'+code
 else main='<h2>报名成功 · 等待站内信</h2>'+pending+code
 if(!ended&&!mine.arrived)main+='<button id="show">放大凭证给主办方看</button><small>重扫原码可续办。换浏览器前先<a id="backupJump" href="#backupBox">保存找回码</a>。</small>'
 if(!ended&&mine.arrived&&m?.state==='sent')main+='<hr>'+body+'<button id="read">确认已读</button>'
 if(m?.seen)main+='<small>已读回执已发送 · '+stamp(m.seen)+'</small>'
 put('inbox','<article>'+main+'</article>'+(!ended&&!mine.arrived?'<button class="alt" id="cancel">取消报名</button>':''))
 $('history').querySelector('div').innerHTML='<p>报名成功 · '+stamp(mine.created)+'</p>'+
  updates.map(u=>'<p class="wrap">第 '+u.v+' 版变更 · '+stamp(u.sent)+'<br>'+esc(u.body)+'<br>'+(u.seen?'已确认 '+stamp(u.seen):u.v===d.v&&!ended?'待确认':'已归档')+'</p>').join('')+
  '<h3>第 '+d.v+' 版提醒</h3>'+(body||'<p>'+(ended?'已撤销':'预计入箱 '+stamp(m.due))+'</p>')+(m?.seen?'<p>已读 '+stamp(m.seen)+'</p>':'')+
  history.map(h=>'<p>第 '+h.v+' 版已失效 · '+(h.sent?'入箱 '+stamp(h.sent):'已撤销排期')+(h.seen?' · 已读 '+stamp(h.seen):'')+'</p>').join('')+
  (mine.arrived?'<p>到场 '+stamp(mine.arrived)+'</p>':'')+(rating?'<p>反馈 · '+esc(rating)+'</p>':'')
 if($('backupJump'))$('backupJump').onclick=()=>{$('backupBox').open=true}
 countdown()
 if($('show'))$('show').onclick=()=>{
   const viewer=document.createElement('dialog')
   viewer.className='ticketView'
   viewer.innerHTML='<b>现场核对 · 第 '+d.v+' 版</b><h2>'+esc(d.title)+'</h2>'+code+'<p>'+esc(d.date.replace('T',' '))+'<br>'+esc(d.place)+'</p><p>请等主办方确认，本页自动显示签到结果。</p><button>返回活动页</button>'
   viewer.querySelector('button').onclick=()=>viewer.close()
   viewer.onclose=()=>viewer.remove()
   document.body.append(viewer);viewer.showModal()
 }
 for(const k of ['read','ack'])if($(k))$(k).onclick=()=>run(()=>personal(k))
 for(const b of document.querySelectorAll('#rating button'))b.onclick=()=>run(()=>personal('feedback',{rating:b.textContent}))
 if($('cancel'))$('cancel').onclick=()=>{if(confirm('取消将释放名额，删除本站提醒与找回码。确认取消？'))run(()=>personal('cancel'))}
}
async function refresh(){
 if(busy||fetching)return
 const request=++sequence
 fetching=true
 try{const data=await view();if(request===sequence)display(data)}
 catch(e){if(request===sequence)txt('connection','状态暂未更新，正在自动重试。请检查同一网络和服务。'+(e instanceof TypeError?'':e.message))}
 finally{if(request===sequence)fetching=false}
}
async function personal(k,more={}){
 if(busy)return
 sequence++;busy=true;fetching=false
 const controls=document.querySelectorAll('#guest button')
 controls.forEach(b=>b.disabled=true)
 try{
   const result=await api(k,{...payload(),ticket:current.mine?.id,...more})
   if(k==='backup'){txt('recovery',result.code);$('backupBox').open=true;return}
   display(await view())
   if(k==='join'||k==='read'||k==='restore')$('inbox').scrollIntoView({block:'nearest'})
   if(k==='restore'){$('restore').reset();$('restoreBox').open=false;txt('connection','已转入本场凭证，请重新保存找回码。')}
   if(k==='cancel')say('已取消本次报名，名额已释放。')
 }catch(e){
   if(k==='restore'&&!e.service&&e.fields)return fieldFailure($('restore'),e,'secret')
   if(k==='join'&&Object.keys(e.fields||{}).length)return fieldFailure($('signup'),e)
   if(e instanceof TypeError||e.name==='TimeoutError')throw Error('连接中断，提交结果待核对。恢复后请刷新状态再重试。')
   throw e
 }finally{busy=false;controls.forEach(b=>b.disabled=false)}
}
$('signup').onsubmit=e=>{
 e.preventDefault()
 const nick=$('nick').value.trim(),agree=$('agree').checked,errors={}
 if(!nick||Array.from(nick).length>20)errors.nick='请填写 1 至 20 字的本场昵称，不能只填空格。'
 if(/\d{7}|@/.test(nick))errors.nick='请使用昵称，移除电话号码或邮箱。'
 if(!agree)errors.agree='请先阅读并同意本场信息用途，再确认报名。'
 if(showIssues(e.target,errors))run(()=>personal('join',{nick,agree}))
}
$('restore').onsubmit=e=>{
 e.preventDefault()
 const code=$('secret').value.trim()
 if(!/^[a-f0-9]{24}$/i.test(code.replaceAll('-','')))return showIssues(e.target,{secret:'请填写完整的 24 位找回码，不能用六位签到凭证。'})
 run(()=>personal('restore',{code}))
}
$('backupBox').ontoggle=()=>{if(!$('backupBox').open)txt('recovery','')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)txt('recovery','')})
$('backup').onclick=()=>run(()=>personal('backup'))
$('sync').onclick=()=>{say();refresh()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
window.addEventListener('pageshow',refresh)
refresh();setInterval(()=>{if(!document.hidden)refresh()},1600);setInterval(countdown,500)
