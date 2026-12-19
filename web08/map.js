// Local WGS84 street layer. No tiles, search queries or device positions leave this page.
const streetMap=(()=>{
 let layer,loading
 const sizes=[3.6,7,13,23,40,69,115] // CSS pixels per 100 metres
 const centre={lng:114.2951,lat:30.5898}
 const xScale=111320*Math.cos(30.6*Math.PI/180),yScale=111195
 const inside=p=>p.lng>=114.24&&p.lng<=114.41&&p.lat>=30.55&&p.lat<=30.73
 const show=p=>p.lat.toFixed(6)+', '+p.lng.toFixed(6)
 function distance(a,b){
   const rad=Math.PI/180
   const v=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2
   return 12742000*Math.asin(Math.min(1,Math.sqrt(v)))
 }
 const metres=n=>n<1000?Math.round(n)+' 米':(n/1000).toFixed(2)+' 公里'
 async function load(){
   if(!loading)loading=api('streets.json').then(j=>{
     const labels=j.labels.map(([name,kind,lng,lat])=>({name,kind,lng,lat}))
     const ways=j.ways.map(([k,name,p])=>{
       let left=180,right=-180,bottom=90,top=-90
       for(let i=0;i<p.length;i+=2){
         left=Math.min(left,p[i]);right=Math.max(right,p[i]);top=Math.max(top,p[i+1]);bottom=Math.min(bottom,p[i+1])
       }
       const m=2*Math.floor(p.length/4)
       const anchor={lng:p[m],lat:p[m+1]}
       if(k>0&&name&&inside(anchor))labels.push({name,kind:'街道',...anchor})
       return {k,name,p,left,right,bottom,top}
     })
     layer={labels,ways}
   }).catch(e=>{loading=null;throw e})
   await loading
 }
 function create(root,host=false,onSelect=()=>{}){
   root.innerHTML='<div class="mapTop"><input class="locQuery" type="search" aria-label="本地街道或地标" placeholder="查街道或地标，如黎黄陂路"><button type="button" class="alt locateQuery">查找</button></div>'+
    '<div class="matches"></div><div class="mapBox"><canvas tabindex="0" aria-label="江岸周边街道图，方向键移动，回车选中心点"></canvas>'+
    '<div class="tools"><button type="button" class="plus" aria-label="放大地图">+</button><button type="button" class="minus" aria-label="缩小地图">−</button><button type="button" class="focus">归位</button></div>'+
    '<span class="mapCredit">© OpenStreetMap 贡献者 · ODbL</span></div>'+
    '<small class="tip"></small><div class="mapStatus" role="status"></div><button type="button" class="again alt" hidden>重载街道图</button>'+
    '<div class="pinText"></div><div class="mapActions">'+(host?'<button type="button" class="alt clearPin">清除标记</button>':
    '<button type="button" class="device">定位测距</button><a class="btn alt go" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">高德查看并导航 ↗</a>')+'</div>'+
    '<p class="distance" role="status"></p><small>'+(host?'仅发布公共地点，不要标住址。请核对入口和文字地址。':'定位只在点击后读取一次，本页按球面直线测距。高德仅接收公开集合点，打开后可选路线。')+' <a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright">地图来源</a></small>'
   const find=s=>root.querySelector(s)
   const canvas=find('canvas'),ctx=canvas.getContext('2d')
   let point=null,origin=null,view=centre,level=4,drag=null,raf=0,attempt=0,loaded=false
   const sayMap=message=>find('.mapStatus').textContent=message
   const result=message=>find('.distance').textContent=message
   const query=find('.locQuery')
   const project=(dx,dy,v=view)=>({lng:+(v.lng+dx*100/(sizes[level]*xScale)).toFixed(6),lat:+(v.lat-dy*100/(sizes[level]*yScale)).toFixed(6)})
   function draw(){
     if(raf)return
     raf=requestAnimationFrame(()=>{raf=0;paint()})
   }
   const theme=matchMedia('(prefers-color-scheme: dark)')
   theme.addEventListener?.('change',draw)
   function paint(){
     const dark=theme.matches
     const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1)
     if(!w||!h||!layer)return
     canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr)
     ctx.fillStyle=dark?'#242d36':'#edece6';ctx.fillRect(0,0,w,h)
     const s=sizes[level]/100,xx=x=>w/2+(x-view.lng)*s*xScale,yy=y=>h/2-(y-view.lat)*s*yScale
     const lines=[],labels=[],busy=[],names=new Set()
     const lo=project(-w/2-12,h/2+12),hi=project(w/2+12,-h/2-12)
     ctx.lineJoin=ctx.lineCap='round'
     for(const {k,name,p,left,right,bottom,top} of layer.ways){
       if(right<lo.lng||left>hi.lng||bottom>hi.lat||top<lo.lat||k===-3&&level<3||k===0&&level<4||k===1&&level<2)continue
       const path=new Path2D()
       path.moveTo(xx(p[0]),yy(p[1]))
       let longest=0,label
       for(let i=2;i<p.length;i+=2){
         const x=xx(p[i]),y=yy(p[i+1]),dx=x-xx(p[i-2]),dy=y-yy(p[i-1])
         path.lineTo(x,y)
         const cx=x-dx/2,cy=y-dy/2
         if(name&&cx>10&&cx<w-10&&cy>10&&cy<h-10&&dx*dx+dy*dy>longest){
           longest=dx*dx+dy*dy
           label={name,x:cx,y:cy,k,angle:Math.atan2(dy,dx)+(dx<0?Math.PI:0)}
         }
       }
       if(k<0){
         if(k===-4){ctx.strokeStyle=dark?'#234e6b':'#afd9eb';ctx.lineWidth=3;ctx.stroke(path)}
         else{ctx.fillStyle=dark?(k===-1?'#25483f':k===-2?'#214d68':'#39424a'):k===-1?'#cbe6c9':k===-2?'#acd7ea':'#dedbd3';ctx.fill(path)}
       }else{
         lines.push({k,path})
         if(label&&k>0)labels.push(label)
       }
     }
     for(const outline of [true,false])for(const {k,path} of lines){
       ctx.strokeStyle=dark?(outline?'#232932':k>=3?'#a88558':k===0?'#545961':'#697480'):outline?(k>2?'#dcbd8d':'#d3d1c9'):k>=3?'#ffe3ae':k===0?'#fffaf4':'#fff'
       ctx.lineWidth=Math.max(1,[1.5,3.5,5,8,10][k]*Math.sqrt(s*2.6))+(outline?1.8:0)
       ctx.stroke(path)
     }
     for(const p of layer.labels){
       if(p.lat>=lo.lat&&p.lat<=hi.lat&&p.lng>=lo.lng&&p.lng<=hi.lng)
         labels.push({name:p.name,x:xx(p.lng),y:yy(p.lat),k:6,angle:0})
     }
     ctx.textAlign='center';ctx.textBaseline='middle'
     for(const {name,x,y,k,angle} of labels.sort((a,b)=>b.k-a.k)){
       if(names.has(name)||name.length>14||x<22||x>w-22||y<12||y>h-17)continue
       const half=name.length*6.3
       const box=[x,y,Math.abs(Math.cos(angle))*half+9,Math.abs(Math.sin(angle))*half+11]
       if(busy.some(b=>Math.abs(x-b[0])<box[2]+b[2]&&Math.abs(y-b[1])<box[3]+b[3]))continue
       busy.push(box);names.add(name)
       ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.font=(k===6?'bold ':'')+'12px Microsoft YaHei, sans-serif'
       ctx.strokeStyle=dark?'#1a2028':'#fff';ctx.lineWidth=3;ctx.strokeText(name,0,0)
       ctx.fillStyle=dark?(k===6?'#8de7d5':'#fff2dd'):k===6?'#206c65':'#5e5549';ctx.fillText(name,0,0);ctx.restore()
     }
     function dot(p,color,title){
       const x=xx(p.lng),y=yy(p.lat)
       ctx.fillStyle=color;ctx.strokeStyle='white';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fill();ctx.stroke()
       ctx.fillRect(x-26,y-36,52,22);ctx.fillStyle='#fff';ctx.font='bold 12px Microsoft YaHei';ctx.fillText(title,x,y-25)
     }
     if(origin&&point){
       ctx.setLineDash([5,5]);ctx.strokeStyle=dark?'#8adffd':'#205d72';ctx.lineWidth=2;ctx.beginPath()
       ctx.moveTo(xx(origin.lng),yy(origin.lat));ctx.lineTo(xx(point.lng),yy(point.lat));ctx.stroke();ctx.setLineDash([])
       dot(origin,'#205d72','起点')
     }
     if(point)dot(point,'#962449','集合点')
     const dist=level<2?500:level<5?100:50
     ctx.textAlign='left';ctx.fillStyle=dark?'#faf7ec':'#293e3d';ctx.fillRect(10,h-9,dist*s,3)
     ctx.font='12px sans-serif';ctx.strokeStyle=dark?'#151920':'white';ctx.strokeText(dist+' m',10,h-18);ctx.fillText(dist+' m',10,h-18)
   }
   function center(v){view=v;level=4;draw()}
   function marker(p){
     attempt++;point=p;origin=null;result('');sayMap('')
     find('.matches').replaceChildren()
     if(!host)query.value=''
     find('.tip').textContent=host?'拖动地图，点按具体入口放置公开标记。搜索只移动视图。':'拖动地图，点按任意起点测直线距离。归位可回到集合点。'
     find('.pinText').textContent=point?'集合点 · '+show(point)+'（纬度、经度）':'尚未标点，将只发布文字地址。'
     if(host)find('.clearPin').hidden=!p
     else{
       find('.go').hidden=!point;find('.device').disabled=!point
       if(point)find('.go').href='https://uri.amap.com/marker?position='+point.lng+','+point.lat+'&name=%E9%9B%86%E5%90%88%E7%82%B9&coordinate=wgs84&callnative=0'
       else find('.go').removeAttribute('href')
     }
     center(point||centre)
   }
   function select(p){
     if(!loaded)return
     if(!inside(p)){sayMap('已超出本地街道图范围，请归位后再点选。');return}
     if(host){const zoom=level;marker(p);level=zoom;onSelect(p)}
     else if(point){
       attempt++;origin=p
       result('手选起点至集合点，直线约 '+metres(distance(origin,point))+'。')
       draw()
     }
   }
   function search(){
     const term=query.value.trim().toLowerCase(),panel=find('.matches')
     panel.replaceChildren()
     if(!loaded){sayMap('请先重载街道图。');return}
     if(!term){sayMap('请输入街道或地标名称。');query.focus();return}
     const seen=new Set()
     for(const item of layer.labels){
       if(!item.name.toLowerCase().includes(term)||seen.has(item.name))continue
       seen.add(item.name)
       const b=document.createElement('button')
       b.type='button';b.className='alt';b.textContent=item.name+' · '+item.kind
       b.onclick=()=>{center(item);query.value=item.name;panel.replaceChildren();sayMap('已移至 '+item.name+' 附近，请点选具体位置。')}
       panel.append(b)
       if(seen.size===6)break
     }
     sayMap(seen.size?'选择一处查看附近街道，尚未改变标记。':'本地图未收录该名称。请试附近街道或手动点选，不推测地址。')
   }
   find('.locateQuery').onclick=search
   query.oninput=()=>{sayMap('');find('.matches').replaceChildren()}
   query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search()}}
   find('.plus').onclick=()=>{level=Math.min(level+1,sizes.length-1);draw()}
   find('.minus').onclick=()=>{level=Math.max(level-1,0);draw()}
   find('.focus').onclick=()=>{sayMap('');center(point||centre)}
   canvas.onpointerdown=e=>{if(!e.isPrimary)return;canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,v:view}}
   canvas.onpointermove=e=>{
     if(!drag||!e.isPrimary)return
     const dx=e.clientX-drag.x,dy=e.clientY-drag.y
     if(Math.hypot(dx,dy)>6)drag.moved=true
     if(drag.moved){
       const p=project(-dx,-dy,drag.v)
       if(inside(p)){view=p;draw()}else sayMap('已到本地街道图边缘，可点击归位。')
     }
   }
   canvas.onpointerup=e=>{
     if(!drag||!e.isPrimary)return
     const r=canvas.getBoundingClientRect()
     if(!drag.moved)select(project(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2))
     drag=null
   }
   canvas.onpointercancel=()=>drag=null
   canvas.onkeydown=e=>{
     if(e.key==='Enter'){e.preventDefault();select(view)}
     const d={ArrowLeft:[-30,0],ArrowRight:[30,0],ArrowUp:[0,-30],ArrowDown:[0,30]}[e.key]
     if(d){e.preventDefault();const p=project(...d);if(inside(p)){view=p;draw()}}
   }
   if(host)find('.clearPin').onclick=()=>{marker(null);onSelect(null)}
   else find('.device').onclick=()=>{
     const turn=++attempt
     origin=null;draw()
     const manual='请点地图手选起点测距，或打开导航。'
     if(!window.isSecureContext){result('当前 HTTP 页面无法读取定位。'+manual);return}
     if(!navigator.geolocation){result('浏览器不支持定位。'+manual);return}
     result('等待定位授权，可随时改用手选起点。')
     navigator.geolocation.getCurrentPosition(pos=>{
       if(turn!==attempt||!point)return
       const n=distance({lat:pos.coords.latitude,lng:pos.coords.longitude},point)
       result('到集合点直线约 '+metres(n)+'，设备定位精度约 '+metres(pos.coords.accuracy)+'。')
     },err=>{
       if(turn===attempt)result((err.code===1?'未授权定位。':err.code===3?'定位超时。':'设备无法确定位置。')+manual)
     },{timeout:9000,maximumAge:0,enableHighAccuracy:false})
   }
   async function start(){
     if(loaded){draw();return}
     find('.again').hidden=true;sayMap('正在读取本地街道图…')
     try{await load();loaded=true;canvas.dataset.ready='true';sayMap('');draw()}
     catch{sayMap('本地街道图未加载。请检查与主办电脑的连接，仍可按文字地址到场。');find('.again').hidden=false}
   }
   find('.again').onclick=start
   if(window.ResizeObserver)new ResizeObserver(draw).observe(canvas)
   else window.addEventListener('resize',draw)
   marker(null)
   return {start,marker,get point(){return point}}
 }
 return {create,distance}
})()
