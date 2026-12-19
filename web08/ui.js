const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),form=id=>Object.fromEntries(new FormData($(id))),put=(i,v)=>$(i).innerHTML=v,txt=(i,v)=>$(i).textContent=v;
const say=(m='')=>{
 txt('msg',m);$('msg').hidden=!m
 $('msg').classList.toggle('fieldSummary',/需要修正|请修正/.test(m))
};
async function api(path,args,blob=false){
 const r=await fetch('/'+path,{signal:window.AbortSignal?.timeout?.(9000),...(args===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-App':'24'},body:JSON.stringify(args)})})
 if(!r.ok){
   const info=await r.json().catch(()=>({}))
   throw Object.assign(new Error(info.error||'服务暂不可用，请检查连接并重试。'),{fields:info.fields||{},service:r.status>=500})
 }
 return blob?r.blob():r.json()
}
async function run(f){say();try{return await f()}catch(e){say((e instanceof TypeError || e.name==='TimeoutError')?'连接中断，请刷新核对后重试。':e.message||'操作失败，请重试')}}
function save(b,name){let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
window.addEventListener('unhandledrejection',()=>say('操作未完成，请检查连接并重试。'))
for(const f of document.forms)f.noValidate=true
function mark(input,message){
 if(!input)return
 const parent=input.closest('label')||input
 if(!input.id)input.id='field-'+input.name
 const key=input.id+'-err'
 let hint=$(key)
 if(!message){
   hint?.remove();input.removeAttribute('aria-invalid');input.removeAttribute('aria-describedby')
   return
 }
 if(!hint){
   hint=document.createElement('span');hint.className='errorHint';hint.id=key
   parent.insertAdjacentElement(input.closest('label')?'beforeend':'afterend',hint)
 }
 hint.textContent=message;input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',key)
}
function showIssues(f,errors,focus=true){
 const elements=[...f.elements].filter(el=>el.name||el.id)
 let first
 for(const el of elements){
   const message=errors[el.name||el.id]
   if(message&&!first)first=el
   mark(el,message)
 }
 if(first&&focus){
   const box=first.closest('details')
   if(box)box.open=true
   say('请修正 '+Object.keys(errors).length+' 处内容，已保留填写信息。')
   first.focus({preventScroll:true});first.scrollIntoView({block:'center'})
 }
 if(!first&&focus)say()
 return !first
}
function fieldFailure(f,e,key){
 if(e instanceof TypeError||e.name==='TimeoutError'||e.service)throw e
 const errors=Object.keys(e.fields||{}).length?e.fields:key?{[key]:e.message}:null
 if(!errors)throw e
 showIssues(f,errors)
}
function corrected(el){
 mark(el,'')
 const n=el.form?.querySelectorAll('[aria-invalid=true]').length||0
 say(n?'还有 '+n+' 处需要修正。':'')
}
for(const f of document.forms)f.addEventListener('input',e=>{
 if(e.target.hasAttribute('aria-invalid'))corrected(e.target)
})

let id=new URLSearchParams(location.search).get('e'),current
const payload=()=>({id,v:current.d.v})
function info(d){return d.date.replace('T',' ')+' · '+d.place+' · '+d.cap+' 人'}
const stamp=t=>new Date(t*1000).toLocaleString('zh-CN',{hour12:false})
function at(date,n){
 const minutes=+date.slice(11,13)*60 + +date.slice(14,16)+n
 return (minutes>=1440?'次日 ':minutes<0?'前日 ':'')+new Date(((minutes+1440)%1440)*60000).toISOString().slice(11,16)
}
function agenda(d,host=false){
 let minutes=0
 return d.agenda.map(a=>{
   const start=at(d.date,minutes);minutes+=a[1]
   return '<tr><td>'+start+'–'+at(d.date,minutes)+'</td><td>'+esc(a[0])+'</td>'+(host?'<td>'+esc(a[2])+'</td>':'')+'</tr>'
 }).join('')
}

