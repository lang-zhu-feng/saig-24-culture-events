const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert'),{spawn,execFileSync}=require('child_process'),{once}=require('events')
process.chdir(__dirname)
const py=process.env.APP_PY||'python',root=fs.mkdtempSync(path.join(__dirname,'.check09-')),base='http://127.0.0.1:29524',env={...process.env,APP_PORT:'29524',APP_HEADLESS:'1',APP_DATA:path.join(root,'state'),PYTHONUTF8:'1'}
fs.mkdirSync('09-证据',{recursive:true})
for(const f of ['app.py','launch.py','core.py','ledger.py','validation08.py','style.css','web08','vendor/qrcode','启动.cmd','start-lan.cmd'])fs.cpSync(f,path.join(root,f),{recursive:true,filter:p=>!p.includes('__pycache__')})
const results=[],errors=[]
let server,browser
async function start(){
 server=spawn(py,['-B','app.py'],{cwd:root,env,windowsHide:true})
 server.stderr.on('data',s=>console.error(String(s)))
 await once(server.stdout,'data')
}
async function stop(){if(server){const end=once(server,'exit');server.kill();await end;server=null}}
const check=(label,ok)=>{assert(ok,label);results.push(label);console.log(label)}
const snap=async(p,name)=>p.screenshot({path:'09-证据/'+name+'.png',fullPage:true,style:'#cover,#poster,#link,#early,.proof,#tickets td:nth-child(-n+2),#nick,#search{visibility:hidden!important}'})
async function layout(p,step){
 for(const width of [320,390,1280]){
  await p.setViewportSize({width,height:width===1280?720:825})
  for(const theme of ['dark','light']){
   await p.emulateMedia({colorScheme:theme});await p.waitForTimeout(85)
   const info=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,getComputedStyle(document.body).backgroundColor])
   check(step+' '+width+' '+theme,info[0]===info[1]&&info[2]===(theme==='dark'?'rgb(24, 21, 26)':'rgb(246, 243, 239)'))
   if(theme==='dark'&&((width===320&&step==='报名')||(width===390&&step==='凭证')||(width===1280&&step==='策划')))await snap(p,step+width)
  }
 }
}
async function main(){
 await start()
 const reuse=execFileSync(py,['-B','launch.py'],{env,cwd:root,encoding:'utf8'})
 check('独立启动及复用',reuse.includes('复用'))
 browser=await chromium.launch({channel:'msedge',headless:true})
 const open=async url=>{const p=await browser.newPage({locale:'zh-CN',hasTouch:true});p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);await p.goto(url);return p}
 const h=await open(base)
 await h.waitForSelector('canvas[data-ready]')
 await h.click('#create');check('主办校验及首错聚焦',await h.evaluate(()=>document.activeElement.name==='title'))
 await h.fill('[name=title]','江岸街角速写');await h.fill('#date',new Date(Date.now()+172800000).toISOString().slice(0,10)+'T14:00');await h.fill('[name=place]','黎黄陂路街口')
 await h.focus('canvas');await h.keyboard.press('ArrowLeft');await h.keyboard.press('Enter')
 check('地图键盘选点',await h.evaluate(()=>!!mapPicker.point))
 await layout(h,'策划')
 await h.emulateMedia({colorScheme:'dark'});await h.click('#create');await h.waitForSelector('#url[href]')
 const url=await h.getAttribute('#url','href')
 const g=await open(url);await g.waitForSelector('#nick')
 await g.click('#signup button');check('匿名入口聚合错误',await g.locator('.errorHint').count()===2)
 await g.click('#directions summary');await g.waitForSelector('canvas[data-ready]');await layout(g,'报名')
 await g.setViewportSize({width:320,height:800});await g.emulateMedia({colorScheme:'dark'})
 await g.click('#directions summary');await g.fill('#nick','夏木');await g.check('#agree');await g.tap('#signup button');await g.waitForSelector('#show')
 check('异会话管理拒绝',await g.evaluate(()=>api('admin?id='+id).then(()=>false,()=>true)))
 await h.waitForSelector('#sendNow');h.on('dialog',d=>d.accept());await h.click('#sendNow');await g.waitForSelector('#read');await g.tap('#read');await g.waitForFunction(()=>current.message.seen)
 await g.tap('#show');await layout(g,'凭证');await g.keyboard.press('Escape')
 check('键盘关闭凭证',!await g.locator('dialog[open]').count())
 await layout(h,'核验')
 await h.click('#tickets button');await g.waitForFunction(()=>current.mine.arrived)
 await g.click('#rating button');await h.waitForFunction(()=>current.ratings['体验很好']===1)
 await h.click('#finish summary');await h.fill('[name=expense]','98');await h.click('#end button');await h.waitForSelector('#summary:visible')
 await stop();await start();await h.reload();await h.waitForSelector('#summary:visible');await g.reload();await g.waitForFunction(()=>current?.mine?.arrived)
 check('重启保留原主办、参加人身份及回执',await h.evaluate(()=>current.report.attended===1&&current.report.seen===1&&current.report.expense==='98'))
 await layout(h,'复盘')
 await h.emulateMedia({media:'print',colorScheme:'dark'});check('深色下打印为白底且隐藏名单',await h.evaluate(()=>getComputedStyle(document.body).backgroundColor==='rgb(255, 255, 255)'&&document.querySelector('#tickets').getClientRects().length===0))
 check('无页面异常',errors.length===0)
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop();fs.writeFileSync('09-证据/独立复验.json',JSON.stringify({completed:!process.exitCode,results,errors},null,2));if(path.dirname(root)===__dirname&&path.basename(root).startsWith('.check09-'))fs.rmSync(root,{recursive:true,force:true})})
