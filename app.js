'use strict';
const $=s=>document.querySelector(s); const $$=s=>[...document.querySelectorAll(s)];
const state={meme:null,memeImage:null,refs:[],regions:[],selected:null,mode:'draw',scale:1,offsetX:0,offsetY:0,baseScale:1,gesture:null,style:{globalStyle:'original',resemblance:5,humor:3,composition:5,globalNote:''}};
let db=null,saveTimer=null,toastTimer=null;let canvas=$('#editorCanvas'),ctx=canvas.getContext('2d'),view=$('#canvasViewport');
const MAX_BYTES=15*1024*1024,MAX_REFS=10;
let quickRefId=null,quickMemeBlob=null,quickReferenceBlob=null;
function toast(s){const el=$('#toast');el.textContent=s;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)}
function uid(){return crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`}
function nameFor(i){return `人物／素材 ${String.fromCharCode(65+i)}`}
function validFile(f){if(!f||!['image/png','image/jpeg','image/webp'].includes(f.type)){toast('只接受 JPG / PNG / WebP');return false}if(f.size>MAX_BYTES){toast('圖片不能超過 15 MB');return false}return true}
function fileToImage(blob){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(blob),im=new Image();im.onload=()=>{URL.revokeObjectURL(url);resolve(im)};im.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('無法讀取圖片'))};im.src=url})}
function previewBlob(img,blob){if(img.dataset.url)URL.revokeObjectURL(img.dataset.url);const url=URL.createObjectURL(blob);img.src=url;img.dataset.url=url;img.classList.remove('hidden')}
function switchTab(tab){$$('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===tab));$$('.panel').forEach(p=>p.classList.toggle('active',p.id===`panel-${tab}`));if(tab==='canvas')requestAnimationFrame(()=>{resizeCanvas();draw()});if(tab==='export')requestAnimationFrame(refreshExport);if(tab==='style')syncStyleFields();if(tab==='quick')requestAnimationFrame(updateQuickUI);if(tab==='regions'){if(!state.selected&&state.regions.length)state.selected=state.regions[0].id;renderCards();requestAnimationFrame(drawRegionPreview)}scrollTo({top:0,behavior:'smooth'})}
$$('.tab').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
$('#goCanvas').onclick=()=>{if(!state.meme){toast('請先上傳原始梗圖');return}switchTab('canvas')};$('#goRegions').onclick=()=>switchTab('regions');$('#backCanvas').onclick=()=>switchTab('canvas');
$('#memeInput').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!validFile(f))return;try{const im=await fileToImage(f);state.meme={name:f.name,blob:f};state.memeImage=im;state.regions=[];state.selected=null;$('#memeName').textContent=f.name;previewBlob($('#memePreview'),f);fitCanvas();renderQuick();renderCards();updateQuickUI();scheduleSave();toast('原始梗圖已載入')}catch(err){toast(err.message)}});
$('#referenceInput').addEventListener('change',async e=>{const fs=[...e.target.files];e.target.value='';let added=0;for(const f of fs){if(state.refs.length>=MAX_REFS){toast('參考素材最多 10 張');break}if(validFile(f)){try{await fileToImage(f);state.refs.push({id:uid(),name:nameFor(state.refs.length),blob:f,filename:f.name});added++}catch{toast('有圖片無法讀取')}}}renderRefs();updateQuickUI();scheduleSave();if(added)toast(`已新增 ${added} 張素材`)});
function renderRefs(){const box=$('#references');box.replaceChildren();$('#referenceCount').textContent=`${state.refs.length} 張`;if(!state.refs.length){box.innerHTML='<p class="empty">還沒有參考素材</p>';return}state.refs.forEach((ref,i)=>{const d=document.createElement('div');d.className='reference';const img=document.createElement('img');img.alt=ref.name;previewBlob(img,ref.blob);const input=document.createElement('input');input.value=ref.name;input.maxLength=35;input.setAttribute('aria-label','素材名稱');input.oninput=()=>{ref.name=input.value;renderCards();scheduleSave()};const del=document.createElement('button');del.textContent='移除素材';del.onclick=()=>{if(!confirm(`移除「${ref.name}」？相關區域參考會保留原 ID 但顯示已刪除。`))return;state.refs.splice(i,1);renderRefs();renderCards();scheduleSave()};d.append(img,input,del);box.append(d)});updateQuickUI()}
function resizeCanvas(){if(!view.clientWidth)return;const w=view.clientWidth,h=view.clientHeight,dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.setTransform(dpr,0,0,dpr,0,0);if(state.memeImage&&!state._fitDone)fitCanvas()}
function fitCanvas(){if(!state.memeImage||!view.clientWidth)return;const w=view.clientWidth,h=view.clientHeight,im=state.memeImage;state.scale=Math.min((w-24)/im.width,(h-24)/im.height,3);state.baseScale=state.scale;state.offsetX=(w-im.width*state.scale)/2;state.offsetY=(h-im.height*state.scale)/2;state._fitDone=true;draw()}
function screenToImage(x,y){return{x:(x-state.offsetX)/state.scale,y:(y-state.offsetY)/state.scale}}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function normRect(a,b){if(!state.memeImage)return null;const w=state.memeImage.width,h=state.memeImage.height,x1=clamp(Math.min(a.x,b.x),0,w),y1=clamp(Math.min(a.y,b.y),0,h),x2=clamp(Math.max(a.x,b.x),0,w),y2=clamp(Math.max(a.y,b.y),0,h);return{x:x1/w,y:y1/h,w:(x2-x1)/w,h:(y2-y1)/h}}
function regionRect(r){const im=state.memeImage;return {x:r.rect.x*im.width,y:r.rect.y*im.height,w:r.rect.w*im.width,h:r.rect.h*im.height}}
function draw(){if(!ctx||!view.clientWidth)return;const w=view.clientWidth,h=view.clientHeight;ctx.clearRect(0,0,w,h);$('#canvasPlaceholder').classList.toggle('hidden',!!state.memeImage);if(!state.memeImage)return;ctx.save();ctx.translate(state.offsetX,state.offsetY);ctx.scale(state.scale,state.scale);ctx.drawImage(state.memeImage,0,0);state.regions.forEach((r,i)=>{const rr=regionRect(r),sel=state.selected===r.id,color=sel?'#e97027':'#2d82df';ctx.fillStyle=sel?'rgba(233,112,39,.14)':'rgba(45,130,223,.10)';ctx.strokeStyle=color;ctx.lineWidth=2/state.scale;ctx.setLineDash([7/state.scale,4/state.scale]);ctx.fillRect(rr.x,rr.y,rr.w,rr.h);ctx.strokeRect(rr.x,rr.y,rr.w,rr.h);ctx.setLineDash([]);const f=14/state.scale,label=String(i+1).padStart(2,'0');ctx.font=`bold ${f}px sans-serif`;ctx.textBaseline='middle';const p=7/state.scale,lw=ctx.measureText(label).width+p*2,lh=22/state.scale;ctx.fillStyle=color;ctx.fillRect(rr.x,Math.max(0,rr.y-lh),lw,lh);ctx.fillStyle='white';ctx.fillText(label,rr.x+p,Math.max(lh/2,rr.y-lh/2))});if(state.gesture?.type==='draw'){const r=normRect(state.gesture.start,state.gesture.current);if(r){const rr={x:r.x*state.memeImage.width,y:r.y*state.memeImage.height,w:r.w*state.memeImage.width,h:r.h*state.memeImage.height};ctx.fillStyle='rgba(243,121,42,.12)';ctx.fillRect(rr.x,rr.y,rr.w,rr.h);ctx.strokeStyle='#ef7528';ctx.lineWidth=2/state.scale;ctx.setLineDash([5/state.scale,4/state.scale]);ctx.strokeRect(rr.x,rr.y,rr.w,rr.h)}}ctx.restore()}
function pointerPos(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
function hit(p){if(!state.memeImage)return null;const ip=screenToImage(p.x,p.y);return [...state.regions].reverse().find(r=>{const x=regionRect(r);return ip.x>=x.x&&ip.x<=x.x+x.w&&ip.y>=x.y&&ip.y<=x.y+x.h})}
const activePointers=new Map();let pinch=null;
canvas.addEventListener('pointerdown',e=>{if(!state.memeImage)return;canvas.setPointerCapture(e.pointerId);activePointers.set(e.pointerId,pointerPos(e));if(activePointers.size===2){const p=[...activePointers.values()],mid={x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2},dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);pinch={mid,dist,scale:state.scale,anchor:screenToImage(mid.x,mid.y)};state.gesture=null;return}const p=pointerPos(e),clicked=hit(p);if(clicked){state.selected=clicked.id;state.gesture={type:'move-region',start:p,initial:{...clicked.rect},id:clicked.id}}else if(state.mode==='pan'){state.gesture={type:'pan',start:p,ox:state.offsetX,oy:state.offsetY}}else{state.gesture={type:'draw',start:screenToImage(p.x,p.y),current:screenToImage(p.x,p.y)}}renderQuick();draw()});
canvas.addEventListener('pointermove',e=>{if(!activePointers.has(e.pointerId))return;const p=pointerPos(e);activePointers.set(e.pointerId,p);if(activePointers.size>=2){const pts=[...activePointers.values()],mid={x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2},dist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);if(pinch){state.scale=clamp(pinch.scale*dist/Math.max(pinch.dist,1),state.baseScale*.3,state.baseScale*8);state.offsetX=mid.x-pinch.anchor.x*state.scale;state.offsetY=mid.y-pinch.anchor.y*state.scale;draw()}return}const g=state.gesture;if(!g)return;if(g.type==='draw')g.current=screenToImage(p.x,p.y);if(g.type==='pan'){state.offsetX=g.ox+p.x-g.start.x;state.offsetY=g.oy+p.y-g.start.y}if(g.type==='move-region'){const r=state.regions.find(x=>x.id===g.id);if(r){const dx=(p.x-g.start.x)/state.scale/state.memeImage.width,dy=(p.y-g.start.y)/state.scale/state.memeImage.height;r.rect.x=clamp(g.initial.x+dx,0,1-r.rect.w);r.rect.y=clamp(g.initial.y+dy,0,1-r.rect.h)}}draw()});
function pointerEnd(e){activePointers.delete(e.pointerId);if(activePointers.size<2)pinch=null;if(activePointers.size)return;const g=state.gesture;state.gesture=null;if(!g)return;if(g.type==='draw'){const r=normRect(g.start,g.current);if(r&&r.w*state.memeImage.width>=12&&r.h*state.memeImage.height>=12){const id=uid();state.regions.push({id,rect:r,title:`區域 ${String(state.regions.length+1).padStart(2,'0')}`,action:'person',refId:'',description:'',preserve:'',originalKeep:[],referenceKeep:[],originalNote:'',referenceNote:'',performance:{appearance:'selected',expression:'original',gesture:'original',expressionNote:'',gestureNote:'',appearanceNote:'',intensity:'faithful'}});state.selected=id;toast('已建立新框選，請到「修改卡片」設定內容')}}renderQuick();draw();renderCards();scheduleSave()}
canvas.addEventListener('pointerup',pointerEnd);canvas.addEventListener('pointercancel',pointerEnd);
function zoom(f){if(!state.memeImage)return;const mid={x:view.clientWidth/2,y:view.clientHeight/2},anchor=screenToImage(mid.x,mid.y);state.scale=clamp(state.scale*f,state.baseScale*.3,state.baseScale*8);state.offsetX=mid.x-anchor.x*state.scale;state.offsetY=mid.y-anchor.y*state.scale;draw()}
$('#zoomIn').onclick=()=>zoom(1.25);$('#zoomOut').onclick=()=>zoom(.8);$('#fitCanvas').onclick=fitCanvas;$('#drawMode').onclick=()=>mode('draw');$('#panMode').onclick=()=>mode('pan');function mode(m){state.mode=m;$('#drawMode').classList.toggle('selected',m==='draw');$('#panMode').classList.toggle('selected',m==='pan');$('#drawMode').setAttribute('aria-pressed',m==='draw');$('#panMode').setAttribute('aria-pressed',m==='pan');$('#canvasHint').textContent=m==='draw'?'拖曳空白處畫框，拖曳已有的框可以移動它。':'拖曳移動畫布，雙指縮放。點框可以選取。'}
view.addEventListener('wheel',e=>{if(!state.memeImage)return;e.preventDefault();const p=pointerPos(e),anchor=screenToImage(p.x,p.y);state.scale=clamp(state.scale*(e.deltaY<0?1.07:.93),state.baseScale*.3,state.baseScale*8);state.offsetX=p.x-anchor.x*state.scale;state.offsetY=p.y-anchor.y*state.scale;draw()},{passive:false});
function renderQuick(){const box=$('#regionQuickList');box.replaceChildren();$('#regionCount').textContent=`${state.regions.length} 區`;if(!state.regions.length){box.innerHTML='<p class="empty">框選後會顯示在這裡</p>';return}state.regions.forEach((r,i)=>{const b=document.createElement('button');b.className='quick-item'+(r.id===state.selected?' active':'');const n=document.createElement('span');n.className='quick-number';n.textContent=String(i+1).padStart(2,'0');const content=document.createElement('span');const label=document.createElement('strong');label.textContent=r.title||`區域 ${i+1}`;const small=document.createElement('small');small.textContent=actionText(r.action);content.append(label,small);b.append(n,content);b.onclick=()=>{state.selected=r.id;renderQuick();draw();switchTab('regions');document.getElementById('region-'+r.id)?.scrollIntoView({behavior:'smooth',block:'center'})};box.append(b)})}
function actionText(v){return {person:'替換人物',object:'修改物件',text:'修改文字',remove:'移除內容',custom:'自訂修改',keep:'保留不變'}[v]||'自訂修改'}
function makeField(label,control){const w=document.createElement('div');w.className='form-field';const l=document.createElement('label');l.textContent=label;w.append(l,control);return w}
function input(v,fn){const el=document.createElement('input');el.type='text';el.value=v||'';el.addEventListener('input',e=>{fn(e.target.value);scheduleSave()});return el}
function textarea(v,fn,placeholder){const el=document.createElement('textarea');el.value=v||'';el.placeholder=placeholder||'';el.addEventListener('input',e=>{fn(e.target.value);scheduleSave()});return el}
// Preview coordinates use the original image dimensions; the browser scales the canvas for display.
const regionPreviewCanvas=$('#regionPreviewCanvas');
function drawRegionPreview(){
  const cv=regionPreviewCanvas,im=state.memeImage,empty=$('#regionPreviewEmpty');
  empty.classList.toggle('hidden',!!im);
  if(!im){cv.width=1;cv.height=1;cv.style.display='none';return}
  cv.style.display='block';
  const max=1200,ratio=Math.min(1,max/Math.max(im.width,im.height));
  const w=Math.max(1,Math.round(im.width*ratio)),h=Math.max(1,Math.round(im.height*ratio));
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  const c=cv.getContext('2d');c.clearRect(0,0,w,h);c.drawImage(im,0,0,w,h);
  state.regions.forEach((r,i)=>{
    const x=r.rect.x*w,y=r.rect.y*h,rw=r.rect.w*w,rh=r.rect.h*h;
    const selected=r.id===state.selected,color=selected?'#e97027':'#2d82df';
    c.fillStyle=selected?'rgba(233,112,39,.20)':'rgba(45,130,223,.09)';c.fillRect(x,y,rw,rh);
    c.strokeStyle=color;c.lineWidth=selected?Math.max(3,w/220):Math.max(2,w/320);
    c.setLineDash(selected?[]:[Math.max(5,w/120),Math.max(3,w/230)]);c.strokeRect(x,y,rw,rh);c.setLineDash([]);
    const fs=Math.max(13,Math.min(30,w/24));c.font=`bold ${fs}px sans-serif`;
    const label=String(i+1).padStart(2,'0'),pw=Math.max(fs*2.2,c.measureText(label).width+fs*.7),ph=fs*1.5;
    const ly=y>=ph?y-ph:y;c.fillStyle=color;c.fillRect(x,ly,pw,ph);c.fillStyle='white';c.textBaseline='middle';c.fillText(label,x+fs*.3,ly+ph/2);
  });
}
function cropRegion(r){
  if(!state.memeImage)return '';
  const im=state.memeImage,rect=regionRect(r),c=document.createElement('canvas');
  const max=240,ratio=Math.min(1,max/Math.max(rect.w,rect.h));
  c.width=Math.max(1,Math.round(rect.w*ratio));c.height=Math.max(1,Math.round(rect.h*ratio));
  c.getContext('2d').drawImage(im,rect.x,rect.y,rect.w,rect.h,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.82);
}
function updateRegionSelection(scrollCard=false){
  $$('.region-card').forEach(card=>card.classList.toggle('active-region',card.dataset.id===state.selected));
  $$('.region-chip').forEach(chip=>{chip.classList.toggle('active',chip.dataset.id===state.selected);chip.setAttribute('aria-pressed',chip.dataset.id===state.selected?'true':'false')});
  drawRegionPreview();renderQuick();draw();
  if(scrollCard)document.getElementById('region-'+state.selected)?.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function selectRegion(id,scroll=false){state.selected=id;updateRegionSelection(scroll)}
regionPreviewCanvas.addEventListener('click',e=>{
  if(!state.memeImage)return;
  const bounds=regionPreviewCanvas.getBoundingClientRect(),x=(e.clientX-bounds.left)/bounds.width,y=(e.clientY-bounds.top)/bounds.height;
  const matches=state.regions.filter(r=>x>=r.rect.x&&x<=r.rect.x+r.rect.w&&y>=r.rect.y&&y<=r.rect.y+r.rect.h);
  if(!matches.length)return;
  // If rectangles overlap, prefer the currently unselected smallest containing region.
  const ordered=matches.sort((a,b)=>(a.rect.w*a.rect.h)-(b.rect.w*b.rect.h));
  selectRegion(ordered.find(r=>r.id!==state.selected)?.id||ordered[0].id,true);
});
regionPreviewCanvas.addEventListener('keydown',e=>{
  if(!state.regions.length||!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key))return;
  e.preventDefault();const i=state.regions.findIndex(r=>r.id===state.selected),next=(i+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1)+state.regions.length)%state.regions.length;
  selectRegion(state.regions[next].id,true);
});
$('#togglePreview').onclick=()=>{
  const expanded=$('#previewPanel').classList.toggle('is-expanded');
  $('#togglePreview').textContent=expanded?'縮小預覽':'放大預覽';$('#togglePreview').setAttribute('aria-pressed',String(expanded));
  $('.region-preview-surface').classList.toggle('is-expanded',expanded);
};
// Phase 2.4 — source-specific role reenactment. Old drafts remain compatible.
function ensurePerformance(r){
 if(!r.performance||typeof r.performance!=='object')r.performance={};
 const defaults={appearance:'selected',expression:'original',gesture:'original',appearanceNote:'',expressionNote:'',gestureNote:'',intensity:'faithful'};
 for(const [key,value] of Object.entries(defaults))if(r.performance[key]===undefined)r.performance[key]=value;
 return r.performance;
}
function namedSource(id){const idx=state.refs.findIndex(ref=>ref.id===id);return idx>=0?`素材 ${String.fromCharCode(65+idx)}（${state.refs[idx].name}）`:'已刪除的參考素材';}
function resolvedSource(r,field){
 const perf=ensurePerformance(r),v=perf[field];
 if(v==='original')return '原始梗圖的對應角色';
 if(v==='selected')return r.refId?namedSource(r.refId):'【尚未指定人物參考素材】';
 if(v==='custom')return `自訂描述${perf[field+'Note']?.trim()?`（${perf[field+'Note'].trim()}）`:'【請補充描述】'}`;
 if(v.startsWith('ref:'))return namedSource(v.slice(4));
 return '原始梗圖的對應角色';
}
function performanceLines(r){
 const perf=ensurePerformance(r);
 const intensity={faithful:'忠實重演指定表情，維持細微神情與情緒',moderate:'在指定表情基礎上適度誇張，但不改變其核心情緒',dramatic:'強化指定表情的戲劇張力與搞笑感，仍須可辨識原本神情'}[perf.intensity]||'忠實重演指定表情';
 return [`  角色外貌來源：${resolvedSource(r,'appearance')}；以此來源的五官、臉型、髮型辨識特徵塑造角色。`,
 `  表情神情來源：${resolvedSource(r,'expression')}；重現眼神、眉毛、嘴型、情緒，不要自動改成參考素材照片的表情。`,
 `  姿勢動作來源：${resolvedSource(r,'gesture')}；依指定來源重演身體方向、手勢與人物互動。`,
 `  表情演出強度：${intensity}。`];
}
function buildPerformanceEditor(r){
 const perf=ensurePerformance(r),section=document.createElement('fieldset');section.className='performance-group';
 const legend=document.createElement('legend');legend.textContent='🎬 角色重演｜外貌、表情、動作分開指定';section.append(legend);
 const hint=document.createElement('p');hint.className='performance-hint';hint.textContent='預設：外貌取自選用素材；神情與動作忠實重演原梗圖。選素材只改變所指定的那一項，不會一併套用其他表情或姿勢。';section.append(hint);
 const preview=document.createElement('div');preview.className='performance-summary';
 const update=()=>{preview.textContent=`外貌：${resolvedSource(r,'appearance')}｜表情：${resolvedSource(r,'expression')}｜動作：${resolvedSource(r,'gesture')}`;scheduleSave()};
 const categories=[['appearance','① 人物外貌以哪張圖為準？','appearanceNote','例如：保留明顯的瀏海、眼鏡'],['expression','② 臉部表情與神情以哪張圖為準？','expressionNote','例如：挑眉、抿嘴、眼神狡黠'],['gesture','③ 身體姿勢與手勢以哪張圖為準？','gestureNote','例如：左手比讚、身體向前傾']];
 for(const [key,label,noteKey,placeholder] of categories){
  const wrap=document.createElement('div');wrap.className='performance-source';const select=document.createElement('select');
  select.add(new Option('原始梗圖中的角色','original'));
  select.add(new Option('此區域已選擇的參考素材','selected'));
  state.refs.forEach((ref,i)=>select.add(new Option(`素材 ${String.fromCharCode(65+i)}｜${ref.name}`,'ref:'+ref.id)));
  select.add(new Option('自訂文字描述','custom'));
  if(![...select.options].some(o=>o.value===perf[key]))perf[key]=key==='appearance'?'selected':'original';
  select.value=perf[key];
  const custom=textarea(perf[noteKey]||'',value=>{perf[noteKey]=value;update()},placeholder);
  custom.classList.toggle('hidden',perf[key]!=='custom');custom.setAttribute('aria-label',label+'自訂描述');
  select.onchange=()=>{perf[key]=select.value;custom.classList.toggle('hidden',select.value!=='custom');update()};
  wrap.append(makeField(label,select),custom);section.append(wrap);
 }
 const intensity=document.createElement('select');[['faithful','忠實重演（預設）'],['moderate','適度誇張'],['dramatic','高度戲劇化']].forEach(([val,label])=>intensity.add(new Option(label,val)));intensity.value=perf.intensity;intensity.onchange=()=>{perf.intensity=intensity.value;update()};section.append(makeField('④ 表情演出強度',intensity));
 section.append(preview);update();return section;
}
function renderCards(){
  const box=$('#regionCards'),chips=$('#regionChips');box.replaceChildren();chips.replaceChildren();
  if(!state.regions.length){box.innerHTML='<div class="empty-state">尚無框選區域。回到「框選」分頁新增。</div>';drawRegionPreview();return}
  if(!state.regions.some(r=>r.id===state.selected))state.selected=state.regions[0].id;
  state.regions.forEach((r,i)=>{
    const label=String(i+1).padStart(2,'0');
    const chip=document.createElement('button');chip.type='button';chip.className='region-chip';chip.dataset.id=r.id;chip.textContent=`${label} ${r.title||'未命名區域'}`;chip.onclick=()=>selectRegion(r.id,true);chips.append(chip);
    const card=document.createElement('article');card.className='card region-card';card.id='region-'+r.id;card.dataset.id=r.id;
    const heading=document.createElement('div');heading.className='region-card-heading';
    const crop=document.createElement('img');crop.className='region-crop';crop.src=cropRegion(r);crop.alt=`${label} 區域局部縮圖`;
    const headerButton=document.createElement('button');headerButton.type='button';headerButton.className='region-card-header-button';headerButton.setAttribute('aria-label',`選取區域 ${label}`);
    const title=document.createElement('h2');const num=document.createElement('span');num.className='number';num.textContent=label;title.append(num,document.createTextNode(r.title||'修改區域'));headerButton.append(title);headerButton.onclick=()=>selectRegion(r.id);heading.append(crop,headerButton);card.append(heading);
    card.addEventListener('focusin',()=>{if(state.selected!==r.id)selectRegion(r.id)});
    card.append(makeField('區域名稱',input(r.title,v=>{r.title=v;title.lastChild.textContent=v||'修改區域';chip.textContent=`${label} ${v||'未命名區域'}`;renderQuick()})));
    const sel=document.createElement('select');[['person','替換人物'],['object','修改物件'],['text','修改文字'],['remove','移除內容'],['custom','自訂修改'],['keep','保留不變']].forEach(([v,l])=>sel.add(new Option(l,v)));
    sel.value=r.action;sel.onchange=()=>{r.action=sel.value;renderCards();renderQuick();scheduleSave();document.getElementById('region-'+r.id)?.scrollIntoView({block:'nearest'})};card.append(makeField('修改類型',sel));
    if(['person','object'].includes(r.action)){const ref=document.createElement('select');ref.add(new Option('未指定參考素材',''));state.refs.forEach(x=>ref.add(new Option(x.name,x.id)));if(r.refId&&!state.refs.some(x=>x.id===r.refId))ref.add(new Option('原素材已移除',r.refId));ref.value=r.refId;ref.onchange=()=>{r.refId=ref.value;renderCards();scheduleSave()};card.append(makeField('參考來源',ref))}
    if(r.action==='person')card.append(buildPerformanceEditor(r));
    card.append(makeField(r.action==='text'?'替換後的文字':'① 希望修改成什麼樣子？',textarea(r.description,v=>r.description=v,r.action==='person'?'補充演出要求（選填），例如：兩人有默契地看向鏡頭':'描述替換後的表情、動作、服裝或物件變化')));
    // Separate preservation rules by origin; migrate legacy single-field data to the source-image note.
    const oldPreserve=(r.preserve||'').trim();
    if(!Array.isArray(r.originalKeep))r.originalKeep=[];
    if(!Array.isArray(r.referenceKeep))r.referenceKeep=[];
    if(typeof r.originalNote!=='string')r.originalNote=oldPreserve;
    if(typeof r.referenceNote!=='string')r.referenceNote='';
    const group=(heading,prop,opts)=>{
      const section=document.createElement('fieldset');section.className='preserve-group';
      const legend=document.createElement('legend');legend.textContent=heading;section.append(legend);
      const choices=document.createElement('div');choices.className='preserve-choices';
      opts.forEach(option=>{const label=document.createElement('label');label.className='preserve-option';const cb=document.createElement('input');cb.type='checkbox';cb.checked=r[prop].includes(option);cb.onchange=()=>{r[prop]=cb.checked?[...new Set([...r[prop],option])]:r[prop].filter(x=>x!==option);scheduleSave()};label.append(cb,document.createTextNode(option));choices.append(label)});
      section.append(choices);
      const noteKey=prop==='originalKeep'?'originalNote':'referenceNote';
      section.append(makeField('其他需要保留的細節（選填）',textarea(r[noteKey]||'',v=>r[noteKey]=v,prop==='originalKeep'?'例如：手持筆記本、人物站位、背景':'例如：左臉的痣、特殊眼鏡框')));
      return section;
    };
    card.append(group('② 原始梗圖需要保留什麼？','originalKeep',['人物姿勢','手勢與動作','服裝','背景與構圖','原本表情']));
    if(['person','object'].includes(r.action))card.append(group('③ 參考素材需要保留什麼？','referenceKeep',['臉型與五官','髮型','眼鏡或配件','膚色','其他辨識特徵']));
    const actions=document.createElement('div');actions.className='card-actions';const loc=document.createElement('button');loc.className='secondary';loc.textContent='在畫布中查看';loc.onclick=()=>{state.selected=r.id;switchTab('canvas');renderQuick();draw()};const del=document.createElement('button');del.className='danger';del.textContent='刪除此區域';del.onclick=()=>{state.regions=state.regions.filter(x=>x.id!==r.id);if(state.selected===r.id)state.selected=state.regions[0]?.id||null;renderCards();renderQuick();draw();scheduleSave()};actions.append(loc,del);card.append(actions);box.append(card);
  });
  updateRegionSelection();
}
function legacyPrompt(){return ['請以我提供的梗圖原圖及參考圖片重新創作梗圖，並依照框選標註圖中的編號執行以下修改：','',...state.regions.map((r,i)=>{const ref=state.refs.find(x=>x.id===r.refId);return `${String(i+1).padStart(2,'0')}｜${r.title||'未命名區域'}：${actionText(r.action)}${ref?`，參考「${ref.name}」`:''}。${r.description||''}${r.preserve?` 必須保留：${r.preserve}。`:''}`}), '','請盡可能維持未標註部分的原始構圖。此為 AI 創作梗圖，依照提供的參考素材生成，不需先解釋。','', '注意：這是第一階段的指令預覽，尚未附加標註圖片、整體風格及完整任務包。'].join('\n')}
$('#previewPrompt').onclick=()=>switchTab('style');$('#copyPrompt').onclick=async()=>{try{await navigator.clipboard.writeText(buildPrompt());toast('已複製指令')}catch{toast('無法自動複製，請選取文字複製')}};

const STYLE_LABELS={original:'盡量保留原梗圖視覺風格',realistic:'寫實搞笑照片風格',comic:'誇張漫畫插畫風格',line:'純黑白簡單線條，適合手繪',doodle:'聯絡簿塗鴉風格，線條清楚而簡化'};
function syncStyleFields(){for(const id of ['globalStyle','resemblance','humor','composition','globalNote']){$('#'+id).value=state.style[id]}for(const id of ['resemblance','humor','composition'])$('#'+id+'Value').textContent=state.style[id]+' / 5'}
for(const id of ['globalStyle','resemblance','humor','composition','globalNote'])$('#'+id).addEventListener('input',e=>{state.style[id]=['resemblance','humor','composition'].includes(id)?Number(e.target.value):e.target.value;if(id!=='globalStyle'&&id!=='globalNote')$('#'+id+'Value').textContent=e.target.value+' / 5';scheduleSave()});
$('#backRegions').onclick=()=>switchTab('regions');$('#goExport').onclick=()=>switchTab('export');
function buildPrompt(){
 const s=state.style;
 const lines=['請以我附上的圖片重新創作一張梗圖：讓指定的參考人物自然重新演出原始梗圖角色，而不是只將素材臉孔貼到原圖上。請直接生成圖片。這是趣味創作，不是現實事件紀錄。','','【附件對應】','任務總覽圖：左側是原始梗圖與編號標註圖，右側是有清楚標籤的參考素材。請直接依照圖片上的標籤判斷，不要依賴附件檔名。','原始梗圖：總覽圖中的「原始梗圖」區；若另外附有獨立原始梗圖，優先參考該圖的構圖、姿勢、場景細節。','區域標註圖：總覽圖中的「區域標註圖」區；若另外附有獨立區域標註圖，依其中的 01、02 等框線確認要修改的位置；框線與編號只供定位，不得出現在成品中。'];
 state.refs.forEach((r,i)=>lines.push(`素材 ${String.fromCharCode(65+i)}：總覽圖中標記「${String.fromCharCode(65+i)}」的 ${r.name}。若另外附上相同素材的高解析度原圖，請用於辨識外貌與細節。`));
 lines.push('','【區域修改指令】');
 if(!state.regions.length)lines.push('尚未建立區域標註。請依照整體風格設定處理原圖。');
 state.regions.forEach((r,i)=>{
  const refIndex=state.refs.findIndex(x=>x.id===r.refId),ref=refIndex>=0?`；參考來源：總覽圖素材 ${String.fromCharCode(65+refIndex)}（${state.refs[refIndex].name}）`:r.refId?'；注意：指定的參考素材已被刪除':'';
  const desc=r.description?.trim()||'未提供其他描述';
  const orig=[...(r.originalKeep||[]),r.originalNote?.trim()||(r.preserve?.trim()||'')].filter(Boolean);
  const source=[...(r.referenceKeep||[]),r.referenceNote?.trim()||''].filter(Boolean);
  lines.push(`${String(i+1).padStart(2,'0')}｜${r.title||'未命名區域'}：${actionText(r.action)}${ref}。`);
  if(r.action==='person')lines.push(...performanceLines(r));
  lines.push(`  ${r.action==='person'?'額外演出要求':'修改後效果'}：${desc}。`);
  if(orig.length)lines.push(`  原始梗圖其他保留條件：${orig.join('、')}。（若與上述明確指定的外貌／表情／動作來源衝突，以各項來源設定為優先。）`);
  if(source.length&&['person','object'].includes(r.action))lines.push(`  參考素材其他保留條件：${source.join('、')}。（僅套用與指定參考項目相容的特徵，勿擅自改變表情或動作來源。）`);
 });
 lines.push('','【演出來源優先原則】','每個角色的外貌、表情、動作三者分開控制。外貌來源提供人物辨識度，表情來源提供眼神與嘴部神情，動作來源提供身體姿勢與手勢。','即使外貌取自素材照片，也不能自行複製該素材的表情或手勢；除非對應欄位明確選擇了該素材。','原梗圖的幽默感、角色關係與場景節奏必須保留；若來源互相矛盾，優先遵循區域的三項指定，再自然調整融合。','','【全域風格】',`畫風：${STYLE_LABELS[s.globalStyle]||STYLE_LABELS.original}。`,`人物相似度：${s.resemblance}/5（${s.resemblance>=4?'高度保留參考人物臉型、五官與髮型辨識特徵':s.resemblance<=2?'允許更多風格化處理':'兼顧參考人物辨識度與畫風'}）。`,`搞笑誇張度：${s.humor}/5（${s.humor>=4?'可放大表情與動作喜劇效果':s.humor<=2?'保持自然克制':'適度誇張'}）。`,`構圖保留度：${s.composition}/5（${s.composition>=4?'盡量維持原圖人物相對位置、鏡頭角度及重要物品':s.composition<=2?'允許為了創作調整原構圖':'保留主要畫面配置'}）。`);
 if(s.globalNote?.trim())lines.push(`額外全圖要求：${s.globalNote.trim()}`);
 lines.push('','【最後輸出】','優先依照標註區域讓指定角色重新演出；未標註部分盡可能保留原圖的重要特徵。','不要在最終圖片中加入任何區域矩形、編號、輔助標示或無要求的額外文字。','直接生成圖片，不用先回覆長篇分析。');return lines.join('\n');
}
function annotatedCanvas(){if(!state.memeImage)throw Error('請先上傳原始梗圖');const im=state.memeImage,max=2600,ratio=Math.min(1,max/Math.max(im.width,im.height));const w=Math.max(1,Math.round(im.width*ratio)),h=Math.max(1,Math.round(im.height*ratio)),cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d');c.drawImage(im,0,0,w,h);state.regions.forEach((r,i)=>{const x=r.rect.x*w,y=r.rect.y*h,rw=r.rect.w*w,rh=r.rect.h*h,color=['#ef7528','#2d82df','#17a47f','#9b59b6','#c18b20'][i%5];c.fillStyle=color+'24';c.fillRect(x,y,rw,rh);c.strokeStyle=color;c.lineWidth=Math.max(2,w/350);c.setLineDash([Math.max(5,w/130),Math.max(3,w/230)]);c.strokeRect(x,y,rw,rh);c.setLineDash([]);const fs=Math.max(14,Math.min(36,w/27));c.font=`bold ${fs}px sans-serif`;const label=String(i+1).padStart(2,'0'),p=fs*.45,lw=c.measureText(label).width+p*2,lh=fs*1.55,ly=y>=lh?y-lh:y;c.fillStyle=color;c.fillRect(x,ly,lw,lh);c.textBaseline='middle';c.fillStyle='#ffffff';c.fillText(label,x+p,ly+lh/2)});return cv}
function canvasBlob(cv,type='image/png'){return new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(Error('圖片輸出失敗')),type))}
function safeName(name){return String(name||'image').replace(/[\\/:*?"<>|\x00-\x1F]/g,'_').slice(0,80)}
function extFor(b){return b.type==='image/png'?'png':b.type==='image/webp'?'webp':'jpg'}
function itemsForExport(){const arr=[{name:'01_original_meme.'+extFor(state.meme.blob),blob:state.meme.blob}];state.refs.forEach((r,i)=>arr.push({name:`references/reference_${String(i+1).padStart(2,'0')}_${safeName(r.name)}.${extFor(r.blob)}`,blob:r.blob}));return arr}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
// Render a clearly labeled overview at up to ~3000px wide. The image is for relationship identification,
// not a substitute for separate full-resolution reference photos.
async function overviewCanvas(){
 if(!state.memeImage)throw Error('請先上傳原始梗圖');
 const refs=await Promise.all(state.refs.map(async r=>({name:r.name,image:await fileToImage(r.blob)})));
 const w=2600,pad=68,gap=44,left=1170,right=w-left-pad*2-gap;
 const header=150,captionH=82,boxGap=44;
 const maxMemeH=1250,memeRatio=Math.min(left/state.memeImage.width,maxMemeH/state.memeImage.height);
 const memeH=Math.round(state.memeImage.height*memeRatio);
 const leftSectionH=(memeH+captionH)*2+boxGap;
 const cardW=(right-30)/2,photoH=430,refRows=Math.ceil(refs.length/2);
 const rightSectionH=refRows?refRows*(photoH+captionH+24):200;
 const h=Math.max(780,header+Math.max(leftSectionH,rightSectionH)+pad*2);
 const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d');
 c.fillStyle='#f6f5f1';c.fillRect(0,0,w,h);
 c.fillStyle='#213b34';c.font='bold 64px sans-serif';c.fillText('MEME CREATION BOARD',pad,100);
 c.font='30px sans-serif';c.fillStyle='#65736b';c.fillText('參考圖與編號標註僅供創作指示，請勿出現在生成結果中',pad,143);
 function rounded(x,y,cw,ch){c.fillStyle='#ffffff';c.beginPath();c.roundRect(x,y,cw,ch,20);c.fill()}
 function text(s,x,y,sz=32,bold=false,color='#253b32'){c.fillStyle=color;c.font=`${bold?'bold ':''}${sz}px sans-serif`;c.fillText(s,x,y)}
 function imageFit(im,x,y,bw,bh){let r=Math.min(bw/im.width,bh/im.height);const iw=im.width*r,ih=im.height*r;c.drawImage(im,x+(bw-iw)/2,y+(bh-ih)/2,iw,ih)}
 let y=header+16;
 rounded(pad,y,left,memeH+captionH);text('原始梗圖',pad+24,y+47,35,true);imageFit(state.memeImage,pad+8,y+captionH,left-16,memeH-8);
 y+=memeH+captionH+boxGap;
 rounded(pad,y,left,memeH+captionH);text('區域標註圖',pad+24,y+47,35,true);imageFit(annotatedCanvas(),pad+8,y+captionH,left-16,memeH-8);
 let rx=pad+left+gap,ry=header+16;
 text('參考素材（標籤對照）',rx,ry+36,37,true);ry+=70;
 if(!refs.length)text('尚未加入參考素材',rx,ry+65,28,false,'#65736b');
 for(let i=0;i<refs.length;i++){
  const col=i%2,row=Math.floor(i/2),x=rx+col*(cardW+30),cy=ry+row*(photoH+captionH+24);
  rounded(x,cy,cardW,photoH+captionH+14);
  imageFit(refs[i].image,x+14,cy+12,cardW-28,photoH-24);
  c.fillStyle='#213b34';c.fillRect(x+10,cy+photoH+7,56,48);
  text(String.fromCharCode(65+i),x+25,cy+photoH+42,33,true,'#ffffff');
  const label=(refs[i].name||`素材 ${String.fromCharCode(65+i)}`).slice(0,15);
  text(label,x+80,cy+photoH+42,27,true);
 }
 return cv;
}
async function copyImageBlob(blob,label){
 if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('瀏覽器不支援圖片剪貼簿');
 // ClipboardItem image/png has widest browser interoperability. Keep high original resolution.
 const im=await fileToImage(blob),cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;cv.getContext('2d').drawImage(im,0,0);
 const png=await canvasBlob(cv);await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);toast(`已複製${label}`);
}
// Web Share API is an optional convenience, not an automatic ChatGPT integration.
// File labels are embedded in the overview because recipient apps may rename attachments.
let preparedShare=null;
async function prepareShare(){
 if(!state.memeImage){preparedShare=null;return}
 const cv=await overviewCanvas();const overview=await canvasBlob(cv);
 const annotated=await canvasBlob(annotatedCanvas());
 // Precision mode includes every uploaded reference, including those not assigned to a region.
 const extras=[...state.refs];
 preparedShare={overview,annotated,original:state.meme.blob,extras};
}
function currentShareMode(){return document.querySelector('input[name="exportMode"]:checked')?.value||'precision'}
function updateShareCount(){
 const precise=currentShareMode()==='precision';
 const names=precise?['任務總覽圖','原始梗圖','區域標註圖',...state.refs.map((r,i)=>`素材 ${String.fromCharCode(65+i)}（${r.name}）`)]:['任務總覽圖'];
 $('#shareStatus').textContent=`預計分享 ${names.length} 張圖片＋Prompt：${names.join('、')}。實際接收數量請在分享目標 App 確認。`;
}
document.querySelectorAll('input[name="exportMode"]').forEach(el=>el.addEventListener('change',updateShareCount));
async function createSharePayload(){
 if(!preparedShare)await prepareShare();
 if(!preparedShare)throw Error('請先上傳原始梗圖');
 const files=[new File([preparedShare.overview],'Meme-Task-Overview.png',{type:'image/png'})];
 if(currentShareMode()==='precision'){
  files.push(new File([preparedShare.original],`01_original_meme.${extFor(preparedShare.original)}`,{type:preparedShare.original.type||'image/png'}));
  files.push(new File([preparedShare.annotated],'02_annotated_meme.png',{type:'image/png'}));
  for(const r of preparedShare.extras){
   const index=state.refs.indexOf(r),letter=String.fromCharCode(65+index);
   files.push(new File([r.blob],`reference_${letter}.${extFor(r.blob)}`,{type:r.blob.type||'image/png'}));
  }
 }
 return {files,text:buildPrompt(),title:'Meme Prompt Studio 創作任務'};
}
$('#exportShare').onclick=async()=>{
 const btn=$('#exportShare');btn.disabled=true;btn.textContent='正在準備分享…';
 try{
  const payload=await createSharePayload();
  $('#shareStatus').textContent=`本次準備分享 ${payload.files.length} 張圖片＋Prompt：${payload.files.map(f=>f.name).join('、')}。請在接收端確認附件數量與文字是否完整。`;
  if(!navigator.share)throw Error('目前瀏覽器沒有提供原生分享功能');
  if(navigator.canShare&&!navigator.canShare({files:payload.files}))throw Error('此裝置不支援分享多張圖片');
  // Calls are made in the original button gesture wherever possible; Safari may still
  // reject after asynchronous preparation, so the manual backup always remains available.
  await navigator.share(payload);
  toast('已開啟系統分享；請確認接收 App 是否包含全部附件與 Prompt');
 }catch(err){if(err.name==='AbortError')toast('已取消分享');else toast(`分享未完成：${err.message}；可改用複製／下載`)}
 finally{btn.disabled=false;btn.textContent='↗ 分享創作任務到其他 App'}
};
async function refreshExport(){
 const img=$('#exportAnnotatedPreview'),files=$('#exportFiles'),overview=$('#exportOverviewPreview');files.replaceChildren();$('#exportPrompt').textContent=buildPrompt();
 if(!state.memeImage){img.classList.add('hidden');overview.classList.add('hidden');$('#exportEmpty').classList.remove('hidden');updateShareCount();return}
 $('#exportEmpty').classList.add('hidden');img.src=annotatedCanvas().toDataURL('image/png');img.classList.remove('hidden');updateShareCount();
 $('#overviewHint').textContent=state.refs.length>4?'目前有超過 4 張參考圖，總覽圖會縮小素材；建議再附上重要人物的高畫質原圖。':'總覽圖方便辨認素材與位置；若重視人物相似度，可另外附上個別高畫質原圖。';
 try{const cv=await overviewCanvas();overview.src=cv.toDataURL('image/png');overview.classList.remove('hidden');await prepareShare()}catch(e){console.warn(e);overview.classList.add('hidden')}
 const entries=[{label:'原始梗圖',name:'01_original_meme.'+extFor(state.meme.blob),blob:state.meme.blob},{label:'區域標註圖',name:'02_annotated_meme.png',annotated:true},...state.refs.map((r,i)=>({label:`素材 ${String.fromCharCode(65+i)} · ${r.name}`,name:`reference_${String(i+1).padStart(2,'0')}.${extFor(r.blob)}`,blob:r.blob}))];
 for(const item of entries){
  const d=document.createElement('div');d.className='export-file-item';
  const image=document.createElement('img');image.className='export-mini';image.alt=item.label;
  if(item.annotated)image.src=img.src;else previewBlob(image,item.blob);
  const title=document.createElement('span');title.className='export-file-name';title.textContent=item.label;
  const actions=document.createElement('div');actions.className='export-actions';
  const copy=document.createElement('button');copy.className='secondary small';copy.type='button';copy.textContent='複製圖片';
  copy.onclick=async()=>{try{if(item.annotated){const b=await canvasBlob(annotatedCanvas());await copyImageBlob(b,item.label)}else await copyImageBlob(item.blob,item.label)}catch(e){toast(e.message+'，可改用下載')}};
  const dl=document.createElement('button');dl.className='ghost small';dl.type='button';dl.textContent='下載';dl.onclick=async()=>{try{downloadBlob(item.annotated?await canvasBlob(annotatedCanvas()):item.blob,item.name)}catch(e){toast('無法下載：'+e.message)}};
  actions.append(copy,dl);d.append(image,title,actions);files.append(d);
 }
}
$('#exportRefresh').onclick=refreshExport;
async function copyText(text){try{await navigator.clipboard.writeText(text);toast('已複製 Prompt')}catch{toast('無法自動複製，請在下方指令預覽選取文字')}}
$('#exportCopyPrompt').onclick=()=>copyText(buildPrompt());
$('#exportCopyOverview').onclick=async()=>{try{const cv=await overviewCanvas();const blob=await canvasBlob(cv);if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('不支援圖片剪貼簿');await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);toast('已複製任務總覽圖')}catch(err){toast('複製失敗，請嘗試下載素材：'+err.message)}};
$('#exportCopyImage').onclick=async()=>{try{await copyImageBlob(await canvasBlob(annotatedCanvas()),'標註圖')}catch{toast('瀏覽器不支援複製圖片，請改用下載')}};
$('#exportSaveImages').onclick=async()=>{if(!state.memeImage){toast('請先上傳梗圖');return}try{downloadBlob(await canvasBlob(await overviewCanvas()),'03_creation_overview.png');toast('已下載任務總覽圖；個別素材請使用左側「下載」')}catch(e){toast(e.message)}};
$('#exportOpenChatGPT').onclick=()=>window.open('https://chatgpt.com/','_blank','noopener,noreferrer');
// ZIP STORE format (no external libraries, no network dependencies).
const crcTable=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(buf){let c=0xffffffff;for(const b of buf)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
function zipArchive(entries){const enc=new TextEncoder(),parts=[],central=[];let offset=0;for(const e of entries){const name=enc.encode(e.name),data=e.data,crc=crc32(data),lh=new Uint8Array(30+name.length),v=new DataView(lh.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);lh.set(name,30);parts.push(lh,data);const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);ch.set(name,46);central.push(ch);offset+=lh.length+data.length}const centralSize=central.reduce((s,x)=>s+x.length,0);const tail=new Uint8Array(22),dv=new DataView(tail.buffer);dv.setUint32(0,0x06054b50,true);dv.setUint16(8,entries.length,true);dv.setUint16(10,entries.length,true);dv.setUint32(12,centralSize,true);dv.setUint32(16,offset,true);return new Blob([...parts,...central,tail],{type:'application/zip'})}
$('#exportZip').onclick=async e=>{if(!state.memeImage){toast('請先上傳原始梗圖');return}const btn=e.currentTarget;btn.disabled=true;btn.textContent='正在準備 ZIP…';try{const entries=[];for(const item of itemsForExport())entries.push({name:item.name,data:new Uint8Array(await item.blob.arrayBuffer())});entries.push({name:'02_annotated_meme.png',data:new Uint8Array(await(await canvasBlob(annotatedCanvas())).arrayBuffer())});entries.push({name:'03_creation_overview.png',data:new Uint8Array(await(await canvasBlob(await overviewCanvas())).arrayBuffer())});const enc=new TextEncoder();entries.push({name:'prompt.txt',data:enc.encode(buildPrompt())});entries.push({name:'project.json',data:enc.encode(JSON.stringify({version:4,meme:state.meme?.name,refs:state.refs.map((r,i)=>({id:r.id,name:r.name,filename:`references/reference_${String(i+1).padStart(2,'0')}_${safeName(r.name)}.${extFor(r.blob)}`})),regions:state.regions,style:state.style},null,2))});downloadBlob(zipArchive(entries),'Meme-Studio-Task.zip');toast('已下載任務包 ZIP')}catch(err){console.error(err);toast('匯出失敗：'+err.message)}finally{btn.disabled=false;btn.textContent='下載完整 ZIP'}};



// Quick mode is deliberately independent of the advanced region editor.
// It uses the original full-resolution files; nothing is downscaled into an overview.
function chosenQuickRef(){return state.refs.find(r=>r.id===quickRefId)||state.refs[0]||null}
function quickPrompt(){
 const ref=chosenQuickRef();
 const style=document.querySelector('input[name="quickStyle"]:checked')?.value||'faithful';
 const mode={faithful:'忠實重現原梗圖角色的眼神、眉毛、嘴型、神情、頭部方向、手勢、身體動作及人物互動。',funny:'保留原梗圖的核心神情、姿勢及笑點，允許適度加強戲劇性，但不要憑空換成另一個表情或動作。',line:'保留原梗圖的表情、姿勢與笑點，整體以純黑白、輪廓清楚、適合手繪的簡潔線條重新繪製。'}[style];
 const note=$('#quickNote')?.value.trim();
 return [
  '請直接根據附上的兩張圖片，重新創作一張梗圖。這是趣味創作，不是現實事件紀錄。',
  '',
  '【圖片角色】',
  '原始梗圖：本次分享的原始梗圖圖片，提供整體場景、人物姿勢、鏡頭角度、表情、互動與幽默重點。',
  `人物參考：本次分享的另一張人物照片${ref?`（${ref.name}）`:''}，主要提供主角的臉型、五官、髮型與辨識特徵。`,
  '',
  '【創作任務】',
  '讓人物參考照片中的人自然地「重新演出」原始梗圖的主要角色，而不是把照片的臉貼到原圖上。',
  '人物的外貌參考人物照片；表情、神情、姿勢、手勢及情境原則上參考原始梗圖。不要無意識地搬用人物照片本身的嘴型或動作。',
  mode,
  '保留原梗圖的構圖、場景、重要物件與搞笑氛圍；人物的臉和身體應自然融合，光線與畫風一致。',
  '如果原梗圖有多位角色，預設僅替換主要角色，其他人物盡量保留；無法判斷主角時請先詢問。',
  ...(note?['',`【補充要求】${note}`]:[]),
  '', '【輸出】直接生成新圖片，不要加入編號、框線、說明文字或多餘內容。'
 ].join('\n');
}
function updateQuickUI(){
 const m=$('#quickMemePreview'),rimg=$('#quickRefPreview'),ref=chosenQuickRef();
 $('#quickMemeLabel').textContent=state.meme?.name||'選擇梗圖';
 if(state.meme?.blob){if(quickMemeBlob!==state.meme.blob){previewBlob(m,state.meme.blob);quickMemeBlob=state.meme.blob}}else{m.classList.add('hidden');quickMemeBlob=null}
 const wrap=$('#quickRefChooseWrap'),chooser=$('#quickRefChoose');chooser.replaceChildren();
 state.refs.forEach((x,i)=>{const opt=document.createElement('option');opt.value=x.id;opt.textContent=`素材 ${String.fromCharCode(65+i)} · ${x.name}`;chooser.append(opt)});
 wrap.classList.toggle('hidden',state.refs.length<=1);
 if(ref){quickRefId=ref.id;chooser.value=ref.id;$('#quickRefLabel').textContent=ref.name;if(quickReferenceBlob!==ref.blob){previewBlob(rimg,ref.blob);quickReferenceBlob=ref.blob}}else{$('#quickRefLabel').textContent='選擇人物照片';rimg.classList.add('hidden');quickReferenceBlob=null}
 $('#quickStatus').textContent=state.meme&&ref?'已準備 2 張高畫質原圖＋Prompt。分享後請在 ChatGPT 確認附件。':'請先選擇梗圖和人物照片。';
 $('#quickShare').disabled=!(state.meme&&ref);
 $('#quickPromptPreview').textContent=quickPrompt();
}
$('#quickPickMeme').onclick=()=>$('#memeInput').click();
$('#quickPickRef').onclick=()=>$('#referenceInput').click();
$('#quickRefChoose').onchange=e=>{quickRefId=e.target.value;updateQuickUI()};
document.querySelectorAll('input[name="quickStyle"]').forEach(x=>x.addEventListener('change',updateQuickUI));
$('#quickNote').addEventListener('input',updateQuickUI);
$('#quickAdvanced').onclick=()=>switchTab('assets');
$('#quickCopyPrompt').onclick=async()=>{if(!state.meme||!chosenQuickRef()){toast('請先選擇兩張圖片');return}try{await navigator.clipboard.writeText(quickPrompt());toast('已複製極速模式 Prompt')}catch{toast('無法複製，請從預覽手動選取')}};
$('#quickShare').onclick=async()=>{
 const ref=chosenQuickRef();if(!state.meme||!ref){toast('請先選擇兩張圖片');return}
 const files=[new File([state.meme.blob],`01_original_meme.${extFor(state.meme.blob)}`,{type:state.meme.blob.type}),new File([ref.blob],`02_reference_character.${extFor(ref.blob)}`,{type:ref.blob.type})];
 const payload={files,text:quickPrompt(),title:'Meme Prompt Studio — 極速梗圖'};
 try{
  if(!navigator.share)throw Error('瀏覽器不支援原生分享');
  if(navigator.canShare&&!navigator.canShare({files}))throw Error('此裝置不支援兩張圖片一起分享');
  await navigator.share(payload);toast('已開啟分享，請確認 ChatGPT 收到兩張原圖與文字');
 }catch(e){if(e.name==='AbortError')toast('已取消分享');else toast('無法完成分享：'+e.message+'；請用精準模式的下載／複製功能')}
};

function initDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open('meme-prompt-studio-phase1',1);req.onupgradeneeded=()=>req.result.createObjectStore('draft');req.onsuccess=()=>{db=req.result;resolve()};req.onerror=()=>reject(req.error)})}
function readDb(){return new Promise((resolve,reject)=>{const req=db.transaction('draft').objectStore('draft').get('current');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function writeDb(data){return new Promise((resolve,reject)=>{const req=db.transaction('draft','readwrite').objectStore('draft').put(data,'current');req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error)})}
function clearDb(){return new Promise((resolve,reject)=>{const req=db.transaction('draft','readwrite').objectStore('draft').delete('current');req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error)})}
function scheduleSave(){preparedShare=null;clearTimeout(saveTimer);saveTimer=setTimeout(async()=>{if(!db)return;try{await writeDb({meme:state.meme,refs:state.refs,regions:state.regions,style:state.style})}catch(e){console.warn(e);toast('草稿儲存失敗：可能是瀏覽器空間不足')}},450)}
async function restore(){if(!db)return;let data;try{data=await readDb()}catch{return}if(!data)return;state.refs=data.refs||[];state.regions=data.regions||[];state.style={...state.style,...(data.style||{})};syncStyleFields();state.meme=data.meme||null;if(state.meme){try{state.memeImage=await fileToImage(state.meme.blob);$('#memeName').textContent=state.meme.name;previewBlob($('#memePreview'),state.meme.blob)}catch{state.meme=null;state.memeImage=null;state.regions=[]}}renderRefs();renderQuick();renderCards();updateQuickUI()}
$('#resetBtn').onclick=async()=>{if(!confirm('確定清空所有照片、框選區域及草稿？這個操作無法復原。'))return;clearTimeout(saveTimer);try{if(db)await clearDb()}catch{}location.reload()};
window.addEventListener('resize',()=>{resizeCanvas();draw()});
(async()=>{try{await initDb();await restore()}catch(err){console.warn(err);toast('無法啟用本機儲存，請使用一般瀏覽模式')}resizeCanvas();renderQuick();draw()})();
