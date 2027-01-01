/* ======================================================================
   DEVICE ADAPTATION — tells the stylesheet what kind of screen this is, and keeps it up to date
   (rotate the phone, resize the window, plug in a mouse...).
     html[data-device] = mobile | tablet | desktop | tv
     html[data-input]  = touch | mouse | remote     (remote = TV remote / arrow keys)
     html[data-orient] = portrait | landscape
     --z / data-zoom   = interface scale for TVs, 4K monitors and the "Display size" setting
   ====================================================================== */
(function(){
  const root=document.documentElement;
  const UA=navigator.userAgent||'';
  const TV_UA=/SMART-?TV|SmartTV|Tizen|Web0S|WebOS|NetCast|Roku|AppleTV|CrKey|AFT[A-Z0-9]+|BRAVIA|HbbTV|VIERA|VIZIO|PlayStation|Xbox|GoogleTV|Android[^;)]*TV|Large Screen/i;
  const mqTouch=window.matchMedia?matchMedia('(pointer:coarse)'):null;
  let qp='';try{qp=new URLSearchParams(location.search).get('device')||'';}catch(_){}
  if(qp==='tv'||qp==='auto'){try{localStorage.setItem('starkDeviceMode',qp);}catch(_){}}    // open …/index.html?device=tv once on a TV browser
  function saved(k){try{return localStorage.getItem(k)||'';}catch(_){return '';}}
  function apply(){
    const w=window.innerWidth||root.clientWidth||1200,h=window.innerHeight||800;
    const phoneUA=/Android[^;)]*Mobile|iPhone|iPod/i.test(UA);
    const forceTv=(qp==='tv')||saved('starkDeviceMode')==='tv';
    const isTv=forceTv?true:(qp==='auto'||saved('starkDeviceMode')==='auto'?false:TV_UA.test(UA));
    const dev=isTv?'tv':((w<=700||(phoneUA&&Math.min(w,h)<=520))?'mobile':(w<=1050?'tablet':'desktop'));
    const touch=isTv?'remote':(((mqTouch&&mqTouch.matches)||('ontouchstart' in window&&navigator.maxTouchPoints>0&&w<=1100))?'touch':'mouse');
    if(root.dataset.device!==dev)root.dataset.device=dev;
    if(root.dataset.input!==touch)root.dataset.input=touch;
    const o=h>=w?'portrait':'landscape';if(root.dataset.orient!==o)root.dataset.orient=o;
    // interface scale: TVs and very large / 4K screens are read from far away
    const pref=saved('starkUiScale')||'auto';
    let want=1;
    if(pref==='auto'){want=isTv?Math.min(1.5,w/1280):(w>=2200?Math.min(2,w/1400):1);}
    else want=parseFloat(pref)||1;
    let z=Math.min(want,Math.max(1,w/1100));           // never scale so far that the layout would be squeezed
    if(want<1)z=want;
    z=Math.round(z*100)/100;
    if(z!==1){root.style.setProperty('--z',String(z));root.dataset.zoom='1';}
    else{root.style.removeProperty('--z');delete root.dataset.zoom;}
  }
  window.starkApplyDevice=apply;
  apply();
  window.addEventListener('resize',apply,{passive:true});
  window.addEventListener('orientationchange',()=>setTimeout(apply,200));
  if(mqTouch&&mqTouch.addEventListener)mqTouch.addEventListener('change',apply);
  // Installable app + offline shell where the page is served over http(s) (a phone's "Add to Home screen").
  try{if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));}catch(_){}

  /* ---- keyboard / TV-remote navigation: arrow keys move between buttons and fields, Enter presses, Back closes ---- */
  const FOCUSABLE='button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[role=button]';
  function visible(el){const r=el.getBoundingClientRect();if(r.width<4||r.height<4)return false;const cs=getComputedStyle(el);return cs.visibility!=='hidden'&&cs.display!=='none';}
  function scope(){
    const modal=[...document.querySelectorAll('.modal.show,.modal[style*="flex"],.floatWin.show')].pop();
    if(modal)return modal;
    const auth=document.getElementById('authScreen');
    if(auth&&!auth.hidden&&getComputedStyle(auth).display!=='none')return auth;
    return document;
  }
  function spatial(dir){
    const cur=document.activeElement&&document.activeElement!==document.body?document.activeElement:null;
    const list=[...scope().querySelectorAll(FOCUSABLE)].filter(visible);
    if(!list.length)return false;
    if(!cur||!list.includes(cur)){list[0].focus();return true;}
    const c=cur.getBoundingClientRect(),cx=c.left+c.width/2,cy=c.top+c.height/2;
    let best=null,bs=1e12;
    list.forEach(el=>{
      if(el===cur)return;
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,dx=x-cx,dy=y-cy;
      const ok=dir==='ArrowRight'?dx>4&&Math.abs(dy)<=Math.abs(dx)*1.8+c.height:dir==='ArrowLeft'?dx<-4&&Math.abs(dy)<=Math.abs(dx)*1.8+c.height:dir==='ArrowDown'?dy>4&&Math.abs(dx)<=Math.abs(dy)*1.8+c.width:dy<-4&&Math.abs(dx)<=Math.abs(dy)*1.8+c.width;
      if(!ok)return;
      const along=(dir==='ArrowLeft'||dir==='ArrowRight')?Math.abs(dx):Math.abs(dy),across=(dir==='ArrowLeft'||dir==='ArrowRight')?Math.abs(dy):Math.abs(dx);
      const sc=along+across*2.2;if(sc<bs){bs=sc;best=el;}
    });
    if(best){best.focus();try{best.scrollIntoView({block:'nearest',inline:'nearest'});}catch(_){}return true;}
    return false;
  }
  document.addEventListener('keydown',e=>{
    const t=e.target,tag=t&&t.tagName,typing=tag==='TEXTAREA'||(tag==='INPUT'&&!/^(?:button|checkbox|radio|submit|range)$/i.test(t.type))||(t&&t.isContentEditable);
    if(e.key==='Escape'||e.keyCode===10009||e.keyCode===461||e.key==='XF86Back'||(e.key==='Backspace'&&!typing&&root.dataset.input==='remote')){
      const m=[...document.querySelectorAll('.modal.show')].pop();
      if(m){m.classList.remove('show');e.preventDefault();}
      return;
    }
    if(/^Arrow(?:Up|Down|Left|Right)$/.test(e.key)){
      if(typing&&(e.key==='ArrowLeft'||e.key==='ArrowRight'))return;          // keep caret movement inside text boxes
      if(typing&&root.dataset.input!=='remote'&&(t.value||'').length&&e.key!=='ArrowDown')return;
      if(tag==='SELECT'&&root.dataset.input!=='remote')return;
      if(spatial(e.key))e.preventDefault();
    }
    if((e.key==='Enter'||e.key===' ')&&t&&t.getAttribute&&t.getAttribute('role')==='button'&&tag!=='BUTTON'){e.preventDefault();t.click();}
  },true);
  // the left-menu items are <div>s: make them real, focusable buttons for keyboards and remotes
  function enhance(){document.querySelectorAll('.nav:not([tabindex])').forEach(n=>{n.setAttribute('tabindex','0');n.setAttribute('role','button');});}
  document.addEventListener('DOMContentLoaded',enhance);setTimeout(enhance,300);setTimeout(enhance,1500);
})();

const $=s=>document.querySelector(s);
/* ======================================================================
   PER-USER STORAGE — every account gets its own tasks, schedule, notes, chat
   history, Live Search data, voice print and display name. Device-wide
   settings (API keys, network mode, account list) stay shared.
   ====================================================================== */
/* Phones can block browser storage (a file opened from a file manager, private tabs, strict settings). Then STARK keeps
   everything in memory for this visit instead of crashing, and shows a notice on the sign-in screen. */
const STARK_MEM_PREFIX='STARKMEM:';
let STARK_MEM_ALL=null;
function starkMemLoad(){   // the tab's window.name survives reloads even when the browser blocks storage
  if(STARK_MEM_ALL)return STARK_MEM_ALL;
  STARK_MEM_ALL={localStorage:{},sessionStorage:{}};
  try{if(typeof window.name==='string'&&window.name.indexOf(STARK_MEM_PREFIX)===0){const o=JSON.parse(window.name.slice(STARK_MEM_PREFIX.length));if(o&&o.localStorage&&o.sessionStorage)STARK_MEM_ALL=o;}}catch(_){}
  return STARK_MEM_ALL;
}
function starkMemSave(){try{window.name=STARK_MEM_PREFIX+JSON.stringify(STARK_MEM_ALL);}catch(_){}}
function starkSafeStorage(name){
  try{const st=window[name];const k='__stark_probe';st.setItem(k,'1');st.removeItem(k);return st;}
  catch(_){
    window.__starkStorageBlocked=true;
    const o=starkMemLoad()[name];
    return {
      getItem:k=>Object.prototype.hasOwnProperty.call(o,String(k))?o[String(k)]:null,
      setItem:(k,v)=>{o[String(k)]=String(v);starkMemSave();},
      removeItem:k=>{delete o[String(k)];starkMemSave();},
      clear:()=>{Object.keys(o).forEach(k=>delete o[k]);starkMemSave();},
      key:i=>{const ks=Object.keys(o);return ks[i]===undefined?null:ks[i];},
      get length(){return Object.keys(o).length;}
    };
  }
}
const REAL_LS=starkSafeStorage('localStorage'),REAL_SS=starkSafeStorage('sessionStorage');

const GLOBAL_KEYS=new Set(['starkApiBaseUrl','starkApiKey','starkProvider','starkModel','starkTavilyKey','starkGoogleKey','starkNetMode','starkMicTipShown','starkAccounts','starkLastUser','starkDeviceId','starkSyncUrl','starkPcUrl','starkPcToken','starkPcHost']);
let ACTIVE_USER='';
try{ACTIVE_USER=REAL_SS.getItem('starkSessionUser')||'';}catch(_){}
function userKey(user,key){return GLOBAL_KEYS.has(key)?key:'stark:u:'+(user||'_guest')+':'+key;}
function makeStore(real){return{
  getItem:k=>real.getItem(userKey(ACTIVE_USER,k)),
  setItem:(k,v)=>{real.setItem(userKey(ACTIVE_USER,k),v);if(real===REAL_LS&&window.StarkSync)window.StarkSync.onWrite(k,v);},
  removeItem:k=>{real.removeItem(userKey(ACTIVE_USER,k));if(real===REAL_LS&&window.StarkSync)window.StarkSync.onWrite(k,null);}
};}
const STORE=makeStore(REAL_LS),SSTORE=makeStore(REAL_SS);

/* ======================================================================
   ACCOUNTS: per-user storage, password hashing
   ====================================================================== */
function starkSha256(str){
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const b=[];const u=unescape(encodeURIComponent(str));
  for(let i=0;i<u.length;i++)b.push(u.charCodeAt(i));
  const bitLen=b.length*8;b.push(0x80);
  while(b.length%64!==56)b.push(0);
  const hi=Math.floor(bitLen/4294967296),lo=bitLen>>>0;
  b.push(hi>>>24&255,hi>>>16&255,hi>>>8&255,hi&255,lo>>>24&255,lo>>>16&255,lo>>>8&255,lo&255);
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  const w=new Array(64);
  for(let o=0;o<b.length;o+=64){
    for(let i=0;i<16;i++)w[i]=(b[o+i*4]<<24)|(b[o+i*4+1]<<16)|(b[o+i*4+2]<<8)|b[o+i*4+3];
    for(let i=16;i<64;i++){
      const x=w[i-15],y=w[i-2];
      const s0=((x>>>7)|(x<<25))^((x>>>18)|(x<<14))^(x>>>3);
      const s1=((y>>>17)|(y<<15))^((y>>>19)|(y<<13))^(y>>>10);
      w[i]=(w[i-16]+s0+w[i-7]+s1)|0;
    }
    let a=h0,bb=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
    for(let i=0;i<64;i++){
      const S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));
      const ch=(e&f)^(~e&g);
      const t1=(h+S1+ch+K[i]+w[i])|0;
      const S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));
      const maj=(a&bb)^(a&c)^(bb&c);
      const t2=(S0+maj)|0;
      h=g;g=f;f=e;e=(d+t1)|0;d=c;c=bb;bb=a;a=(t1+t2)|0;
    }
    h0=(h0+a)|0;h1=(h1+bb)|0;h2=(h2+c)|0;h3=(h3+d)|0;h4=(h4+e)|0;h5=(h5+f)|0;h6=(h6+g)|0;h7=(h7+h)|0;
  }
  return [h0,h1,h2,h3,h4,h5,h6,h7].map(v=>('00000000'+(v>>>0).toString(16)).slice(-8)).join('');
}
const AUTH_ITER=20000;
function authHash(pw,salt){let h=starkSha256(salt+':'+pw);for(let i=0;i<AUTH_ITER;i++)h=starkSha256(h+salt);return h;}
function authSalt(){
  const a=new Uint8Array(16);
  if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(a);else for(let i=0;i<16;i++)a[i]=Math.floor(Math.random()*256);
  return Array.from(a).map(x=>('0'+x.toString(16)).slice(-2)).join('');
}

/* Fixed AI configuration (no longer editable in Settings). Re-applied on every load. */
const STARK_FIXED={
  starkProvider:'groq',
  starkApiBaseUrl:'https://api.groq.com/openai/v1',
  starkApiKey:(window.STARK_CONFIG||{}).groqKey||'',
  starkModel:'openai/gpt-oss-20b',
  starkTavilyKey:(window.STARK_CONFIG||{}).tavilyKey||''
};
/* PERMANENT GOOGLE (GEMINI) KEY — paste your free key from https://aistudio.google.com/apikey between the quotes.
   It is built into this file, so it is used on every load. Leave '' to skip. */
const STARK_GOOGLE_KEY=(window.STARK_CONFIG||{}).geminiKey||'';
Object.entries(STARK_FIXED).forEach(([k,v])=>STORE.setItem(k,v));
for(const key of ['Tasks','History','Name','User','ApiKey','Provider','Model','ApiBaseUrl','Note']){
 const oldValue=STORE.getItem('jarvis'+key);
 if(STORE.getItem('stark'+key)===null&&oldValue!==null)STORE.setItem('stark'+key,oldValue);
}
if(STORE.getItem('starkName')?.toLowerCase()==='jarvis')STORE.setItem('starkName','STARK');
if(STORE.getItem('starkProvider')==='tavily'){
  const oldKey=STORE.getItem('starkApiKey');
  if(oldKey&&!STORE.getItem('starkTavilyKey'))STORE.setItem('starkTavilyKey',oldKey);
  STORE.setItem('starkProvider','groq');
  STORE.setItem('starkApiBaseUrl','https://api.groq.com/openai/v1');
  STORE.setItem('starkModel','llama-3.3-70b-versatile');
  STORE.removeItem('starkApiKey');
}
let tasks=JSON.parse(STORE.getItem('starkTasks')||'null');
if(!Array.isArray(tasks)){
  tasks=[{text:'Reading news',done:false},{text:'Swimming',done:false}];   // starting list for a brand-new account only
  STORE.setItem('starkTasks',JSON.stringify(tasks));
}
// Tasks are permanent: names AND done-state stay exactly as the user (or voice/chat) left them.
tasks=tasks.map(t=>({text:String((t&&t.text)||'').trim(),done:!!(t&&t.done),i18n:(t&&t.i18n)||undefined})).filter(t=>t.text);
STORE.setItem('starkTasks',JSON.stringify(tasks));

let schedule=JSON.parse(STORE.getItem('starkSchedule')||'null');
// HARD MIGRATION: normalize every existing schedule record immediately, including
// legacy/localStorage entries such as Dinner=20:00 and Sleep=22:00. This runs
// before the first visible render and again on every render.
if(Array.isArray(schedule)){
  schedule=schedule.map(item=>{
    if(!item)return item;
    const raw=String(item.time||'').trim();
    let t=raw;
    let m=raw.match(/^(\d{1,2}):(\d{2})$/);
    if(m){
      const h=Number(m[1]), min=Number(m[2]);
      if(h>=0&&h<=23&&min>=0&&min<=59){
        const ap=h>=12?'PM':'AM', hh=(h%12)||12;
        t=`${String(hh).padStart(2,'0')}:${String(min).padStart(2,'0')} ${ap}`;
      }
    }
    return {...item,time:t};
  });
  try{STORE.setItem('starkSchedule',JSON.stringify(schedule));}catch(_){ }
}

if(!Array.isArray(schedule)){
  schedule=[
    {time:'06:30 AM',text:'Wake up'},
    {time:'07:00 AM',text:'Yoga'},
    {time:'08:00 AM',text:'Breakfast'},
    {time:'01:00 PM',text:'Lunch'},
    {time:'05:30 PM',text:'Gym workout'},
    {time:'08:00 PM',text:'Dinner'}
  ];
  STORE.setItem('starkSchedule',JSON.stringify(schedule));
}

let editingTask=-1;
function renderTasks(){
  const done=tasks.filter(t=>t.done).length,total=tasks.length;
  const fill=document.getElementById('taskProgressFill'),txt=document.getElementById('taskProgressText');
  if(fill)fill.style.width=(total?Math.round(done/total*100):0)+'%';
  if(txt)txt.textContent=`${done} of ${total} done`;
  $('#tasks').innerHTML=tasks.length?tasks.map((t,i)=>{
    const editing=i===editingTask;
    return `
    <tr>
      <td class="checkCell"><input type="checkbox" ${t.done?'checked':''} data-on-change="toggleTask(${i},this.checked)" aria-label="Complete ${escapeHtml(t.text)}"></td>
      <td class="${t.done&&!editing?'done':''}">${editing
        ?`<input class="taskEditInput" id="taskEditInput" value="${escapeHtml(t.text)}" maxlength="200" data-on-keydown="enterEsc(saveTaskEdit,cancelTaskEdit,${i})">`
        :escapeHtml(t.text)}</td>
      <td class="actionCell">${editing
        ?`<button class="tableBtn" data-on-click="saveTaskEdit(${i})">Save</button><button class="tableBtn delete" data-on-click="cancelTaskEdit()">Cancel</button>`
        :`<button class="tableBtn" data-on-click="editTask(${i})">Edit</button><button class="tableBtn delete" data-on-click="deleteTask(${i})">Delete</button>`}</td>
    </tr>`;}).join(''):`<tr><td colspan="3" class="emptyRow">No tasks yet. Add your first task.</td></tr>`;
  STORE.setItem('starkTasks',JSON.stringify(tasks));
  if(editingTask>=0){const el=document.getElementById('taskEditInput');if(el&&document.activeElement!==el){el.focus();el.select();}}
}

function toggleTask(i,checked){
  if(!tasks[i])return;
  tasks[i].done=typeof checked==='boolean'?checked:!tasks[i].done;
  syncDashboardUI(true,false,false);
  showToast(tasks[i].done?'Task completed':'Task reopened');
}

function addTask(){
  const row=document.getElementById('taskAddRow'),inp=document.getElementById('taskAddInput');
  if(!row||!inp)return;
  row.hidden=false;inp.value='';inp.focus();
}
function commitNewTask(){
  const inp=document.getElementById('taskAddInput');
  const t=inp?inp.value.trim():'';
  if(!t){if(inp)inp.focus();return;}
  tasks.push({text:t,done:false});
  inp.value='';
  document.getElementById('taskAddRow').hidden=true;
  syncDashboardUI(true,false,false);
  showToast('Task added');
}
function cancelNewTask(){const row=document.getElementById('taskAddRow');if(row)row.hidden=true;}
document.addEventListener('keydown',e=>{
  if(e.target&&e.target.id==='taskAddInput'){
    if(e.key==='Enter'){e.preventDefault();commitNewTask();}
    if(e.key==='Escape')cancelNewTask();
  }
});

function editTask(i){
  if(!tasks[i])return;
  editingTask=i;
  renderTasks();
}
function saveTaskEdit(i){
  const el=document.getElementById('taskEditInput');
  const t=el?el.value.trim():'';
  if(!tasks[i]||!t){if(el)el.focus();return;}
  tasks[i].text=t;
  editingTask=-1;
  syncDashboardUI(true,false,false);
  showToast('Task updated');
}
function cancelTaskEdit(){editingTask=-1;renderTasks();}

function deleteTask(i){
  starkAsk('Delete this task?',{danger:true}).then(yes=>{if(!yes)return;
    editingTask=-1;
    tasks.splice(i,1);
    syncDashboardUI(true,false,false);
    showToast('Task deleted');
  });
}

function normalizeTime(value){
  const v=value.trim().toUpperCase();
  let m=v.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if(m){
    let h=Number(m[1]), min=Number(m[2]);
    if(h>=1&&h<=12&&min>=0&&min<=59)return `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')} ${m[3]}`;
  }
  m=v.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if(m){
    let h=Number(m[1]), min=Number(m[2]);
    const ap=h>=12?'PM':'AM', hh=(h%12)||12;
    return `${String(hh).padStart(2,'0')}:${String(min).padStart(2,'0')} ${ap}`;
  }
  return null;
}

function timeValue(t){
  const m=t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if(!m)return 9999;
  let h=Number(m[1])%12;if(m[3].toUpperCase()==='PM')h+=12;
  return h*60+Number(m[2]);
}

function renderSchedule(){
  const table=document.getElementById('schedule');
  if(!table)return;
  if(!Array.isArray(schedule))schedule=[];
  schedule.forEach(s=>{
    if(!s)return;
    const raw=String(s.time||'').trim();
    let value=raw;
    const legacy=raw.match(/^(\d{1,2}):(\d{2})$/);
    if(legacy){
      const h=Number(legacy[1]), min=Number(legacy[2]);
      if(h>=0&&h<=23&&min>=0&&min<=59){
        const ap=h>=12?'PM':'AM', hh=(h%12)||12;
        value=`${String(hh).padStart(2,'0')}:${String(min).padStart(2,'0')} ${ap}`;
      }
    }
    const n=normalizeTime(value);
    if(n)s.time=n;
  });
  schedule.sort((a,b)=>timeValue(a.time)-timeValue(b.time));
  table.innerHTML=schedule.length?schedule.map((s,i)=>`
    <tr>
      <td class="timeCell">${escapeHtml(normalizeTime(String(s.time||''))||s.time||'')}</td>
      <td>${escapeHtml(s.text)}</td>
      <td class="actionCell">
        <button class="tableBtn" data-on-click="editSchedule(${i})">Edit</button>
        <button class="tableBtn delete" data-on-click="deleteSchedule(${i})">Delete</button>
      </td>
    </tr>`).join(''):`<tr><td colspan="3" class="emptyRow">No schedule items yet.</td></tr>`;
  try{STORE.setItem('starkSchedule',JSON.stringify(schedule));}catch(_){}
}

// SINGLE AUTHORITATIVE Schedule/Calendar UI refresh. Every interface, Chat,
// and Voice mutation calls this same function after changing the live array.
function refreshScheduleInterface(){
  renderSchedule();
  const panel=document.getElementById('calendarSection');
  if(panel){
    panel.classList.remove('panelUpdated');
    void panel.offsetWidth;
    panel.classList.add('panelUpdated');
  }
}
function scheduleChanged(){
  // Schedule/Calendar has one authoritative state and one authoritative DOM repaint.
  // Do not depend on the generic dashboard renderer for this panel.
  try{STORE.setItem('starkSchedule',JSON.stringify(schedule));}catch(_){}
  renderSchedule();
  const table=document.getElementById('schedule');
  if(table){ table.dispatchEvent(new CustomEvent('stark-schedule-updated',{bubbles:true})); }
  const panel=document.getElementById('calendarSection');
  if(panel){
    panel.classList.remove('panelUpdated');
    void panel.offsetWidth;
    panel.classList.add('panelUpdated');
  }
}

let schedEditIndex=-1;
function openScheduleDialog(i){
  schedEditIndex=i;
  const it=i>=0?schedule[i]:null;
  let h='7',m='00',ap='AM';
  const mm=it&&String(normalizeTime(it.time)||'').match(/^(\d{1,2}):(\d{2}) (AM|PM)$/);
  if(mm){h=String(Number(mm[1]));m=mm[2];ap=mm[3];}
  $('#schedHour').value=h;$('#schedMin').value=m;$('#schedAmPm').value=ap;
  $('#schedText').value=it?it.text:'';
  $('#schedDialogTitle').textContent=it?'Edit Schedule Item':'Add Schedule Item';
  $('#schedModal').classList.add('show');
  setTimeout(()=>$('#schedText').focus(),30);
}
function closeScheduleDialog(){$('#schedModal').classList.remove('show');}
function saveScheduleDialog(){
  const text=$('#schedText').value.trim();
  if(!text){$('#schedText').focus();return;}
  const time=`${$('#schedHour').value}:${$('#schedMin').value} ${$('#schedAmPm').value}`;
  if(schedEditIndex>=0)updateScheduleAt(schedEditIndex,text,time);
  else addScheduleItem(text,time);
  closeScheduleDialog();
}
function addSchedule(){openScheduleDialog(-1);}
function editSchedule(i){if(schedule[i])openScheduleDialog(i);}

function deleteSchedule(i){
  if(!schedule[i])return;
  starkAsk('Delete this schedule item?',{danger:true}).then(yes=>{if(yes)deleteScheduleAt(i);});
}

// Safety net for Calendar mode: if any legacy command mutates the shared array directly,
// a scheduled microtask repaints the existing table without changing the interface.
let __lastScheduleSnapshot='';
function watchScheduleState(){
  try{
    const snap=JSON.stringify(schedule);
    if(snap!==__lastScheduleSnapshot){
      __lastScheduleSnapshot=snap;
      renderSchedule();
    }
  }catch(_){ }
}
setInterval(watchScheduleState,120);

function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]))}
function updateClock(){
  const d=(typeof starkNow==='function')?starkNow():new Date();
  const tz=(typeof starkTz==='function')?starkTz():undefined;
  const loc=(window.uiLocale?window.uiLocale():'en-IN');
  const f=o=>{try{return d.toLocaleString(loc,Object.assign({timeZone:tz},o));}catch(_){return d.toLocaleString('en-IN',Object.assign({timeZone:tz},o));}};
  $('#clock').textContent=f({hour:'numeric',minute:'2-digit',hour12:true}).toUpperCase();
  $('#date').textContent=f({weekday:'short',month:'short',day:'numeric',year:'numeric'});
  const h=(typeof starkHour==='function')?starkHour(d):d.getHours();
  const part=h<12?'morning':h<17?'afternoon':'evening';
  $('#greeting').textContent='Good '+part+', '+(STORE.getItem('starkUser')||'Commander')+'.';
  if(!window.__wx)updateDayIcon(h);
}
/* Sun by day, crescent moon at night (6 AM–6 PM = day) */
function updateDayIcon(h){const el=document.getElementById('dayIcon');if(!el)return;const day=h>=6&&h<18;const ch=day?'☀':'☾';if(el.textContent!==ch){el.textContent=ch;el.style.color=day?'#ffc83d':'#bcd7ff';el.style.transform=day?'none':'rotate(-35deg)';el.style.textShadow=day?'0 0 14px rgba(255,200,61,.6)':'0 0 14px rgba(150,190,255,.55)';el.title=day?'Daytime':'Night';}}
setInterval(updateClock,1000);updateClock();renderTasks();renderSchedule();

function focusChat(){/* never called automatically any more; kept so older code paths do not break */}
function addMsg(text,type='ai'){const d=document.createElement('div');d.className='msg '+type;d.textContent=String(text??'');d.style.whiteSpace='pre-wrap';$('#messages').appendChild(d);$('#messages').scrollTop=$('#messages').scrollHeight}
function refreshPanelUI(){
  if(typeof renderTasks==='function')renderTasks();
  if(typeof renderSchedule==='function')renderSchedule();
  if(typeof renderQuickNotes==='function')renderQuickNotes();
}
function listTasksReply(){
  if(!Array.isArray(tasks)||!tasks.length)return 'Today’s Tasks is empty.';
  const lines=tasks.map((t,i)=>`${i+1}. ${t.done?'✓':'○'} ${t.text}`).join('\n');
  return `Here are your tasks:\n${lines}`;
}

function findTaskIndex(text){
  const q=String(text||'').toLowerCase().trim();
  if(!q)return -1;
  let i=tasks.findIndex(t=>String(t.text||'').trim().toLowerCase()===q);
  if(i>=0)return i;
  const matches=tasks.map((t,i)=>({i,name:String(t.text||'').trim().toLowerCase()})).filter(x=>x.name&&(x.name.includes(q)||q.includes(x.name)));
  return matches.length===1?matches[0].i:-1;
}

function handleTaskChatCommand(command){
  const raw=String(command||'').trim();
  const q=raw.toLowerCase();
  if(!q)return null;

  if(/^(?:show|list|view|display|what are|what's|what is)\b.*\b(?:tasks?|to[- ]?dos?)\b/.test(q) || /^(?:my )?(?:tasks?|to[- ]?dos?)$/.test(q)) return listTasksReply();

  let m=raw.match(/^(?:add|create|new|make)\s+(?:a\s+)?(?:task|to[- ]?do)\s*(?:called|named|for)?\s*[:\-]?\s*(.+)$/i);
  if(m){ return addTaskFromInput(m[1].trim()); }

  m=raw.match(/^(?:delete|remove)\s+(?:the\s+)?(?:task|to[- ]?do)\s*(?:number\s*)?(\d+)$/i);
  if(m){ const i=Number(m[1])-1; if(!tasks[i])return `I couldn’t find task ${m[1]}.`; const name=tasks[i].text; tasks.splice(i,1); syncDashboardUI(true,false,false); showToast('Task deleted'); return `Deleted task ${m[1]}: “${name}”.`; }
  m=raw.match(/^(?:delete|remove)\s+(?:the\s+)?(?:task|to[- ]?do)\s+(.+)$/i);
  if(m){ const i=findTaskIndex(m[1]); if(i<0)return `I couldn’t uniquely find that task.`; const name=tasks[i].text; tasks.splice(i,1); syncDashboardUI(true,false,false); showToast('Task deleted'); return `Deleted “${name}”.`; }

  m=raw.match(/^(?:edit|rename|change|update)\s+(?:the\s+)?(?:task|to[- ]?do)\s*(?:number\s*)?(\d+)\s*(?:to|as|into)\s+(.+)$/i);
  if(m){ const i=Number(m[1])-1; if(!tasks[i])return `I couldn’t find task ${m[1]}.`; const old=tasks[i].text; tasks[i].text=m[2].trim(); renderTasks(); showToast('Task updated'); return `Updated task ${m[1]} from “${old}” to “${tasks[i].text}”.`; }
  m=raw.match(/^(?:edit|rename|change|update)\s+(?:the\s+)?(?:task|to[- ]?do)\s+(.+?)\s+(?:to|as|into)\s+(.+)$/i);
  if(m){ const i=findTaskIndex(m[1]); if(i<0)return `I couldn’t uniquely find that task.`; const old=tasks[i].text; tasks[i].text=m[2].trim(); renderTasks(); showToast('Task updated'); return `Updated “${old}” to “${tasks[i].text}”.`; }

  return handleTaskCommand(raw);
}

function handleScheduleChatCommand(command){
  const raw=String(command||'').trim();
  const q=raw.toLowerCase();
  if(!q)return null;

  const isList=/^(?:show|list|view|display|what(?:'s| is| are))\b.*\b(?:schedule|calendar|appointments?|agenda)\b/.test(q)
    || /^(?:my )?(?:schedule|calendar|agenda)$/.test(q);
  if(isList)return handleScheduleQuery('show schedule');

  let m=raw.match(/^(?:add|create|new|schedule)\s+(?:a\s+)?(?:schedule\s+item|event|appointment)?\s*(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)\s*(?:[-–—:]\s*|for\s+|to\s+)?(.+)$/i);
  if(m){
    let time=m[1];
    if(!time.includes(':') && /AM|PM/i.test(time))time=time.replace(/\s*(AM|PM)/i,':00 $1');
    const normalized=normalizeTime(time);
    if(!normalized)return 'Please give the time with AM or PM, e.g. 7:30 AM.';
    const text=m[2].trim(); if(!text)return 'Please give the schedule activity too.';
    schedule.push({time:normalized,text}); renderSchedule(); showToast('Schedule item added'); return `Added “${text}” at ${normalized}.`;
  }

  m=raw.match(/^(?:delete|remove)\s+(?:the\s+)?(?:schedule|calendar|appointment|event)\s*(?:item\s*)?(?:number\s*)?(\d+)$/i);
  if(m){const i=Number(m[1])-1; if(!schedule[i])return `I couldn’t find schedule item ${m[1]}.`; const old=schedule[i]; schedule.splice(i,1); renderSchedule(); showToast('Schedule item deleted'); return `Deleted schedule item ${m[1]}: “${old.text}” at ${old.time}.`;}

  m=raw.match(/^(?:delete|remove)\s+(?:the\s+)?(?:schedule|calendar|appointment|event)\s+(.+)$/i);
  if(m){const q2=m[1].toLowerCase(); const i=schedule.findIndex(x=>String(x.text||'').toLowerCase()===q2); if(i<0)return 'I couldn’t uniquely find that schedule item.'; const old=schedule[i]; schedule.splice(i,1); renderSchedule(); showToast('Schedule item deleted'); return `Deleted “${old.text}” at ${old.time}.`;}

  m=raw.match(/^(?:edit|change|update|reschedule)\s+(?:the\s+)?(?:schedule|calendar|appointment|event)\s*(?:item\s*)?(?:number\s*)?(\d+)\s+(?:to|at)\s+(.+)$/i);
  if(m){const i=Number(m[1])-1;if(!schedule[i])return `I couldn’t find schedule item ${m[1]}.`;const rest=m[2].trim();const tm=rest.match(/^(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)\s*(?:[-–—:]\s*|for\s+|to\s+)?(.*)$/i);if(!tm)return 'Please provide the new time and activity.';let time=tm[1];if(!time.includes(':')&&/AM|PM/i.test(time))time=time.replace(/\s*(AM|PM)/i,':00 $1');const normalized=normalizeTime(time);if(!normalized)return 'Please give a valid time.';const text=tm[2].trim()||schedule[i].text;schedule[i]={time:normalized,text};renderSchedule();showToast('Schedule item updated');return `Updated schedule item ${m[1]} to “${text}” at ${normalized}.`;}

  return null;
}

function listNotesReply(){
  if(!Array.isArray(quickNotes)||!quickNotes.length)return 'You have no quick notes saved in this STARK session.';
  const notes=quickNotes.map((n,i)=>{const title=String(n.title||`Note ${i+1}`).trim();const body=String(n.body||'');return `Note ${i+1}\nTitle: ${title}\nContent:\n${body||'(empty)'}`;});
  return `You have ${notes.length} quick note${notes.length===1?'':'s'}:\n\n${notes.join('\n\n')}`;
}

function findNoteIndex(ref){
  const q=String(ref||'').trim();
  if(/^\d+$/.test(q)){const i=Number(q)-1;return quickNotes[i]?i:-1;}
  const low=q.toLowerCase(); const matches=quickNotes.map((n,i)=>({i,title:String(n.title||'').trim().toLowerCase()})).filter(x=>x.title&&(x.title===low||x.title.includes(low)||low.includes(x.title)));
  return matches.length===1?matches[0].i:-1;
}

function handleNotesChatCommand(command){
  const raw=String(command??'').replace(/\r\n/g,'\n').trim();
  const q=raw.toLowerCase();
  if(!q)return null;

  // Read/list notes directly from the live Quick Notes data.
  if(/^(?:show|list|view|display|read|what(?:'s| is| are))\b.*\b(?:notes?|quick notes?)\b/i.test(raw)
      || /^(?:my )?(?:notes?|quick notes?)$/i.test(raw)){
    return listNotesReply();
  }

  // ADD NOTE
  let m=raw.match(/^(?:add|create|new|make)\s+(?:a\s+)?(?:quick\s+)?note\s*(?:called|named|titled)?\s*[:\-]?\s*([\s\S]+)$/i);
  if(m){
    const payload=m[1].replace(/\r\n/g,'\n');
    let title='',body='';

    // Supports:
    // Add note Shopping | Buy milk\nBuy bread
    // Add note title: Shopping\ncontent: Buy milk\nBuy bread
    // Add note Shopping\nBuy milk\nBuy bread
    const colon=payload.match(/^title\s*:\s*([^\n|]+?)(?:\n|\|)\s*(?:content|body|text)\s*:\s*([\s\S]*)$/i);
    const titled=payload.match(/^title\s*:\s*([^\n|]+?)(?:\n|\|)\s*([\s\S]*)$/i);
    const pipe=payload.match(/^([^|\n]+?)\s*\|\s*([\s\S]*)$/);
    const lines=payload.match(/^([^\n]+)\n([\s\S]*)$/);

    if(colon){title=colon[1].trim();body=colon[2];}
    else if(titled){title=titled[1].trim();body=titled[2];}
    else if(pipe){title=pipe[1].trim();body=pipe[2];}
    else if(lines){title=lines[1].trim();body=lines[2];}
    else title=payload.replace(/^title\s*:\s*/i,'').trim();

    quickNotes.push({
      title:title||`Note ${quickNotes.length+1}`,
      body:String(body??'')
    });
    persistQuickNotes();
    renderQuickNotes();
    showToast('New note added');
    return `Added note “${quickNotes[quickNotes.length-1].title}”${body!==''?' with its content.':'.'}`;
  }

  // DELETE NOTE BY NUMBER OR TITLE
  m=raw.match(/^(?:delete|remove)\s+(?:the\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return `I couldn’t find note ${m[1]}.`;
    const title=quickNotes[i].title||`Note ${i+1}`;
    quickNotes.splice(i,1);persistQuickNotes();renderQuickNotes();
    showToast('Note deleted');
    return `Deleted note ${m[1]}: “${title}”.`;
  }
  m=raw.match(/^(?:delete|remove)\s+(?:the\s+)?(?:quick\s+)?note\s+(.+)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return 'I couldn’t uniquely find that note.';
    const title=quickNotes[i].title||`Note ${i+1}`;
    quickNotes.splice(i,1);persistQuickNotes();renderQuickNotes();
    showToast('Note deleted');
    return `Deleted “${title}”.`;
  }

  // CHANGE ONLY CONTENT/BODY/TEXT.
  // This is deliberately handled BEFORE the general edit rule so multi-line
  // content is never interpreted as a title.
  m=raw.match(/^(?:edit|change|update|replace|set)\s+(?:the\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)\s+(?:content|contents|body|text)\s*(?:to|as|into|with|:)\s*([\s\S]*)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return `I couldn’t find note ${m[1]}.`;
    quickNotes[i].body=m[2].replace(/\r\n/g,'\n');
    persistQuickNotes();renderQuickNotes();showToast('Note content updated');
    return `Updated the content of note ${m[1]}.`;
  }

  // CHANGE CONTENT BY NOTE TITLE:
  // "Change the content of Shopping to Buy milk\nBuy bread"
  m=raw.match(/^(?:edit|change|update|replace|set)\s+(?:the\s+)?(?:quick\s+)?note\s+(.+?)\s+(?:content|contents|body|text)\s*(?:to|as|into|with|:)\s*([\s\S]*)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return 'I couldn’t uniquely find that note by title.';
    quickNotes[i].body=m[2].replace(/\r\n/g,'\n');
    persistQuickNotes();renderQuickNotes();showToast('Note content updated');
    return `Updated the content of “${quickNotes[i].title}”.`;
  }

  // CHANGE ONLY TITLE.
  m=raw.match(/^(?:edit|change|update|rename|set)\s+(?:the\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)\s+(?:title|name)\s*(?:to|as|into|:)\s*([\s\S]+)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return `I couldn’t find note ${m[1]}.`;
    quickNotes[i].title=m[2].trim();
    persistQuickNotes();renderQuickNotes();showToast('Note title updated');
    return `Updated the title of note ${m[1]}.`;
  }
  m=raw.match(/^(?:edit|change|update|rename|set)\s+(?:the\s+)?(?:quick\s+)?note\s+(.+?)\s+(?:title|name)\s*(?:to|as|into|:)\s*([\s\S]+)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return 'I couldn’t uniquely find that note by title.';
    quickNotes[i].title=m[2].trim();
    persistQuickNotes();renderQuickNotes();showToast('Note title updated');
    return `Updated the title of “${quickNotes[i].title}”.`;
  }

  // EDIT A NOTE WITH BOTH TITLE AND CONTENT.
  m=raw.match(/^(?:edit|change|update)\s+(?:the\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)\s*(?:to|as|into)\s+([\s\S]+)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return `I couldn’t find note ${m[1]}.`;
    const payload=m[2].replace(/\r\n/g,'\n').trim();

    const split=payload.match(/^title\s*:\s*([^\n|]+?)(?:\n|\|)\s*(?:content|body|text)\s*:\s*([\s\S]*)$/i);
    if(split){
      quickNotes[i].title=split[1].trim();
      quickNotes[i].body=split[2];
    }else{
      const titleOnly=payload.match(/^title\s*:\s*([^\n|]+)$/i);
      const contentOnly=payload.match(/^(?:content|body|text)\s*:\s*([\s\S]*)$/i);
      if(titleOnly)quickNotes[i].title=titleOnly[1].trim();
      else if(contentOnly)quickNotes[i].body=contentOnly[1];
      else quickNotes[i].body=payload;
    }

    persistQuickNotes();renderQuickNotes();showToast('Note updated');
    return `Updated note ${m[1]}.`;
  }

  // Same combined edit, but identify the note by its title.
  m=raw.match(/^(?:edit|change|update)\s+(?:the\s+)?(?:quick\s+)?note\s+(.+?)\s*(?:to|as|into)\s+([\s\S]+)$/i);
  if(m){
    const i=findNoteIndex(m[1]);
    if(i<0)return 'I couldn’t uniquely find that note by title.';
    const payload=m[2].replace(/\r\n/g,'\n').trim();
    const split=payload.match(/^title\s*:\s*([^\n|]+?)(?:\n|\|)\s*(?:content|body|text)\s*:\s*([\s\S]*)$/i);
    if(split){
      quickNotes[i].title=split[1].trim();
      quickNotes[i].body=split[2];
    }else{
      const contentOnly=payload.match(/^(?:content|body|text)\s*:\s*([\s\S]*)$/i);
      if(contentOnly)quickNotes[i].body=contentOnly[1];
      else quickNotes[i].body=payload;
    }
    persistQuickNotes();renderQuickNotes();showToast('Note updated');
    return `Updated “${quickNotes[i].title}”.`;
  }

  return null;
}
function handleScheduleQuery(command){
  const q=String(command||'').toLowerCase().trim();
  const isScheduleQuery=/\b(?:schedule|calendar|appointment|agenda)\b/.test(q)
    || /\b(?:what(?:'s| is| are)?|show|list|view|display|read)\b.*\b(?:today|schedule|calendar|appointments|agenda)\b/.test(q)
    || /\b(?:today|tomorrow)\b.*\b(?:plan|schedule|calendar|appointments|agenda)\b/.test(q);
  if(!isScheduleQuery)return null;
  if(!Array.isArray(schedule)||!schedule.length)return 'Your schedule is empty.';
  const items=schedule.slice().sort((a,b)=>timeValue(a.time)-timeValue(b.time));
  const lines=items.map((x,i)=>`${i+1}. ${x.time} — ${x.text}`).join('\n');
  return `Here is your schedule:\n${lines}`;
}

function handleQuickNotesQuery(command){
  const q=String(command||'').toLowerCase().trim();
  const isNotesQuery=/\b(?:note|notes|quick note|quick notes)\b/.test(q) && /\b(?:what|which|show|list|view|display|read|written|wrote|have|my|there|any|content|contents)\b/.test(q);
  if(!isNotesQuery)return null;
  return listNotesReply();
}

function assistantReply(q){q=q.toLowerCase();if(q.includes('hello')||q.includes('hi'))return 'Hello. All systems are operational. What would you like me to take care of?';if(q.includes('schedule')||q.includes('calendar')||q.includes('appointment'))return `Your schedule is shown in Today’s Schedule. You can also add, edit, delete, or list schedule items directly through chat.`;if(q.includes('task'))return `You currently have ${tasks.filter(x=>!x.done).length} active tasks. You can also add, edit, delete, complete, reopen, or list tasks directly through chat.`;if(q.includes('time'))return `The current system time is ${new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true})}.`;if(q.includes('note'))return 'Quick Notes are available in chat too. You can add, edit, delete, and read notes here.';if(q.includes('status'))return 'All core modules are online. Voice interface is ready and local storage is active.';return 'Understood. I can help you plan tasks, organize notes, answer questions, and control this dashboard.'}
let history=JSON.parse(STORE.getItem('starkHistory')||'[]');
let quickNotes=[];
try{quickNotes=JSON.parse(STORE.getItem('starkQuickNotes')||SSTORE.getItem('starkQuickNotes')||'[]');if(!Array.isArray(quickNotes))quickNotes=[];}catch(e){quickNotes=[];}

function systemPrompt(){
  const n=STORE.getItem('starkName')||'STARK';
  const u=STORE.getItem('starkUser')||'Commander';
  const taskState=tasks.map(t=>`${t.text} [${t.done?'DONE':'UNDONE'}]`).join('; ')||'none';
  const scheduleState=schedule.slice().sort((a,b)=>timeValue(a.time)-timeValue(b.time)).map(s=>`${s.time} — ${s.text}`).join('; ')||'none';
  const notesState=(Array.isArray(quickNotes)?quickNotes:[]).map((note,i)=>{const title=String(note.title||`Note ${i+1}`).trim();const body=String(note.body||'');return `NOTE ${i+1}\nTITLE: ${title}\nCONTENT START\n${body||'[empty]'}\nCONTENT END`;}).join('\n\n')||'none';
  return `You are ${n}, a concise, witty personal assistant. Address the user as ${u}. Current time: ${new Date().toLocaleString('en-US',{hour12:true})}. The authoritative task state is the Today's Tasks interface: ${taskState}. Never claim a task is done or undone unless this state says so. The authoritative schedule state is the Today's Schedule interface: ${scheduleState}. Use it when answering schedule/calendar questions. The authoritative quick-notes state is the Quick Notes interface: ${notesState}. These are the user's actual saved notes for this STARK session. When the user asks about notes, what they wrote, what is in a note, or whether they have notes, use this state and keep each note as a separate item. Never merge the title or content of different notes. Each NOTE is a completely separate record. Preserve every line break inside CONTENT exactly as the user typed it; do not join, summarize, reflow, or turn separate lines into one sentence. If listing multiple notes, clearly finish one note before starting the next. Keep each note's TITLE separate from its CONTENT, and preserve the original multi-line layout of the CONTENT. Never say there are no notes when this state contains a note with content. The chat interface is also a control surface: when the user asks to add, edit, replace, rename, delete, or change a task, schedule item, or note, treat the request as an action on the live dashboard state. For note edits, distinguish TITLE from CONTENT and preserve every newline in CONTENT exactly. Do not put note content into the title. Keep replies short and conversational since they may be spoken aloud.`;
}
const providerDefaults={
 openai:{baseUrl:'https://api.openai.com/v1',model:'gpt-4o-mini'},
 gemini:{baseUrl:'https://generativelanguage.googleapis.com/v1beta',model:'gemini-3.8-flash'},
 groq:{baseUrl:'https://api.groq.com/openai/v1',model:'llama-3.3-70b-versatile'},
 openrouter:{baseUrl:'https://openrouter.ai/api/v1',model:'meta-llama/llama-3.3-70b-instruct:free'},
 custom:{baseUrl:'',model:''},
 anthropic:{baseUrl:'https://api.anthropic.com',model:'claude-sonnet-4-6'}
};
function updateProviderFields(){}

async function askTavily(userText){
 const key=STORE.getItem('starkTavilyKey')||'';
 if(!key)throw new Error('Enter your Tavily API key in Settings.');

 const base='https://api.tavily.com';
 const res=await fetch(base+'/search',{
  method:'POST',
  headers:{
   'Authorization':'Bearer '+key,
   'Content-Type':'application/json',
   'Accept':'application/json'
  },
  body:JSON.stringify({
   query:userText,
   topic:'general',
   search_depth:'basic',
   max_results:6,
   chunks_per_source:2,
   include_answer:true,
   include_published_date:true,
   auto_parameters:true,
   include_favicon:true
  })
 });

 const data=await res.json().catch(()=>({}));
 if(!res.ok){
  throw new Error(data.detail?.error||data.message||('HTTP '+res.status));
 }

 const answer=typeof data.answer==='string'?data.answer.trim():'';
 const results=Array.isArray(data.results)?data.results:[];
 let reply=answer||'I found current web results, but Tavily did not return a generated answer.';

 if(results.length){
  reply+='\n\nSources:\n'+results.slice(0,6).map((r,i)=>{
   const title=r.title||'Web result';
   const url=r.url||'';
   const date=r.published_date||'';
   return `${i+1}. ${title}${date?' — '+date:''}${url?'\n'+url:''}`;
  }).join('\n\n');
 }
 return reply;
}

async function askOpenAI(userText){
 const key=STORE.getItem('starkApiKey');
 if(!key)return null;
 const provider=STORE.getItem('starkProvider')||'openai';
 const defaults=providerDefaults[provider]||providerDefaults.openai;
 if(false||false)return null;
 const model=STORE.getItem('starkModel')||defaults.model;
 let url,headers,body;
 if(provider==='gemini'){
  const baseUrl='https://generativelanguage.googleapis.com/v1beta';
  url=baseUrl+'/models/'+encodeURIComponent(model)+':generateContent?key='+encodeURIComponent(key);
  headers={'Content-Type':'application/json'};
  const contents=history.slice(-19).map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));
  contents.push({role:'user',parts:[{text:userText}]});
  body={systemInstruction:{parts:[{text:systemPrompt()}]},contents};
 }else if(provider==='anthropic'){
  url='https://api.anthropic.com/v1/messages';
  headers={'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
  body={model,max_tokens:1000,system:systemPrompt(),messages:[...history,{role:'user',content:userText}].slice(-20)};
 }else{
  const baseUrl=(STORE.getItem('starkApiBaseUrl')||defaults.baseUrl).replace(/\/+$/,'');
  if(!baseUrl)throw new Error('Enter an API base URL in Settings.');
  url=baseUrl.endsWith('/chat/completions')?baseUrl:baseUrl+'/chat/completions';
  headers={'Content-Type':'application/json','Authorization':'Bearer '+key};
  body={model,messages:[{role:'system',content:systemPrompt()},...history.slice(-19),{role:'user',content:userText}]};
 }
 try{
  const res=await fetch(url,{method:'POST',headers,body:JSON.stringify(body)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(data.error?.message||data.message||('HTTP '+res.status));
  const reply=provider==='gemini'
   ?data.candidates?.[0]?.content?.parts?.map(part=>part.text||'').join('')
   :provider==='anthropic'
    ?data.content?.filter(block=>block.type==='text').map(block=>block.text).join('')
    :data.choices?.[0]?.message?.content;
  if(typeof reply!=='string'||!reply.trim())throw new Error('The API returned no assistant text. Check the selected model and endpoint.');
  history.push({role:'user',content:userText},{role:'assistant',content:reply.trim()});
  history=history.slice(-60);
  STORE.setItem('starkHistory',JSON.stringify(history));
  return reply.trim();
 }catch(error){
  if(error instanceof TypeError)throw new Error('Network request failed. Check the API URL, browser CORS access, and internet connection.');
  throw error;
 }
}

let webSearchModeActive=false;

function setWebSearchMode(on){
  webSearchModeActive=!!on;
  const input=$('#input');
  if(input){
    input.placeholder=webSearchModeActive?'Live Search — ask anything (answers are saved for offline)…':'Type your command or use voice…';
  }
  if(webSearchModeActive)$('#status').textContent='LIVE SEARCH MODE ON · SAVING DATA';
  else if($('#status').textContent.startsWith('LIVE SEARCH MODE'))$('#status').textContent='SYSTEM READY · AWAITING COMMAND';
}

async function runWebSearch(query){
  addMsg(query,'user');
  $('#status').textContent='SEARCHING THE WEB…';
  try{
    const reply=await askTavily(query);
    addMsg(reply);
    speakText(reply.split('\n\nSources:\n')[0]);   // sources stay on screen, not read aloud
  }catch(err){
    speakText('Live search failed.');
    addMsg('Live Search error: '+err.message);
    showToast('Live Search failed');
  }finally{
    $('#status').textContent=webSearchModeActive?'LIVE SEARCH MODE ON · SAVING DATA':'SYSTEM READY · AWAITING COMMAND';
  }
}

async function searchNews(){
  if(!(STORE.getItem('starkTavilyKey')||'')){
    addMsg('Live Search needs a Tavily API key. Open Settings, paste your Tavily key in the Tavily API key field, and Apply.');
    return;
  }
  setWebSearchMode(true);
  const q=$('#input').value.trim();
  if(q){$('#input').value='';await runWebSearch(q);}
  else showToast('Live Search mode on — ask anything, I’ll save the answers');
}

let tasksModeActive=false;

function setTasksMode(on){
  // The Tasks button now behaves like Schedule and Notes: it only shows the panel.
  // The search bar keeps its normal text, and typed / spoken task commands go through the normal chat controller.
  tasksModeActive=false;
  const input=$('#input');
  if(input)input.placeholder=webSearchModeActive?'Live Search — ask anything (answers are saved for offline)…':'Type your command or use voice…';
}

function addTaskFromInput(text){
  const t=String(text||'').trim();
  if(!t)return null;
  tasks.push({text:t,done:false});
  renderTasks();
  showToast('Task added');
  return `Added “${t}” to Today’s Tasks.`;
}

function handleTaskCommand(command){
  const raw=String(command||'').trim();
  const q=raw.toLowerCase().replace(/[.!?]+$/,'').trim();
  if(!q||!Array.isArray(tasks)||!tasks.length)return null;

  // Only these explicit task intents are intercepted. Everything else is sent to the AI.
  const undoIntent=/\b(?:uncheck|untick|undo|reopen|re-open|uncomplete|reset)\b/.test(q)
    || /\b(?:not\s+done|undone|incomplete|unchecked|unticked|open)\b/.test(q);
  const completeIntent=!undoIntent && /\b(?:complete|completed|done|finish|finished|tick|check)\b/.test(q)
    || /\b(?:mark)\b.*\b(?:done|completed|complete|finished)\b/.test(q);
  if(!undoIntent&&!completeIntent)return null;

  // Find the task by exact text first, then by a unique partial match.
  let index=-1;
  for(let i=0;i<tasks.length;i++){
    const name=String(tasks[i].text||'').trim().toLowerCase();
    if(name && q.includes(name)){index=i;break;}
  }
  if(index<0){
    const words=q.replace(/\b(?:please|the|task|mark|as|is|was|it|this|that|to|my|a)\b/g,' ')
      .replace(/\b(?:uncheck|untick|undo|reopen|re-open|uncomplete|reset|complete|completed|done|finish|finished|tick|check|not|undone|incomplete|unchecked|unticked|open)\b/g,' ')
      .replace(/\s+/g,' ').trim();
    const matches=tasks.map((t,i)=>({i,text:String(t.text||'').trim().toLowerCase()}))
      .filter(x=>x.text && (x.text.includes(words)||words.includes(x.text)));
    if(matches.length===1)index=matches[0].i;
  }
  if(index<0)return null;

  tasks[index].done=!!completeIntent;
  STORE.setItem('starkTasks',JSON.stringify(tasks));
  refreshRightPanels();
  return tasks[index].done
    ? `Done. “${tasks[index].text}” is now checked in Today's Tasks.`
    : `Done. “${tasks[index].text}” is now unchecked in Today's Tasks.`;
}

function refreshRightPanels(){
  if(typeof renderTasks==='function')renderTasks();
  if(typeof renderSchedule==='function')renderSchedule();
  if(typeof renderQuickNotes==='function')renderQuickNotes();
}

// Force the browser to commit the same live state to the visible dashboard.
// Voice recognition can fire outside the normal input event/render cycle, so
// we render immediately and then once more on the next animation frames.
function commitDashboardUI(){
  const paint=()=>{
    try{
      if(typeof renderTasks==='function')renderTasks();
      if(typeof renderSchedule==='function')renderSchedule();
      if(typeof renderQuickNotes==='function')renderQuickNotes();
    }catch(err){ console.warn('Dashboard render failed',err); }
  };
  paint();
  if(typeof queueMicrotask==='function')queueMicrotask(paint);
  if(typeof requestAnimationFrame==='function'){
    requestAnimationFrame(()=>{
      paint();
      requestAnimationFrame(paint);
    });
  }else{
    setTimeout(paint,50);
  }
}

function showSchedulePanel(){
  // Calendar mode always paints the actual existing table before scrolling to it.
  renderSchedule();
  const panel=document.getElementById('calendarSection');
  if(panel){
    panel.scrollIntoView({behavior:'smooth',block:'nearest'});
    panel.classList.remove('panelUpdated');
    void panel.offsetWidth;
    panel.classList.add('panelUpdated');
  }
}

// Natural-language panel controller. These actions are deliberately executed
// locally before any external AI call, so the right-side panels are always the
// source of truth and visibly change when the user asks STARK to do something.
function taskReplyAdd(text){
  const t=String(text||'').trim();
  if(!t)return 'Please tell me what task to add.';
  return addTaskFromInput(t);
}
function deleteTaskByName(name){
  const i=findTaskIndex(String(name||'').trim());
  if(i<0)return `I couldn't uniquely find that task.`;
  const old=tasks[i].text; tasks.splice(i,1); syncDashboardUI(true,false,false); showToast('Task deleted');
  return `Deleted “${old}”.`;
}
function updateTaskByNumber(n,text){
  const i=n-1; if(!tasks[i])return `I couldn't find task ${n}.`;
  const old=tasks[i].text, next=String(text||'').trim();
  if(!next)return 'Please tell me the new task name.';
  tasks[i].text=next; renderTasks(); showToast('Task updated');
  return `Updated task ${n} from “${old}” to “${next}”.`;
}
function updateTaskByName(name,text){
  const i=findTaskIndex(String(name||'').trim());
  if(i<0)return `I couldn't uniquely find that task.`;
  const old=tasks[i].text, next=String(text||'').trim();
  if(!next)return 'Please tell me the new task name.';
  tasks[i].text=next; renderTasks(); showToast('Task updated');
  return `Updated “${old}” to “${next}”.`;
}
function executeTaskIntent(command){
  const q=String(command||'').trim().replace(/[.!?]+$/,'').trim();
  if(!q)return null; let m;
  // Add
  m=q.match(/^(?:add|put|create|make)\s+(?:a\s+)?(?:new\s+)?task\s*(?:called|named|to|for)?\s*[:\-]?\s*(.+)$/i);
  if(m)return taskReplyAdd(m[1]);
  m=q.match(/^(?:add|put)\s+(.+?)\s+(?:to|on|into)\s+(?:my\s+)?tasks?$/i);
  if(m)return taskReplyAdd(m[1]);
  m=q.match(/^remind\s+me\s+to\s+(.+)$/i);
  if(m)return taskReplyAdd(m[1]);
  // Delete by number, name, or “delete X from tasks”
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(?:task|to[- ]?do)\s*(?:number\s*)?(\d+)$/i);
  if(m){const i=Number(m[1])-1;if(!tasks[i])return `I couldn't find task ${m[1]}.`;const old=tasks[i].text;tasks.splice(i,1);renderTasks();showToast('Task deleted');return `Deleted task ${m[1]}: “${old}”.`;}
  m=q.match(/^(?:delete|remove|cancel)\s+(.+?)\s+(?:from|off|out of)\s+(?:my\s+)?tasks?$/i);
  if(m)return deleteTaskByName(m[1]);
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(?:task|to[- ]?do)\s+(.+)$/i);
  if(m)return deleteTaskByName(m[1]);
  // Change by number, name, or “change X in tasks to Y”
  m=q.match(/^(?:change|edit|rename|update|replace)\s+(?:the\s+)?(?:task|to[- ]?do)\s*(?:number\s*)?(\d+)\s+(?:to|as|into|with)\s+(.+)$/i);
  if(m)return updateTaskByNumber(Number(m[1]),m[2]);
  m=q.match(/^(?:change|edit|rename|update|replace)\s+(?:task\s+)?(.+?)\s+(?:in|on|from)\s+(?:my\s+)?tasks?\s+(?:to|as|into|with)\s+(.+)$/i);
  if(m)return updateTaskByName(m[1],m[2]);
  m=q.match(/^(?:change|edit|rename|update|replace)\s+(?:the\s+)?(?:task|to[- ]?do)\s+(.+?)\s+(?:to|as|into|with)\s+(.+)$/i);
  if(m)return updateTaskByName(m[1],m[2]);
  // Complete/reopen uses the existing robust matcher.
  return handleTaskCommand(q);
}

function findTaskRef(ref){
  const q=String(ref||'').trim();
  if(/^\d+$/.test(q)){const i=Number(q)-1;return tasks[i]?i:-1;}
  return findTaskIndex(q);
}
function findScheduleRef(ref){
  const q=String(ref||'').trim();
  if(/^\d+$/.test(q)){const i=Number(q)-1;return schedule[i]?i:-1;}
  const low=q.toLowerCase();
  const exact=schedule.findIndex(x=>String(x.text||'').trim().toLowerCase()===low);
  if(exact>=0)return exact;
  const matches=schedule.map((x,i)=>({i,text:String(x.text||'').trim().toLowerCase()})).filter(x=>x.text&&(x.text.includes(low)||low.includes(x.text)));
  return matches.length===1?matches[0].i:-1;
}
function updateTaskAt(i,next){
  if(i<0||!tasks[i])return null;
  const value=String(next||'').trim();
  if(!value)return 'Please tell me the new task name.';
  const old=tasks[i].text; tasks[i].text=value; syncDashboardUI(true,false,false); showToast('Task updated');
  return `Updated “${old}” to “${value}”.`;
}
function deleteTaskAt(i){
  if(i<0||!tasks[i])return null;
  const old=tasks[i].text; tasks.splice(i,1); syncDashboardUI(true,false,false); showToast('Task deleted');
  return `Deleted “${old}”.`;
}
function addScheduleItem(text,time){
  const normalized=normalizeTime(time);
  if(!normalized)return 'Please give the time with AM or PM, e.g. 7:30 AM.';
  const activity=String(text||'').trim();
  if(!activity)return 'Please tell me the schedule activity.';
  schedule.push({time:normalized,text:activity}); scheduleChanged(); syncDashboardUI(false,false,false); showSchedulePanel(); showToast('Schedule item added');
  return `Added “${activity}” at ${normalized}.`;
}
function updateScheduleAt(i,text,time){
  if(i<0||!schedule[i])return null;
  const activity=String(text||schedule[i].text).trim();
  const normalized=time?normalizeTime(time):schedule[i].time;
  if(!normalized)return 'Please give the time with AM or PM, e.g. 7:30 AM.';
  const old=schedule[i]; schedule[i]={time:normalized,text:activity}; scheduleChanged(); syncDashboardUI(false,false,false); showSchedulePanel(); showToast('Schedule item updated');
  return `Updated “${old.text}” to “${activity}” at ${normalized}.`;
}
function deleteScheduleAt(i){
  if(i<0||!schedule[i])return null;
  const old=schedule[i]; schedule.splice(i,1); scheduleChanged(); syncDashboardUI(false,false,false); showSchedulePanel(); showToast('Schedule item deleted');
  return `Deleted “${old.text}” at ${old.time}.`;
}
function parseScheduleTime(text){
  const m=String(text||'').match(/\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i);
  if(!m)return null;
  let t=m[1]; if(!t.includes(':')&&/AM|PM/i.test(t))t=t.replace(/\s*(AM|PM)/i,':00 $1');
  return normalizeTime(t);
}

// One deterministic controller for all dashboard mutations. The external AI is
// never allowed to pretend it changed the dashboard: these operations happen first.
function syncDashboardUI(flashTasks=false,flashSchedule=false,flashNotes=false){
  // Persist first, then force the exact live arrays used by the dashboard into
  // the visible DOM. This is shared by Chat, Voice, and the manual controls.
  try{STORE.setItem('starkTasks',JSON.stringify(tasks));}catch(_){ }
  try{STORE.setItem('starkSchedule',JSON.stringify(schedule));}catch(_){ }
  try{STORE.setItem('starkQuickNotes',JSON.stringify(quickNotes));}catch(_){ }
  commitDashboardUI();
  // Schedule gets an explicit repaint as well. This is intentionally separate
  // from the shared dashboard repaint so Chat/Voice can never leave the visible
  // Today's Schedule table stale after changing the live schedule array.
  if(flashSchedule && typeof refreshScheduleInterface==='function')refreshScheduleInterface();
  if(flashTasks){const el=document.getElementById('tasksSection');if(el){el.classList.remove('panelUpdated');void el.offsetWidth;el.classList.add('panelUpdated');}}
  if(flashSchedule){const el=document.getElementById('calendarSection');if(el){el.classList.remove('panelUpdated');void el.offsetWidth;el.classList.add('panelUpdated');}}
  if(flashNotes){const el=document.getElementById('notesSection');if(el){el.classList.remove('panelUpdated');void el.offsetWidth;el.classList.add('panelUpdated');}}
}

function normalizePanelCommand(command){
  return String(command??'').replace(/\r\n/g,'\n').trim()
    .replace(/^(?:hey\s+)?(?:stark|assistant)\s*[,\-:]?\s*/i,'')
    .replace(/^(?:please\s+|can\s+you\s+|could\s+you\s+|would\s+you\s+|i\s+want\s+you\s+to\s+)/i,'')
    .replace(/\b(?:on|in)\s+the\s+(?:right\s+side|dashboard|panel)\b/ig,'')
    .replace(/[.!?]+$/,'').trim();
}
function controlDashboard(command,source='chat'){
  const normalized=normalizePanelCommand(command); if(!normalized)return null;
  const reply=executePanelIntent(normalized);
  if(reply!==null){
    try{STORE.setItem('starkTasks',JSON.stringify(tasks));}catch(_){ }
    try{STORE.setItem('starkSchedule',JSON.stringify(schedule));}catch(_){ }
    try{STORE.setItem('starkQuickNotes',JSON.stringify(quickNotes));}catch(_){ }
    commitDashboardUI();
    // The Schedule/Calendar table is repainted directly from the same live array
    // after EVERY locally handled schedule command. This is deliberately independent
    // of the generic dashboard renderer because Chat and Voice must never leave the
    // visible calendar stale.
    if(/\b(?:schedule|calendar|agenda|appointment|event)\b/i.test(normalized)){
      renderSchedule();
      const table=document.getElementById('schedule');
      if(table){ table.dispatchEvent(new CustomEvent('stark-schedule-updated',{bubbles:true})); }
    }
    return reply;
  }
  return null;
}

function executePanelIntent(command){
  let q=normalizePanelCommand(command);
  if(!q)return null;
  const low=q.toLowerCase();
  let m;

  // ================= QUICK NOTES =================
  // Notes are checked FIRST so a note command can never fall through to the
  // AI or be mistaken for a task/schedule command. All mutations render the
  // same Quick Notes panel immediately.
  m=q.match(/^(?:add|create|make|write|take)\s+(?:a\s+)?(?:quick\s+)?note\s*(?:called|named|titled)?\s*[:\-]?\s*([\s\S]+)$/i);
  if(m){
    const payload=m[1].replace(/\r\n/g,'\n').trim();
    let title='',body='';
    const colon=payload.match(/^title\s*:\s*([^\n|]+?)(?:\n|\|)\s*(?:content|body|text)\s*:\s*([\s\S]*)$/i);
    const pipe=payload.match(/^([^|\n]+?)\s*\|\s*([\s\S]*)$/);
    const lines=payload.match(/^([^\n]+)\n([\s\S]*)$/);
    if(colon){title=colon[1].trim();body=colon[2];}
    else if(pipe){title=pipe[1].trim();body=pipe[2];}
    else if(lines){title=lines[1].trim();body=lines[2];}
    else title=payload.replace(/^title\s*:\s*/i,'').trim();
    quickNotes.push({title:title||`Note ${quickNotes.length+1}`,body:String(body||'')});
    syncDashboardUI(false,false,true); showToast('Note added');
    return `Added note “${quickNotes[quickNotes.length-1].title}”${body?' with its content.':'.'}`;
  }
  m=q.match(/^(?:remember|note)\s+(?:that\s+)?([\s\S]+)$/i);
  if(m){
    const body=m[1].trim();
    quickNotes.push({title:`Note ${quickNotes.length+1}`,body});
    syncDashboardUI(false,false,true); showToast('Note added');
    return `Added note with your content.`;
  }
  m=q.match(/^(?:delete|remove)\s+(?:my\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)$/i);
  if(m){
    const i=findNoteIndex(m[1]); if(i<0)return `I couldn't find note ${m[1]}.`;
    const old=quickNotes[i].title||`Note ${m[1]}`; quickNotes.splice(i,1);
    syncDashboardUI(false,false,true); showToast('Note deleted'); return `Deleted note ${m[1]}: “${old}”.`;
  }
  m=q.match(/^(?:delete|remove)\s+(?:my\s+)?(?:quick\s+)?note\s+(.+)$/i);
  if(m){
    const i=findNoteIndex(m[1]); if(i<0)return `I couldn't uniquely find that note.`;
    const old=quickNotes[i].title||m[1]; quickNotes.splice(i,1);
    syncDashboardUI(false,false,true); showToast('Note deleted'); return `Deleted “${old}”.`;
  }
  m=q.match(/^(?:change|edit|update|replace|set|rename)\s+(?:my\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)\s+(?:content|contents|body|text)\s*(?:to|as|into|with|:)\s*([\s\S]+)$/i);
  if(m){
    const i=findNoteIndex(m[1]); if(i<0)return `I couldn't find note ${m[1]}.`;
    quickNotes[i].body=m[2].replace(/\r\n/g,'\n').trim();
    syncDashboardUI(false,false,true); showToast('Note content updated'); return `Updated the content of note ${m[1]}.`;
  }
  m=q.match(/^(?:change|edit|update|replace|set|rename)\s+(?:my\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)\s+(?:title|name)\s*(?:to|as|into|with|:)\s*(.+)$/i);
  if(m){
    const i=findNoteIndex(m[1]); if(i<0)return `I couldn't find note ${m[1]}.`;
    quickNotes[i].title=m[2].trim();
    syncDashboardUI(false,false,true); showToast('Note title updated'); return `Updated the title of note ${m[1]}.`;
  }
  m=q.match(/^(?:change|edit|update|replace|set|rename)\s+(?:my\s+)?(?:quick\s+)?note\s+(.+?)\s+(?:title|name)\s*(?:to|as|into|with|:)\s*(.+)$/i);
  if(m){
    const i=findNoteIndex(m[1]); if(i<0)return `I couldn't uniquely find that note.`;
    quickNotes[i].title=m[2].trim();
    syncDashboardUI(false,false,true); showToast('Note title updated'); return `Updated the title of “${quickNotes[i].title}”.`;
  }
  m=q.match(/^(?:change|edit|update|replace|set)\s+(?:my\s+)?(?:quick\s+)?note\s*(?:number\s*)?(\d+)\s+(?:to|as|into|with)\s+([\s\S]+)$/i);
  if(m){
    const i=findNoteIndex(m[1]); if(i<0)return `I couldn't find note ${m[1]}.`;
    const payload=m[2].trim();
    const split=payload.match(/^title\s*:\s*([^\n|]+?)(?:\n|\|)\s*(?:content|body|text)\s*:\s*([\s\S]*)$/i);
    if(split){quickNotes[i].title=split[1].trim();quickNotes[i].body=split[2];}
    else if(/^title\s*:/i.test(payload))quickNotes[i].title=payload.replace(/^title\s*:\s*/i,'').trim();
    else if(/^(?:content|body|text)\s*:/i.test(payload))quickNotes[i].body=payload.replace(/^(?:content|body|text)\s*:\s*/i,'');
    else quickNotes[i].body=payload;
    syncDashboardUI(false,false,true); showToast('Note updated'); return `Updated note ${m[1]}.`;
  }

  // ================= TASKS =================
  // Add task: keep the actual task text, not the command itself.
  m=q.match(/^(?:add|put|create|make)\s+(?:a\s+)?(?:new\s+)?(?:task|to[- ]?do)\s*(?:(?:called|named|for|to)\s*)?[:\-]?\s*(.+)$/i);
  if(m)return taskReplyAdd(m[1].trim());
  m=q.match(/^(?:add|put|create|make)\s+(.+?)\s+(?:to|into|on)\s+(?:my\s+)?tasks?$/i);
  if(m)return taskReplyAdd(m[1].trim());
  m=q.match(/^remind\s+me\s+to\s+(.+)$/i);
  if(m)return taskReplyAdd(m[1].trim());

  // Delete task by number or name.
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(?:task|to[- ]?do)\s*(?:number\s*)?(\d+)$/i);
  if(m)return deleteTaskAt(Number(m[1])-1)||`I couldn't find task ${m[1]}.`;
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(.+?)\s+(?:from|off|out\s+of)\s+(?:my\s+)?tasks?$/i);
  if(m)return deleteTaskAt(findTaskRef(m[1]))||`I couldn't uniquely find that task.`;
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?task\s+(.+)$/i);
  if(m)return deleteTaskAt(findTaskRef(m[1]))||`I couldn't uniquely find that task.`;

  // Edit task by number/name. Supports BOTH "change task 1 to X" and
  // "change task 1 name to X" / "change the name of task 1 to X".
  const editVerb='(?:change|edit|rename|update|replace|set)';
  m=q.match(new RegExp('^'+editVerb+'\\s+(?:the\\s+)?(?:name|title)\\s+of\\s+(?:the\\s+)?(?:task|to[- ]?do)\\s*(?:number\\s*)?(\\d+)\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m)return updateTaskAt(Number(m[1])-1,m[2]);
  m=q.match(new RegExp('^'+editVerb+'\\s+(?:the\\s+)?(?:task|to[- ]?do)\\s*(?:number\\s*)?(\\d+)\\s+(?:name|title)\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m)return updateTaskAt(Number(m[1])-1,m[2]);
  m=q.match(new RegExp('^'+editVerb+'\\s+(?:the\\s+)?(?:task|to[- ]?do)\\s*(?:number\\s*)?(\\d+)\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m)return updateTaskAt(Number(m[1])-1,m[2]);
  m=q.match(new RegExp('^'+editVerb+'\\s+(?:the\\s+)?(?:name|title)\\s+(?:of\\s+)?(?:task|to[- ]?do)\\s+(.+?)\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m){const i=findTaskRef(m[1]);return updateTaskAt(i,m[2])||`I couldn't uniquely find that task.`;}
  m=q.match(new RegExp('^'+editVerb+'\\s+(?:the\\s+)?(?:task|to[- ]?do)\\s+(.+?)\\s+(?:name|title)\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m){const i=findTaskRef(m[1]);return updateTaskAt(i,m[2])||`I couldn't uniquely find that task.`;}
  m=q.match(new RegExp('^'+editVerb+'\\s+(?:the\\s+)?(?:task|to[- ]?do)\\s+(.+?)\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m){const i=findTaskRef(m[1]);return updateTaskAt(i,m[2])||`I couldn't uniquely find that task.`;}
  m=q.match(new RegExp('^'+editVerb+'\\s+(.+?)\\s+(?:in|on|from)\\s+(?:my\\s+)?tasks?\\s+(?:to|as|into|with)\\s+(.+)$','i'));
  if(m){const i=findTaskRef(m[1]);return updateTaskAt(i,m[2])||`I couldn't uniquely find that task.`;}

  // Complete/reopen/list legacy task commands.
  const taskReply=handleTaskCommand(q);
  if(taskReply!==null)return taskReply;

  // ================= SCHEDULE / CALENDAR =================
  // All schedule operations below modify the live `schedule` array and then
  // immediately repaint the existing Schedule panel. No interface changes.
  if(/^(?:show|list|view|display|read)\s+(?:my\s+)?(?:today'?s?\s+)?(?:schedule|calendar|agenda)$/i.test(q)
      || /^(?:what(?:'s| is| are)|show|list|view|display|read)\s+(?:on\s+)?(?:my\s+)?(?:today'?s?\s+)?(?:schedule|calendar|agenda)\??$/i.test(q)
      || /^(?:my\s+)?(?:today'?s?\s+)?(?:schedule|calendar|agenda)$/i.test(q)){
    showSchedulePanel();
    return handleScheduleQuery('show schedule');
  }

  const scheduleTimePattern=/(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)/i;

  // Add: "add meeting at 5 PM", "add meeting to my schedule at 5 PM",
  // "schedule meeting for 5 PM", "put meeting in my calendar at 5 PM".
  m=q.match(/^(?:add|create|make|put|schedule|book)\s+(?:a\s+)?(?:new\s+)?(.+?)\s+(?:(?:to|in|on)\s+(?:my\s+)?(?:schedule|calendar)\s+)?(?:at|for)\s+(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)$/i);
  if(m)return addScheduleItem(m[1].trim(),m[2]);

  // Also accept "add a schedule item/event/appointment called X at 5 PM".
  m=q.match(/^(?:add|create|make|put)\s+(?:a\s+)?(?:new\s+)?(?:schedule\s+item|event|appointment)\s+(?:called|named|for)?\s*(.+?)\s+(?:at|for)\s+(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)$/i);
  if(m)return addScheduleItem(m[1].trim(),m[2]);

  // Voice-friendly order: "at 5 PM schedule meeting".
  m=q.match(/^(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)\s+(?:add|schedule|book|put)\s+(.+)$/i);
  if(m)return addScheduleItem(m[2].trim(),m[1]);

  // Delete schedule item by number or exact/unique name.
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(?:schedule|calendar|agenda)\s*(?:item|event|appointment)?\s*(?:number\s*)?(\d+)$/i);
  if(m)return deleteScheduleAt(Number(m[1])-1)||`I couldn't find schedule item ${m[1]}.`;
  m=q.match(/^(?:delete|remove|cancel)\s+(?:the\s+)?(?:schedule|calendar|agenda)\s+(?:item|event|appointment)\s+(.+)$/i);
  if(m)return deleteScheduleAt(findScheduleRef(m[1]))||`I couldn't uniquely find that schedule item.`;
  m=q.match(/^(?:delete|remove|cancel)\s+(.+?)\s+(?:from|off|out\s+of)\s+(?:my\s+)?(?:schedule|calendar|agenda)$/i);
  if(m)return deleteScheduleAt(findScheduleRef(m[1]))||`I couldn't uniquely find that schedule item.`;

  // Helper for schedule edits. It accepts a new time, activity, or both.
  function scheduleEdit(i,rest){
    if(i<0||!schedule[i])return `I couldn't find that schedule item.`;
    let text=null,time=null,clean=String(rest||'').trim();
    const tm=clean.match(/\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i);
    if(tm){time=tm[1];clean=(clean.slice(0,tm.index)+' '+clean.slice(tm.index+tm[0].length)).replace(/\s+/g,' ').trim();}
    clean=clean.replace(/^(?:to|as|into|with|at|for)\s+/i,'').trim();
    clean=clean.replace(/\s+(?:at|for)\s*$/i,'').trim();
    if(clean && !/^(?:time|time only)$/i.test(clean))text=clean;
    if(!text && !time)return 'Please provide the new time and/or activity.';
    return updateScheduleAt(i,text,time)||`I couldn't find that schedule item.`;
  }

  // Numbered: "change schedule item 1 to 7 PM", "rename event 2 to Dentist at 4 PM".
  m=q.match(/^(?:change|edit|update|replace|reschedule|move|set|rename)\s+(?:the\s+)?(?:schedule|calendar|agenda|event|appointment)\s*(?:(?:item|event|appointment)\s*)?(?:number\s*)?(\d+)\s+(?:to|as|into|with|at)\s+(.+)$/i);
  if(m)return scheduleEdit(Number(m[1])-1,m[2]);
  m=q.match(/^(?:change|edit|update|replace|reschedule|move|set|rename)\s+(?:the\s+)?(?:schedule\s+)?(?:item|event|appointment)\s*(?:number\s*)?(\d+)\s+(?:to|as|into|with|at)\s+(.+)$/i);
  if(m)return scheduleEdit(Number(m[1])-1,m[2]);
  m=q.match(/^(?:change|edit|update|replace|set)\s+(?:the\s+)?(?:time|activity)\s+(?:of\s+)?(?:the\s+)?(?:schedule\s+)?(?:item|event|appointment)\s*(?:number\s*)?(\d+)\s+(?:to|as|into|with)\s+(.+)$/i);
  if(m)return scheduleEdit(Number(m[1])-1,m[2]);

  // Named: "change dentist to doctor at 7 PM".
  m=q.match(/^(?:change|edit|update|replace|reschedule|move|set|rename)\s+(?:the\s+)?(?:schedule|calendar|event|appointment)?\s*(.+?)\s+(?:to|as|into|with)\s+(.+)$/i);
  if(m){
    const i=findScheduleRef(m[1]);
    if(i>=0)return scheduleEdit(i,m[2]);
  }

  // Notes remain delegated to the established note controller.
  if(/\b(?:note|notes|quick note|quick notes)\b/i.test(q)){
    const noteReply=handleNotesChatCommand(q);
    if(noteReply!==null)return noteReply;
  }
  return null;
}

async function sendMessage(){
  const v=$('#input').value.trim();
  // Files / photos / videos attached? -> straight to the vision-capable AI path (see attachments.js)
  if(window.attPending&&window.attPending()){$('#input').value='';return attSend(v);}
  if(!v)return;
  $('#input').value='';
  const provider=STORE.getItem('starkProvider')||'openai';
  const key=STORE.getItem('starkApiKey')||'';

  // Task mode uses the same tasks array as the Today's Tasks interface.
  if(tasksModeActive){
    // Use the same natural-language controller as normal chat. This prevents
    // “add songs to tasks” from becoming a task literally named “add songs to tasks”.
    const panelTaskReply=controlDashboard(v,'chat');
    if(panelTaskReply!==null){
      refreshRightPanels();
      addMsg(v,'user');
      addMsg(panelTaskReply);
      $('#status').textContent='TASK MODE ON · READY FOR TASKS';
      speakText(panelTaskReply);
      return;
    }

    // Task Mode is command-only. Questions such as “what are my remaining
    // tasks?”, “show my tasks”, or “how many tasks are left?” must NOT be
    // sent to the AI and must NOT become new tasks.
    const taskQuestion=/^(?:what|which|who|where|when|why|how)\b/.test(v.toLowerCase())
      || /\b(?:remaining|left|list|show|view|display|status|how many|what are)\b/i.test(v);
    if(taskQuestion){
      $('#status').textContent='TASK MODE ON · READY FOR TASKS';
      return;
    }

    const addedReply=addTaskFromInput(v);
    addMsg(v,'user');
    addMsg(addedReply);
    $('#status').textContent='TASK MODE ON · READY FOR TASKS';
    speakText(addedReply);
    return;
  }

  // IMPORTANT: panel actions are executed locally BEFORE the external AI.
  // This prevents the AI from merely saying that it changed something while
  // the visible Today's Tasks / Schedule / Quick Notes panels stay unchanged.
  const panelReply=controlDashboard(v,'chat');
  if(panelReply!==null){
    refreshRightPanels();
    addMsg(v,'user');
    addMsg(panelReply);
    $('#status').textContent='SYSTEM READY · AWAITING COMMAND';
    speakText(panelReply);
    return;
  }

  // Questions about the panels are answered from their live local state, not guessed by the AI.
  const taskQuestion=!isPanelMutation(v) && /\b(?:task|tasks|to[- ]?do)\b/.test(v.toLowerCase()) && /\b(?:what|which|show|list|view|display|remaining|left|done|completed|checked|unchecked|how many)\b/.test(v.toLowerCase());
  if(taskQuestion){
    const reply=listTasksReply(); addMsg(v,'user'); addMsg(reply); speakText(reply); return;
  }
  const notesQuestion=!isPanelMutation(v) && /\b(?:note|notes|quick note|quick notes)\b/.test(v.toLowerCase()) && /\b(?:what|which|show|list|view|display|read|written|wrote|have|my|content|contents)\b/.test(v.toLowerCase());
  if(notesQuestion){
    const reply=listNotesReply(); addMsg(v,'user'); addMsg(reply); speakText(reply); return;
  }

  if(webSearchModeActive){
    await runWebSearch(v);
    return;
  }
  addMsg(v,'user');
  $('#status').textContent='PROCESSING COMMAND…';
  let r;
  try{
    r=await askOpenAI(v);
    if(r===null){r=assistantReply(v)+' (Open Settings and add your API key for full AI responses.)'}
  }
  catch(err){r='AI core error: '+err.message;showToast('API request failed')}
  addMsg(r);$('#status').textContent='SYSTEM READY · AWAITING COMMAND';speakText(r)
}

$('#input').addEventListener('keydown',e=>{if(e.key==='Enter')sendMessage()});
/* =====================================================================
   VOICE ENGINE — half-duplex.
   STARK never acts on audio that arrives while it is speaking (or just
   after), and anything that still slips through is checked against what
   STARK just said, so it can no longer "hear itself" and answer itself.
   ===================================================================== */
let voiceRecognition=null;
let voiceStarting=false;
let voiceModeActive=false;
let voiceSpeaking=false;
let voiceRecognitionRunning=false;
let voiceRestartTimer=null;     // (was never declared before -> ReferenceError after every spoken reply)
let voiceCommitTimer=null;
let voicePending='';
let voiceResumeAt=0;
let voiceLastSpoken='';
let voiceLastSpokenAt=0;
let voiceLastHeard='';
let voiceLastHeardAt=0;
let voiceLastHeardViaTimer=false;
let voiceRestartLog=[];
let voiceSpeakToken=0;
let voiceFinishedToken=0;
let voiceSpeakWatchdog=null;
let voicePreferredVoice=null;

// ---- tuning knobs ----------------------------------------------------
const VOICE_SILENCE_MS=900;        // act this long after you stop talking (0 = wait for Chrome's own, slower, "final")
const VOICE_ECHO_TAIL_MS=400;      // keep the mic gated this long after STARK stops talking
const VOICE_ECHO_WINDOW_MS=4000;   // text-echo check stays active this long after STARK stops talking
const VOICE_PREFER_LOCAL=true;     // prefer an on-device voice: network voices add startup delay

const normVoice=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();

const voiceGrams=(s,n)=>{const t=String(s).replace(/\s+/g,' ');const o=new Set();for(let i=0;i+n<=t.length;i++)o.add(t.slice(i,i+n));return o;};
function voiceGramCover(h,spoken){   // share of the heard text's 3-letter pieces that occur in what STARK just said
  const hg=voiceGrams(h,3);if(hg.size<3)return 0;
  const sg=voiceGrams(spoken,3);let c=0;hg.forEach(g=>{if(sg.has(g))c++;});
  return c/hg.size;
}
function voiceOverlap(a,b){
  const aw=String(a).split(' ').filter(Boolean);
  if(!aw.length)return 0;
  const bs=new Set(String(b).split(' ').filter(Boolean));
  return aw.filter(w=>bs.has(w)).length/aw.length;
}

// True when the recognised text is just STARK's own voice coming back in.
function voiceLooksLikeEcho(heard){
  if(!voiceLastSpoken)return false;
  if(!voiceSpeaking&&Date.now()-voiceLastSpokenAt>VOICE_ECHO_WINDOW_MS)return false;
  const h=normVoice(heard);
  if(!h)return true;
  const words=h.split(' ');
  if(words.length>=2&&(' '+voiceLastSpoken+' ').includes(' '+h+' '))return true;
  if(words.length>=3&&voiceOverlap(h,voiceLastSpoken)>=.8)return true;
  return h.length>=5&&voiceGramCover(h,voiceLastSpoken)>=.72;   // works for every script, with or without spaces
}

function setVoiceIndicator(on){
  voiceModeActive=on;
  if(on)setTimeout(voiceWarmUp,0);
  const mic=$('#micBtn');
  if(mic){mic.classList.toggle('on',on);mic.classList.remove('speaking');mic.setAttribute('aria-pressed',on?'true':'false');mic.title=on?'Voice mode ON — click to turn off':'Voice mode: click to turn on';}
  $('#status').textContent=on?'VOICE MODE ON · LISTENING…':'SYSTEM READY · AWAITING COMMAND';
}

function starkSplitSentences(line){   // splits after . ! ? (followed by space) and after Indic / CJK / Arabic full stops — no regex lookbehind (older phones cannot parse it)
  const out=[];let cur='';
  for(let i=0;i<line.length;i++){
    const c=line[i];cur+=c;
    const latin=/[.!?]/.test(c)&&(i+1>=line.length||/\s/.test(line[i+1]));
    if(latin||/[।॥۔؟。！？…]/.test(c)){out.push(cur);cur='';while(i+1<line.length&&/\s/.test(line[i+1]))i++;}
  }
  if(cur.trim())out.push(cur);
  return out;
}
function stopVoice(showMessage=true){
  voiceModeActive=false;
  releaseMicStream();
  clearTimeout(voiceCommitTimer);
  clearTimeout(voiceRestartTimer);
  voicePending='';
  if(voiceRecognition){
    try{voiceRecognition.abort()}catch(_){}
  }
  voiceRecognitionRunning=false;
  setVoiceIndicator(false);
  if(showMessage)showToast('Voice mode off');
}

// Voice gets its own deterministic panel-command gateway.  This means spoken
// commands for Tasks, Schedule, and Quick Notes update the same live arrays
// immediately, without asking the AI to interpret or merely describe the action.
function executeVoicePanelCommand(spoken){
  // Voice and Chat intentionally share the exact same controller and live state.
  return controlDashboard(spoken,'voice');
}

// (Re)start the recogniser if voice mode is on, STARK is quiet, and it isn't already running.
function voiceEnsureListening(delay){
  clearTimeout(voiceRestartTimer);
  voiceRestartTimer=setTimeout(()=>{
    if(!voiceModeActive||voiceSpeaking||voiceRecognitionRunning||!voiceRecognition)return;
    const now=Date.now();
    voiceRestartLog=voiceRestartLog.filter(t=>now-t<8000);
    voiceRestartLog.push(now);
    if(voiceRestartLog.length>6){
      stopVoice(false);
      showToast('Voice stopped: the microphone keeps closing. Check the mic permission for this page.');
      return;
    }
    try{voiceRecognition.start()}catch(err){
      if(err?.name!=='InvalidStateError'){stopVoice(false);showToast('Could not restart the microphone');}
    }
  },delay);
}

function handleVoiceUtterance(spoken,viaTimer){
  spoken=String(spoken||'').trim();
  if(!spoken)return;
  const command=spoken.toLowerCase().replace(/[.!?]+$/,'');
  if(['stop voice','voice off','exit voice','stop listening'].includes(command)){
    stopVoice();
    return;
  }
  // 1) Never answer our own voice.
  if(voiceLooksLikeEcho(spoken))return;
  // 2) Chrome can still deliver a late "final" for words we already acted on after a silence-commit.
  const heard=normVoice(spoken);
  if(voiceLastHeardViaTimer&&Date.now()-voiceLastHeardAt<4000&&voiceOverlap(heard,voiceLastHeard)>=.6)return;
  voiceLastHeard=heard;voiceLastHeardAt=Date.now();voiceLastHeardViaTimer=!!viaTimer;

  // Panel commands are executed locally first.  Only non-panel speech
  // falls through to the normal AI chat path.
  const panelReply=executeVoicePanelCommand(spoken);
  if(panelReply!==null){
    // Voice mutations must be visibly committed, not merely persisted.
    commitDashboardUI();
    addMsg(spoken,'user');
    addMsg(panelReply);
    $('#status').textContent='VOICE MODE ON · LISTENING…';
    speakText(panelReply);
    setTimeout(commitDashboardUI,120);
  }else{
    const typed=$('#input').value;
    $('#input').value=spoken;
    sendMessage();          // routes to Chat, Task mode or Web Search mode, whichever is active
    $('#input').value=typed; // sendMessage reads the field synchronously; give the user's typed draft back
  }
}

function createVoiceRecognition(){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!R)return null;
  const r=new R();
  r.lang=starkLang();
  r.interimResults=true;
  r.continuous=!vpIsTouch();   // phones return duplicated / empty text in continuous mode: listen phrase by phrase and restart instead

  r.onstart=()=>{
    voiceRecognitionRunning=true;
    if(voiceModeActive&&!voiceSpeaking)$('#status').textContent='VOICE MODE ON · LISTENING…';
  };

  r.onresult=e=>{
    // Half-duplex gate: while STARK talks (and for a moment after) the mic is deaf.
    if(voiceSpeaking||Date.now()<voiceResumeAt)return;
    let finalText='';
    let interimText='';
    for(let i=e.resultIndex;i<e.results.length;i++){
      const text=e.results[i][0].transcript;
      if(e.results[i].isFinal)finalText+=text+' ';
      else interimText+=text;
    }
    if(finalText.trim()){
      clearTimeout(voiceCommitTimer);
      voicePending='';
      handleVoiceUtterance(finalText.trim(),false);
      return;
    }
    if(interimText.trim()){
      voicePending=interimText.trim();
      if(voiceModeActive)$('#status').textContent='VOICE MODE ON · '+voicePending;
      // Don't wait for Chrome's slow "final": act once you've been quiet for a moment.
      if(VOICE_SILENCE_MS>0){
        clearTimeout(voiceCommitTimer);
        voiceCommitTimer=setTimeout(()=>{
          const text=voicePending;
          voicePending='';
          if(text&&voiceModeActive&&!voiceSpeaking)handleVoiceUtterance(text,true);
        },VOICE_SILENCE_MS);
      }
    }
  };

  r.onerror=e=>{
    voiceRecognitionRunning=false;
    if(e.error==='not-allowed'||e.error==='service-not-allowed'){
      stopVoice(false);
      showToast(window.permHelp?permHelp('microphone'):'Microphone permission was denied.');
    }else if(e.error==='audio-capture'){
      stopVoice(false);
      showToast('No microphone found');
    }else if(e.error==='network'){
      stopVoice(false);
      showToast('Voice mode needs an internet connection (the browser’s speech service). Typing and the built-in answers still work offline.');
    }else if(e.error!=='aborted'&&voiceModeActive&&!voiceSpeaking){
      $('#status').textContent='VOICE MODE ON · LISTENING…';
    }
  };

  r.onend=()=>{
    voiceRecognitionRunning=false;
    // Chrome closes a continuous session by itself after a stretch of silence.
    // Keep voice mode genuinely alive. While STARK is speaking, finishSpeaking() restarts us.
    if(voiceModeActive&&!voiceSpeaking)voiceEnsureListening(250);
  };
  return r;
}

async function startVoice(){
  if(!('webkitSpeechRecognition'in window||'SpeechRecognition'in window)){
    showToast('Voice recognition is not supported in this browser');
    return;
  }
  if(voiceModeActive){
    // Tapping the mic while STARK is talking = interrupt it and listen.
    if(voiceSpeaking)interruptSpeech();
    return;
  }
  if(voiceStarting)return;
  voiceStarting=true;
  try{
    if(!window.isSecureContext&&location.protocol!=='file:'){showToast('Voice needs a secure page (https:// or localhost). Open STARK from an https address.');return;}
    // Phones: do NOT open the microphone ourselves. The recogniser must start inside this tap and needs the microphone to itself.
    if(!vpIsTouch()&&!(await ensureMicPermission())){voiceStarting=false;return;}
    if(!voiceRecognition)voiceRecognition=createVoiceRecognition();
    if(!voiceRecognition)return;
    voiceModeActive=true;
    // If a typed reply is still being spoken, stay deaf until it finishes.
    if(window.speechSynthesis&&(speechSynthesis.speaking||speechSynthesis.pending))voiceSpeaking=true;
    setVoiceIndicator(true);
    try{voiceRecognition.start()}catch(err){
      if(err?.name!=='InvalidStateError')throw err;
    }
    showToast('Voice mode on — listening continuously');
  }catch(err){
    voiceModeActive=false;
    setVoiceIndicator(false);
    showToast('Could not start voice recognition');
  }finally{
    voiceStarting=false;
  }
}

function cleanSpeechText(text){
  return String(text||'')
    .replace(/```[\s\S]*?```/g,'$&')
    .replace(/`([^`]+)`/g,'$1')
    .replace(/\*\*([^*]+)\*\*/g,'$1')
    .replace(/__([^_]+)__/g,'$1')
    .replace(/[*_~]/g,'')
    .replace(/^\s*[-•]\s+/gm,'')
    .replace(/^\s*\d+[.)]\s+/gm,'')
    .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
    .replace(/#{1,6}\s*/g,'')
    .replace(/[ \t]{2,}/g,' ')
    .replace(/\r\n/g,'\n')
    .replace(/\n{3,}/g,'\n\n')
    .trim();
}

function pickSpeechVoice(){
  if(!window.speechSynthesis)return null;
  const vs=speechSynthesis.getVoices()||[];
  const en=vs.filter(v=>/^en([-_]|$)/i.test(v.lang));
  const us=en.filter(v=>/^en[-_]US$/i.test(v.lang));
  const pool=us.length?us:en;
  return (VOICE_PREFER_LOCAL&&pool.find(v=>v.localService))||pool[0]||null;
}
/* voice choice is made per utterance (language + male/female) */

// Sentence-sized chunks, queued back-to-back. Other languages use smaller chunks and a short first chunk:
// the speech engines (especially online voices) start much sooner on short text.
function voiceChunks(text){
  const base=String(starkSpeechLang()||'en').split('-')[0].toLowerCase();
  const MAX=base==='en'?200:120, FIRST=base==='en'?200:90;
  const out=[];
  const limit=()=>out.length?MAX:FIRST;
  const pushLong=str=>{
    str=str.trim();
    while(str.length>limit()){
      const L=limit(),win=str.slice(0,L);
      let cut=-1;const re=/[,;:、，；：—–]\s*|\s+/g;let m;
      while((m=re.exec(win)))cut=m.index+m[0].length;
      if(cut<L*0.4)cut=L;
      out.push(str.slice(0,cut).trim());str=str.slice(cut).trim();
    }
    if(str)out.push(str);
  };
  String(text).split(/\n+/).forEach(line=>{
    line=line.trim();if(!line)return;
    let buf='';
    starkSplitSentences(line).map(x=>x.trim()).filter(Boolean).forEach(sent=>{
      if(sent.length>limit()){if(buf){out.push(buf);buf='';}pushLong(sent);return;}
      if(buf&&(buf+' '+sent).length>limit()){out.push(buf);buf=sent;}
      else buf=buf?buf+' '+sent:sent;
    });
    if(buf)out.push(buf);
  });
  return out;
}

function finishSpeaking(token){
  if(token!==voiceSpeakToken||token===voiceFinishedToken)return;
  voiceFinishedToken=token;
  clearTimeout(voiceSpeakWatchdog);
  voiceSpeaking=false;
  voiceLastSpokenAt=Date.now();
  voiceResumeAt=Date.now()+VOICE_ECHO_TAIL_MS;
  $('#micBtn')?.classList.remove('speaking');
  if(voiceModeActive){
    $('#status').textContent='VOICE MODE ON · LISTENING…';
    voiceEnsureListening(VOICE_ECHO_TAIL_MS);
  }
}

function interruptSpeech(){
  const token=voiceSpeakToken;
  try{speechSynthesis.cancel()}catch(_){}
  finishSpeaking(token);
}

/* Instant error tone. Speech synthesis can take a second or more to start; a Web Audio beep from a
   context that was warmed up on the first click/key press plays immediately. */
let __starkSfxCtx=null;
function starkSfxWarm(){
  try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(!__starkSfxCtx)__starkSfxCtx=new AC({latencyHint:'interactive'});
    if(__starkSfxCtx.state==='suspended')__starkSfxCtx.resume();
  }catch(_){}
}
['pointerdown','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,starkSfxWarm,{passive:true,capture:true}));
function starkErrorSound(){
  try{
    starkSfxWarm();const c=__starkSfxCtx;if(!c)return;
    const t0=c.currentTime+0.01;
    [[360,0],[240,0.15]].forEach(function(p){
      const o=c.createOscillator(),g=c.createGain(),t=t0+p[1];
      o.type='square';o.frequency.value=p[0];
      g.gain.setValueAtTime(0.0001,t);
      g.gain.exponentialRampToValueAtTime(0.16,t+0.01);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.13);
      o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+0.14);
    });
  }catch(_){}
}

function speakText(t){
  if(!window.speechSynthesis)return;
  const token=++voiceSpeakToken;
  clearTimeout(voiceSpeakWatchdog);
  const hadSpeech=speechSynthesis.speaking||speechSynthesis.pending;
  if(hadSpeech)speechSynthesis.cancel();

  const spokenText=cleanSpeechText(t);
  const chunks=voiceChunks(spokenText);
  if(!chunks.length){finishSpeaking(token);return;}

  // Close the mic gate BEFORE the first sound so STARK can't record itself.
  if(voiceModeActive){
    voiceSpeaking=true;
    clearTimeout(voiceCommitTimer);
    clearTimeout(voiceRestartTimer);
    voicePending='';
    $('#status').textContent='VOICE MODE ON · SPEAKING…';
    $('#micBtn')?.classList.add('speaking');
  }
  voiceLastSpoken=normVoice(spokenText);

  let remaining=chunks.length,attempt=0;
  const done=()=>{if(--remaining<=0)finishSpeaking(token);};
  const go=()=>{
    if(token!==voiceSpeakToken)return;
    const my=++attempt;remaining=chunks.length;
    const vv=pickSpeechVoice();
    chunks.forEach((chunk,idx)=>{
      const u=new SpeechSynthesisUtterance(chunk);
      u.lang=starkSpeechLang();
      u.rate=.96;
      u.pitch=starkPitch();
      if(vv)u.voice=vv;
      u.onend=()=>{if(my===attempt)done();};
      u.onerror=()=>{if(my===attempt)done();};
      if(idx===0&&vv&&vv.localService===false){
        let started=false;u.onstart=()=>{started=true;};
        setTimeout(()=>{
          if(started||token!==voiceSpeakToken||my!==attempt||!speechSynthesis.speaking&&!speechSynthesis.pending)return;
          (window.__voiceSlow=window.__voiceSlow||{})[vv.name]=Date.now();   // this online voice is too slow right now
          attempt++;try{speechSynthesis.cancel();}catch(_){}
          setTimeout(go,60);
        },1800);
      }
      speechSynthesis.speak(u);
    });
  };
  // Chrome can silently drop speak() issued in the same tick as cancel().
  if(hadSpeech)setTimeout(go,40);else go();

  // Safety net: if the browser never fires onend (tab hidden, engine hiccup) don't leave the mic deaf forever.
  voiceSpeakWatchdog=setTimeout(()=>{
    if(token!==voiceSpeakToken)return;
    try{speechSynthesis.cancel()}catch(_){}
    finishSpeaking(token);
  },Math.min(120000,4000+spokenText.length*110));
}

function persistQuickNotes(){STORE.setItem('starkQuickNotes',JSON.stringify(quickNotes));}
function renderQuickNotes(){
  const box=$('#quickNotes');
  if(!quickNotes.length){box.innerHTML='<div class="emptyNotes">No notes yet. Add a separate note above.</div>';return;}
  box.innerHTML=quickNotes.map((n,i)=>`
    <div class="noteItem">
      <input class="noteTitle" value="${escapeHtml(n.title)}" data-on-input="updateNoteTitle(${i},this.value)" placeholder="Note title">
      <textarea class="noteBody" data-on-input="updateNoteBody(${i},this.value)" placeholder="Write your note…">${escapeHtml(n.body)}</textarea>
      <div class="noteActions">
        <button class="actionBtn" data-on-click="saveSingleNote(${i})">Save</button>
        <button class="actionBtn delete" data-on-click="deleteNote(${i})">Delete</button>
      </div>
    </div>`).join('');
}
function addNote(){
  starkPrompt('Note title:',{ok:'Add'}).then(title=>{
  if(title===null)return;
  const cleanTitle=title.trim()||`Note ${quickNotes.length+1}`;
  quickNotes.push({title:cleanTitle,body:''});
  syncDashboardUI(false,false,true);
  showToast('New note added');
  });
}
function updateNoteTitle(i,v){
  if(!quickNotes[i])return;
  quickNotes[i].title=v;
  persistQuickNotes();
}
function updateNoteBody(i,v){
  if(!quickNotes[i])return;
  quickNotes[i].body=v;
  persistQuickNotes();
}
function saveSingleNote(i){
  if(!quickNotes[i])return;
  syncDashboardUI(false,false,true);
  showToast('Note saved for this STARK session');
}
function deleteNote(i){
  starkAsk('Delete this note?',{danger:true}).then(yes=>{if(!yes)return;
    quickNotes.splice(i,1);
    syncDashboardUI(false,false,true);
    showToast('Note deleted');
  });
}
renderQuickNotes();
function showToast(t){const x=$('#toast');x.textContent=t;x.classList.add('show');clearTimeout(window.__toast);window.__toast=setTimeout(()=>x.classList.remove('show'),2200)}
function closeSettings(){$('#modal').classList.remove('show')}
function openSettings(){$('#modal').classList.add('show');try{if(window.starkRenderDevices)window.starkRenderDevices();}catch(_){}try{$('#settingsBox').scrollTop=0}catch(_){};$('#userName').value=STORE.getItem('starkUser')||'Commander';$('#assistantName').value=STORE.getItem('starkName')||'STARK'}
function saveSettings(){STORE.setItem('starkName',$('#assistantName').value||'STARK');STORE.setItem('starkUser',$('#userName').value||'Commander');$('#profileName').textContent=STORE.getItem('starkUser');document.title=($('#assistantName').value||'STARK')+' — Personal Assistant AI';closeSettings();updateClock();showToast('Configuration applied')}
document.querySelectorAll('.nav').forEach(n=>{
  n.setAttribute('role','button');
  n.setAttribute('tabindex','0');
  n.onclick=()=>{
    const name=n.dataset.nav||n.querySelector('span')?.textContent;

    document.querySelectorAll('.nav').forEach(x=>x.classList.remove('active'));
    n.classList.add('active');
    if(name!=='Live Search')setWebSearchMode(false);

    const go=id=>{
      if(window.__navNoScroll)return;   // set while the chat bar itself is tapped: stay where you are
      const el=$(id);
      if(el)el.scrollIntoView({behavior:'smooth',block:'start'});
    };

    switch(name){
      case 'Home':setTasksMode(false);go('#homeSection');if(!window.__navNoScroll)starkScrollTop();break;
      case 'Chat':setTasksMode(false);go('#chatSection');break;
      case 'Tasks':setTasksMode(false);go('#tasksSection');break;
      case 'Schedule':setTasksMode(false);refreshScheduleInterface();go('#calendarSection');break;
      case 'Notes':setTasksMode(false);go('#notesSection');break;
      case 'Live Search':setTasksMode(false);searchNews();break;
      case 'Calculator':setTasksMode(false);if(window.openCalculator)openCalculator();break;
      case 'System Status':setTasksMode(false);openSystemStatus();break;
      case 'Settings':setTasksMode(false);openSettings();break;
    }
  };
  n.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();
      n.click();
    }
  };
});

window.addEventListener('beforeunload',()=>releaseMicrophone());

/* ======================================================================
   PANEL CONTROL PATCH  (Tasks / Schedule / Quick Notes via Chat + Voice)
   1. Tolerant time parsing ("6 PM", "6pm", "6:30 p.m.", "noon")
   2. Speech/typing normalisation so natural phrasing reaches the local parser
   3. Extra natural-language schedule intents (add / delete / change time / list)
   4. AI -> dashboard bridge: the AI can now really change the panels by
      emitting an action block, and is told never to claim a change otherwise
   ====================================================================== */
(function(){
  const TIME_RE=/(?:^|[^\d:])(\d{3,4}\s*(?:AM|PM)|\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)(?!\d)/i;
  const NUM_WORDS={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};

  // 1 ── 12-hour time everywhere ("6:30 AM"), tolerant input, always sorted
  const to12=(h,min,ap)=>`${h}:${String(min).padStart(2,'0')} ${ap}`;
  normalizeTime=function(value){
    let v=String(value||'').trim().toUpperCase().replace(/\./g,'').replace(/\s+/g,' ');
    v=v.replace(/^(\d{1,2}:\d{2}):\d{2}\b/,'$1');                          // 19:00:00 -> 19:00
    if(v==='NOON')return '12:00 PM';
    if(v==='MIDNIGHT')return '12:00 AM';
    let m=v.match(/^(\d{1,2})(\d{2})\s*(AM|PM)$/);                 // 630PM, 1130 AM
    if(!m)m=v.match(/^(\d{1,2})(?:[: ](\d{2}))?\s*(AM|PM)$/);        // 6 PM, 6:30PM, 6 30 PM
    if(m){
      const h=Number(m[1]),min=Number(m[2]||0);
      if(min<0||min>59)return null;
      if(h>=13&&h<=23)return to12(h-12,min,'PM');                    // "18:00 PM" / "13:15 AM": hour is already 24-hour
      if(h===0)return to12(12,min,m[3]);                              // "0:30 AM" -> 12:30 AM
      return(h>=1&&h<=12)?to12(h,min,m[3]):null;
    }
    m=v.match(/^(\d{1,2}):(\d{2})$/);                                // 18:00 -> 6:00 PM
    if(m){
      const h=Number(m[1]),min=Number(m[2]);
      if(h>23||min>59)return null;
      if(h>=1&&h<=12)return null;                                   // 5:30 alone is ambiguous: AM or PM?
      return to12((h%12)||12,min,h>=12?'PM':'AM');
    }
    return null;
  };
  timeValue=function(t){
    const n=normalizeTime(t),m=n&&n.match(/^(\d{1,2}):(\d{2}) (AM|PM)$/);
    if(!m)return 9999;
    let h=Number(m[1])%12;if(m[3]==='PM')h+=12;
    return h*60+Number(m[2]);
  };
  parseScheduleTime=function(text){const m=String(text||'').match(TIME_RE);return m?normalizeTime(m[1]):null;};
  const _addScheduleItem=addScheduleItem;
  addScheduleItem=function(text,time){const t=String(text||'').trim();return _addScheduleItem(t?t.charAt(0).toUpperCase()+t.slice(1):t,time);};
  const _renderSchedule=renderSchedule;
  renderSchedule=function(){
    if(Array.isArray(schedule))schedule.forEach(it=>{const n=normalizeTime(it&&it.time);if(n)it.time=n;});
    return _renderSchedule.apply(this,arguments);
  };
  // Convert anything already saved in an older format, then keep the table in time order.
  try{
    schedule.forEach(it=>{const n=normalizeTime(it.time);if(n)it.time=n;});
    renderSchedule();
  }catch(_){}

  // Is this message asking to CHANGE a panel (so it must not be treated as a "show me" query)?
  window.isPanelMutation=function(text){
    const low=String(text||'').toLowerCase().trim();
    if(/^(?:what|which|show|list|read|tell|how many|do i|have i|is there|are there|can you (?:show|read|list|tell))\b/.test(low))return false;
    return /\b(?:add|create|make|write|jot|save|put|delete|remove|clear|erase|change|edit|update|rename|append|insert|rewrite|replace|set|move|mark|complete|finish|tick|untick|uncheck|reopen|cancel|new)\b/.test(low);
  };

  // 2 ── Normalise how people type / how speech recognition writes things
  function preprocess(s){
    s=String(s||'');
    s=s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?=\s*[ap]\.?\s?m\b)/gi,(m,w)=>NUM_WORDS[w.toLowerCase()]);
    s=s.replace(/\b(at|for|by)\s+noon\b/gi,'$1 12:00 PM').replace(/\b(at|for|by)\s+midnight\b/gi,'$1 12:00 AM');
    s=s.replace(/(\d)\s*([ap])\.?\s?m\b\.?/gi,(m,d,ap)=>d+' '+ap.toUpperCase()+'M');       // 6 p.m. -> 6 PM
    s=s.replace(/\b(?:to[- ]?do|task)\s+list\b/gi,'tasks').replace(/\bto[- ]?dos\b/gi,'tasks'); // "my to-do list" -> "my tasks"
    s=s.replace(/^\s*new\s+(task|note|to[- ]?do)\b/i,'add $1');
    s=s.replace(/^(\s*(?:add|create|make|put)\s+(?:an?\s+|new\s+)*(?:task|to[- ]?do|note|quick note|event|appointment|schedule item)),\s*/i,'$1 ');
    s=s.replace(/^(?:add|create|make|write|take)\s+(?:an?\s+)?(?:quick\s+)?note\s+(?:saying|that\s+says|which\s+says|reading|that|about)\s+(.+)$/i,'note $1');
    s=s.replace(/\s+(?:please|for me)\s*$/i,'');
    return s.trim();
  }
  const _normalizePanelCommand=normalizePanelCommand;
  normalizePanelCommand=function(c){return preprocess(_normalizePanelCommand(c));};

  // 3 ── Extra natural-language intents that the original strict regexes miss
  function candidates(rest,tm){
    const timeVal=tm?parseScheduleTime(tm[1]):null;
    const r=rest.toLowerCase().trim();
    let idx=schedule.map((x,i)=>i).filter(i=>{
      const t=String(schedule[i].text||'').toLowerCase();
      return !r||t===r||t.includes(r)||r.includes(t);
    });
    if(timeVal){idx=idx.filter(i=>schedule[i].time===timeVal);}
    if(idx.length>1&&r){const exact=idx.filter(i=>String(schedule[i].text||'').toLowerCase()===r);if(exact.length===1)idx=exact;}
    return idx;
  }
  function extraPanelIntent(q){
    if(!q)return null;
    const hasTask=/\b(?:tasks?|to[- ]?dos?)\b/i.test(q);
    const hasNote=/\bnotes?\b/i.test(q);
    const hasSched=/\b(?:schedule|calendar|agenda)\b/i.test(q);
    const tm=q.match(TIME_RE);
    const mutating=/\b(?:add|create|make|put|book|delete|remove|cancel|change|edit|update|move|reschedule|rename|set)\b/i;

    // List / read the schedule ("what's on my schedule today", "do I have anything on my calendar")
    if(hasSched&&!mutating.test(q)&&/^(?:what|whats|what's|show|list|read|tell|view|display|give|do i|any|am i)/i.test(q)){
      showSchedulePanel();
      return handleScheduleQuery('show schedule');
    }

    // Add: "add gym at 6 PM to my schedule", "schedule dentist 3 PM", "book a call at 4:30 PM"
    const addVerb=/^(?:add|create|make|put|schedule|book|set\s*up|set|plan|insert)\b/i;
    if(!hasTask&&!hasNote&&addVerb.test(q)&&tm){
      const time=parseScheduleTime(tm[1]);
      if(time){
        let act=q.replace(tm[0],' ').replace(addVerb,' ');
        act=act.replace(/\b(?:(?:to|in|into|on|onto)\s+)?(?:my|the)\s+(?:today'?s?\s+)?(?:schedule|calendar|agenda)\b/gi,' ')
               .replace(/\b(?:to|in|into|on|onto)\s+(?:today'?s?\s+)?(?:schedule|calendar|agenda)\b/gi,' ')
               .replace(/\b(?:for\s+)?today\b/gi,' ');
        act=act.replace(/\s+/g,' ').trim();
        act=act.replace(/^(?:(?:a|an|the|new)\s+)*(?:(?:schedule\s+)?(?:item|event|appointment|entry|reminder)\s+(?:called|named|titled|for|to)\s+)?/i,'')
               .replace(/^(?:called|named|titled|for|to|at|by|:|-)\s*/i,'')
               .replace(/\s*(?:at|for|by|around|@|,)\s*$/i,'').trim();
        if(!act)return 'What should I call that schedule item?';
        act=act.charAt(0).toUpperCase()+act.slice(1);
        return addScheduleItem(act,time);
      }
    }

    // Change time: "change the time of gym to 7 PM"
    let m=q.match(/^(?:change|set|update|edit)\s+(?:the\s+)?time\s+(?:of|for)\s+(?:the\s+)?(.+?)\s+(?:to|at|as)\s+(.+)$/i);
    if(m){
      const i=findScheduleRef(m[1]);
      if(i>=0){const t=parseScheduleTime(m[2]);if(!t)return 'Please give a valid time, such as 7:30 PM.';return updateScheduleAt(i,null,t);}
    }

    // Delete without the word "task"/"note": "cancel my 5 PM meeting", "remove gym from the calendar", "delete swimming"
    const delVerb=/^(?:delete|remove|cancel|clear|drop|erase|get rid of)\b/i;
    if(delVerb.test(q)&&!hasTask&&!hasNote){
      const rest=q.replace(delVerb,' ').replace(tm?tm[0]:'',' ')
        .replace(/\b(?:from|off|out of)\s+(?:my\s+|the\s+)?(?:today'?s?\s+)?(?:schedule|calendar|agenda)\b/gi,' ')
        .replace(/\b(?:the|my|that|schedule|calendar|agenda|item|event|appointment|entry|at|for)\b/gi,' ')
        .replace(/\s+/g,' ').trim();
      const sc=candidates(rest,tm);
      const hitS=(sc.length===1&&(rest||tm))?sc[0]:-1;
      if(hasSched||tm){
        if(hitS>=0)return deleteScheduleAt(hitS);
        if(sc.length>1)return 'More than one schedule item matches — please say the time or the full name.';
        return tm?`I couldn’t find a schedule item${rest?` “${rest}”`:''} at ${parseScheduleTime(tm[1])||tm[1]}.`:null;
      }
      const hitT=rest?findTaskIndex(rest):-1;
      const hitN=rest?findNoteIndex(rest):-1;
      const hits=[hitS>=0,hitT>=0,hitN>=0].filter(Boolean).length;
      if(hits===1){
        if(hitS>=0)return deleteScheduleAt(hitS);
        if(hitT>=0)return deleteTaskAt(hitT);
        const old=quickNotes[hitN].title;quickNotes.splice(hitN,1);syncDashboardUI(false,false,true);showToast('Note deleted');return `Deleted note “${old}”.`;
      }
      if(hits>1)return `“${rest}” matches more than one panel — say “delete task …”, “delete schedule …” or “delete note …”.`;
    }
    return null;
  }
  const _executePanelIntent=executePanelIntent;
  executePanelIntent=function(command){
    const r=_executePanelIntent(command);
    if(r!==null)return r;
    return extraPanelIntent(normalizePanelCommand(command));
  };

  // 4 ── AI -> dashboard bridge
  function stateBlock(){
    schedule.sort((a,b)=>timeValue(a.time)-timeValue(b.time));
    const T=tasks.map((t,i)=>`${i+1}. ${t.text} [${t.done?'DONE':'UNDONE'}]`).join('\n')||'(none)';
    const S=schedule.map((s,i)=>`${i+1}. ${s.time} — ${s.text}`).join('\n')||'(none)';
    const N=quickNotes.map((n,i)=>`${i+1}. title: ${n.title} | body: ${String(n.body||'').replace(/\n/g,' ⏎ ')}`).join('\n')||'(none)';
    return `TASKS:\n${T}\n\nSCHEDULE:\n${S}\n\nNOTES:\n${N}`;
  }
  const _systemPrompt=systemPrompt;
  systemPrompt=function(){
    return _systemPrompt()+`

DASHBOARD CONTROL — IMPORTANT.
You CAN really change the user's Tasks, Schedule and Quick Notes panels, but ONLY by appending an action block as the very last line of your reply. Never say you added, changed, deleted, completed or scheduled anything unless you emit the matching action. If a request is ambiguous or the item cannot be found, ask a short question instead and emit nothing.
Format (single line, JSON array, nothing after it):
<<STARK_ACTIONS>>[{"op":"add_task","text":"Buy milk"}]<<END>>
Ops: add_task{text} · edit_task{index,text} · delete_task{index} · complete_task{index,done:true|false} · add_schedule{time:"hh:mm AM|PM",text} · edit_schedule{index,time?,text?} · delete_schedule{index} · add_note{title,body} · edit_note{index,title?,body?} · delete_note{index}.
"index" is the 1-based number in the lists below. Several ops may share one block. Write a short natural confirmation BEFORE the block and never mention the block itself. Read-only questions need no block. Times are ALWAYS 12-hour "h:mm AM/PM" (e.g. 6:30 PM). For notes: add_note needs a short title plus the text in body; to edit or append to a note send edit_note with the COMPLETE new body (keep every existing line, use \\n for line breaks, and treat the symbol ⏎ in the list below as a line break). Never put note content in the title.

CURRENT PANEL CONTENTS (numbered):
${stateBlock()}`;
  };

  function applyAiActions(reply){
    const re=/<{1,2}\s*STARK_ACTIONS\s*>{1,2}([\s\S]*?)(?:<{1,2}\s*\/?\s*END\s*>{1,2}|$)/i;
    const m=reply.match(re);
    let clean=reply.replace(re,'').replace(/```[a-z]*\s*```/gi,'').replace(/```\s*$/,'').trim();
    if(!m){
      // Honesty guard: the AI claimed a change but sent no action.
      if(/^\s*(?:done\b|i(?:'ve|\s+have)?\s+(?:added|deleted|removed|updated|changed|scheduled|marked|created|renamed|moved|completed))/i.test(clean)
         &&/\b(?:tasks?|schedule|calendar|notes?|appointment|event)\b/i.test(clean)){
        clean+='\n\n⚠ Nothing was actually changed in the panels. Try e.g. “add task buy milk”, “add gym at 6 PM to my schedule”, or “add note: …”.';
      }
      return clean;
    }
    let actions;
    try{
      const raw=m[1].trim().replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();
      actions=JSON.parse(raw);
    }catch(e){
      return (clean+'\n\n⚠ I couldn’t apply that change (unreadable action). Please rephrase.').trim();
    }
    if(!Array.isArray(actions))actions=[actions];
    schedule.sort((a,b)=>timeValue(a.time)-timeValue(b.time));
    const snap={task:tasks.slice(),sched:schedule.slice(),note:quickNotes.slice()};
    const pick=(arr,i)=>Number.isInteger(Number(i))?arr[Number(i)-1]:undefined;
    const drop=(arr,o)=>{const k=arr.indexOf(o);if(k>=0)arr.splice(k,1);};
    const touched={t:false,s:false,n:false}, fails=[];
    for(const a of actions){
      const op=String((a&&a.op)||'').toLowerCase();
      try{
        if(op==='add_task'){const t=String(a.text||'').trim();if(!t)throw 0;tasks.push({text:t,done:false});touched.t=true;}
        else if(op==='edit_task'){const o=pick(snap.task,a.index),t=String(a.text||'').trim();if(!o||!t)throw 0;o.text=t;touched.t=true;}
        else if(op==='delete_task'){const o=pick(snap.task,a.index);if(!o)throw 0;drop(tasks,o);touched.t=true;}
        else if(op==='complete_task'){const o=pick(snap.task,a.index);if(!o)throw 0;o.done=a.done!==false;touched.t=true;}
        else if(op==='add_schedule'){const tt=normalizeTime(String(a.time||'')),x=String(a.text||'').trim();if(!tt||!x)throw 0;schedule.push({time:tt,text:x});touched.s=true;}
        else if(op==='edit_schedule'){const o=pick(snap.sched,a.index);if(!o)throw 0;
          if(a.time){const tt=normalizeTime(String(a.time));if(!tt)throw 0;o.time=tt;}
          if(a.text&&String(a.text).trim())o.text=String(a.text).trim();touched.s=true;}
        else if(op==='delete_schedule'){const o=pick(snap.sched,a.index);if(!o)throw 0;drop(schedule,o);touched.s=true;}
        else if(op==='add_note'){const b=String(a.body||'').replace(/ ?⏎ ?/g,'\n'),ti=String(a.title||'').trim()||`Note ${quickNotes.length+1}`;quickNotes.push({title:ti,body:b});touched.n=true;}
        else if(op==='edit_note'){const o=pick(snap.note,a.index);if(!o)throw 0;
          if(a.title!==undefined)o.title=String(a.title);if(a.body!==undefined)o.body=String(a.body).replace(/ ?⏎ ?/g,'\n');touched.n=true;}
        else if(op==='delete_note'){const o=pick(snap.note,a.index);if(!o)throw 0;drop(quickNotes,o);touched.n=true;}
        else throw 0;
      }catch(_){fails.push(op||'unknown');}
    }
    syncDashboardUI(touched.t,touched.s,touched.n);
    if(touched.s)showSchedulePanel();
    if(touched.t||touched.s||touched.n)showToast('Panels updated');
    if(fails.length)clean+=`\n\n⚠ Couldn’t apply: ${fails.join(', ')} (item not found, or a detail such as AM/PM was missing).`;
    return clean||'Done.';
  }
  const _askOpenAI=askOpenAI;
  askOpenAI=async function(userText){
    const reply=await _askOpenAI(userText);
    return reply===null?null:applyAiActions(reply);
  };

  // Without an API key, don't pretend: say clearly that nothing changed.
  const _assistantReply=assistantReply;
  assistantReply=function(q){
    const s=String(q||'');
    if(/\b(?:add|create|delete|remove|change|edit|update|move|reschedule|cancel|complete|finish|mark|schedule|book)\b/i.test(s)
       &&(/\b(?:tasks?|to[- ]?dos?|schedule|calendar|notes?|appointment|event|meeting)\b/i.test(s)||/\d\s*[ap]\.?\s?m/i.test(s))){
      return 'I couldn’t parse that as a panel command, so nothing was changed. Try: “add task buy milk”, “add gym at 6 PM to my schedule”, “delete task 2”, “move gym to 7 PM”, “add note: groceries | eggs”.';
    }
    return _assistantReply(q);
  };

  if(typeof releaseMicrophone==='undefined')window.releaseMicrophone=function(){try{voiceRecognition&&voiceRecognition.abort();}catch(_){}};
})();

/* ======================================================================
   PATCH 2 — labelled forms, AM/PM always explicit, guided chat/voice flows
   ====================================================================== */
(function(){
  const TIME_RE=/(?:^|[^\d:])(\d{3,4}\s*(?:AM|PM)|\d{1,2}(?::\d{2})?\s*(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d)(?!\d)/i;
  const cap=t=>{t=String(t||'').trim();return t?t.charAt(0).toUpperCase()+t.slice(1):t;};
  const fmt=(h,m)=>`${h}:${String(m).padStart(2,'0')}`;

  /* ---------- A. Labelled pop-up form ---------- */
  const st=document.createElement('style');
  st.textContent=`
  #starkForm .fLabel{display:block;font-size:10px;letter-spacing:1.5px;color:var(--cyan);font-weight:700;margin-top:4px}
  #starkForm .fHint{font-size:10px;color:var(--muted);margin-top:3px}
  #starkForm textarea{width:100%;min-height:130px;padding:11px;margin:7px 0 14px;background:#02101c;color:#fff;border:1px solid var(--line);border-radius:9px;resize:vertical;font:inherit;outline:none}
  #starkForm .fRow{display:flex;gap:8px}#starkForm .fRow input{flex:1;min-width:0}#starkForm .fRow select{width:112px;flex:none}
  #starkForm .fErr{color:#ff8f8f;font-size:11px;min-height:15px;margin:-6px 0 8px}`;
  document.head.appendChild(st);

  function openForm(cfg){
    const old=document.getElementById('starkForm');if(old)old.remove();
    const wrap=document.createElement('div');wrap.className='modal show';wrap.id='starkForm';
    const fields=cfg.fields.map(f=>{
      const id='ff_'+f.id,ph=escapeHtml(f.placeholder||''),val=escapeHtml(f.value||'');
      let ctl;
      if(f.type==='textarea')ctl=`<textarea id="${id}" placeholder="${ph}">${val}</textarea>`;
      else if(f.type==='time12')ctl=`<div class="fRow"><input id="${id}" placeholder="${ph}" value="${val}" autocomplete="off"><select id="${id}_ap"><option value="AM"${f.ap!=='PM'?' selected':''}>AM</option><option value="PM"${f.ap==='PM'?' selected':''}>PM</option></select></div>`;
      else ctl=`<input id="${id}" placeholder="${ph}" value="${val}" autocomplete="off">`;
      return `<label class="fLabel" for="${id}">${f.label}</label>${f.hint?`<div class="fHint">${f.hint}</div>`:''}${ctl}`;
    }).join('');
    wrap.innerHTML=`<div class="modalBox"><h2>${cfg.title}</h2>${fields}<div class="fErr" id="ffErr"></div><div class="modalActions"><button type="button" data-x="cancel">Cancel</button><button type="button" data-x="ok">${cfg.submit||'Save'}</button></div></div>`;
    document.body.appendChild(wrap);
    const close=()=>wrap.remove();
    const submit=()=>{
      const vals={};let err=null;
      for(const f of cfg.fields){
        const el=wrap.querySelector('#ff_'+f.id);
        if(f.type==='time12'){
          const raw=el.value.trim(),ap=wrap.querySelector('#ff_'+f.id+'_ap').value;
          const composed=/[ap]\.?\s?m\b/i.test(raw)?raw:(ap?`${raw} ${ap}`:raw);
          const t=normalizeTime(composed);
          if(!t&&!err)err=(!ap&&/^\d{1,2}(?::\d{2})?$/.test(raw))?'Please choose AM or PM for the time.':'Please enter a valid time, e.g. 7:30 and choose AM or PM.';
          vals[f.id]=t;
        }else vals[f.id]=el.value;
      }
      if(!err)err=cfg.onSubmit(vals);
      if(err){wrap.querySelector('#ffErr').textContent=err;return;}
      close();
    };
    wrap.addEventListener('click',e=>{const x=e.target.dataset&&e.target.dataset.x;if(x==='cancel')close();if(x==='ok')submit();});
    wrap.addEventListener('keydown',e=>{
      if(e.key==='Escape')close();
      if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();submit();}
    });
    cfg.fields.filter(f=>f.type==='time12').forEach(f=>{
      const inp=wrap.querySelector('#ff_'+f.id),sel=wrap.querySelector('#ff_'+f.id+'_ap');
      inp.addEventListener('input',()=>{const m=inp.value.match(/([ap])\.?\s?m\.?\s*$/i);if(m)sel.value=m[1].toUpperCase()+'M';});
    });
    const first=wrap.querySelector('input,textarea');if(first)first.focus();
  }

  addSchedule=function(){
    openForm({title:'Add schedule item',submit:'Add',fields:[
      {id:'text',label:'ACTIVITY',placeholder:'e.g. Team meeting'},
      {id:'time',label:'TIME',type:'time12',placeholder:'e.g. 7:30 AM',hint:'Type the time, then pick AM or PM'}],
      onSubmit:v=>{
        if(!v.text.trim())return 'Please enter the activity.';
        const r=addScheduleItem(v.text.trim(),v.time);
        return /^Please/.test(r||'')?r:null;
      }});
  };
  editSchedule=function(i){
    const it=schedule[i];if(!it)return;
    const m=String(it.time).match(/^(\d{1,2}:\d{2}) (AM|PM)$/);
    openForm({title:'Edit schedule item',submit:'Save',fields:[
      {id:'text',label:'ACTIVITY',value:it.text},
      {id:'time',label:'TIME',type:'time12',value:m?m[1]:it.time,ap:m?m[2]:'',hint:'Type the time, then pick AM or PM'}],
      onSubmit:v=>{
        if(!v.text.trim())return 'Please enter the activity.';
        const r=updateScheduleAt(i,v.text.trim(),v.time);
        return /^Please/.test(r||'')?r:null;
      }});
  };
  addNote=function(){
    openForm({title:'New note',submit:'Save note',fields:[
      {id:'title',label:'NOTE TITLE',placeholder:'e.g. Groceries'},
      {id:'body',label:'NOTE CONTENT',type:'textarea',placeholder:'Write the content of the note…'}],
      onSubmit:v=>{
        const title=v.title.trim();
        if(!title)return 'Please enter a note title.';
        quickNotes.push({title,body:v.body});
        syncDashboardUI(false,false,true);showToast('Note added');
        return null;
      }});
  };

  /* ---------- B. Guided chat / voice flows (ask for what is missing) ---------- */
  let pending=null;
  const cancelRe=/^(?:cancel|never\s*mind|stop|forget it|abort|no thanks)[.!]?$/i;
  const skipTitleRe=/^(?:skip|untitled|none|no title|auto|automatic)[.!]?$/i;
  const skipBodyRe=/^(?:skip|empty|none|no content|nothing|leave it empty)[.!]?$/i;

  function beginNote(o){
    pending={type:'note',title:o.title,body:o.body,t:Date.now()};
    if(o.title===undefined&&o.body===undefined){pending.step='title';return 'Sure. What should the TITLE of the note be?';}
    if(o.title!==undefined){pending.step='content';return `Title: “${o.title}”. Now, what should the CONTENT of the note be? (say “skip” to leave it empty)`;}
    pending.step='title';return 'Got the content. What should the TITLE of this note be? (say “skip” for an automatic title)';
  }
  function finishNote(){
    const p=pending;pending=null;
    const title=(p.title||'').trim()||`Note ${quickNotes.length+1}`;
    quickNotes.push({title,body:p.body||''});
    syncDashboardUI(false,false,true);showToast('Note added');
    return `Saved note “${title}”${p.body?' with its content.':' with empty content.'}`;
  }
  function askTime(text){pending={type:'sched',step:'time',text,t:Date.now()};return `What time should “${text}” be? Please include AM or PM.`;}
  function askAmPm(text,h,min){pending={type:'sched',step:'ampm',text,h,min,t:Date.now()};return `Is that ${fmt(h,min)} AM or ${fmt(h,min)} PM?`;}

  function cleanActivity(q,remove){
    let a=q;if(remove)a=a.replace(remove,' ');
    a=a.replace(/^(?:add|create|make|put|schedule|book|set\s*up|set|plan|insert)\b/i,' ')
       .replace(/\b(?:(?:to|in|into|on|onto)\s+)?(?:my|the)\s+(?:today'?s?\s+)?(?:schedule|calendar|agenda)\b/gi,' ')
       .replace(/\b(?:to|in|into|on|onto)\s+(?:today'?s?\s+)?(?:schedule|calendar|agenda)\b/gi,' ')
       .replace(/\b(?:for\s+)?today\b/gi,' ').replace(/\s+/g,' ').trim();
    a=a.replace(/^(?:(?:a|an|the|new)\s+)*(?:(?:schedule\s+)?(?:item|event|appointment|entry|reminder)\s+(?:called|named|titled|for|to)\s+)?/i,'')
       .replace(/^(?:called|named|titled|for|to|at|by|:|-)\s*/i,'')
       .replace(/\s*(?:at|for|by|around|@|,)\s*$/i,'').trim();
    return cap(a);
  }

  function startFlow(q){
    if(!q)return null;
    const hasTask=/\b(?:tasks?|to[- ]?dos?)\b/i.test(q);
    const hasNote=/\bnotes?\b/i.test(q);
    const hasSched=/\b(?:schedule|calendar|agenda)\b/i.test(q);
    let m;
    // ---- notes: ask for the missing TITLE / CONTENT
    if(!/[|\n]/.test(q)&&!/\b(?:title|content|body|text)\s*:/i.test(q)){
      if(/^(?:add|create|make|new|start|open|take|write)\s+(?:(?:a|an|new|quick)\s+)*notes?$/i.test(q))return beginNote({});
      m=q.match(/^(?:add|create|make|take|write)\s+(?:(?:a|an|new|quick)\s+)*notes?\s+(?:called|named|titled|with\s+(?:the\s+)?title)\s+(.+)$/i);
      if(m)return beginNote({title:m[1].trim()});
      m=q.match(/^(?:add|create|make|take|write)\s+(?:(?:a|an|new|quick)\s+)*notes?\s+(?!\d)(.+)$/i);
      if(m){
        const c=m[1].trim();
        const tc=c.match(/^([^:]{1,60}?):\s*(.+)$/);                 // "groceries: milk, eggs"
        if(tc)return(pending=null,quickNotes.push({title:cap(tc[1].trim()),body:tc[2].trim()}),syncDashboardUI(false,false,true),showToast('Note added'),`Saved note “${cap(tc[1].trim())}”.`);
        return beginNote({title:c});
      }
      m=q.match(/^(?:note(?:\s+down)?|remember(?:\s+that)?)\s+(?!\d)(.+)$/i);
      if(m)return beginNote({body:m[1].trim()});
    }
    // ---- schedule: ask for a missing AM/PM or a missing time
    const addVerb=/^(?:add|create|make|put|schedule|book|set\s*up|set|plan|insert)\b/i;
    if(!hasTask&&!hasNote&&addVerb.test(q)&&(hasSched||/^(?:schedule|book)\b/i.test(q))){
      const full=q.match(TIME_RE);
      if(full){
        if(/[ap]\.?\s?m/i.test(full[1]))return null;                  // complete: existing code handles it
        const mm=full[1].match(/^(\d{1,2}):(\d{2})$/);
        if(mm&&Number(mm[1])>=1&&Number(mm[1])<=12){
          const act=cleanActivity(q,new RegExp('\\b(?:at|for|by|@|around)?\\s*'+full[1].replace(':','\\:')));
          return act?askAmPm(act,Number(mm[1]),Number(mm[2])):null;
        }
        return null;                                                  // 13:00-23:59 / 0:xx -> unambiguous
      }
      const bare=q.match(/\b(?:at|for|by|@|around)\s*(\d{1,2})(?!\d)(?!\s*:)/i);
      if(bare){
        const h=Number(bare[1]);
        const act=cleanActivity(q,bare[0]);
        if(h>=1&&h<=12)return act?askAmPm(act,h,0):null;
        if(h>=13&&h<=23&&act)return addScheduleItem(act,`${h}:00`);
      }
      const act=cleanActivity(q);
      if(act)return askTime(act);
      pending={type:'sched',step:'text',t:Date.now()};
      return 'What should the schedule item be? (then I’ll ask for the time)';
    }
    return null;
  }

  function continuePending(raw){
    const p=pending;
    if(Date.now()-p.t>120000){pending=null;return null;}
    const txt=raw.trim().replace(/^[“"]+|[”"]+$/g,'');
    if(cancelRe.test(txt)){pending=null;return 'Okay, cancelled — nothing was added.';}
    p.t=Date.now();
    if(p.type==='note'){
      if(p.step==='title'){
        p.title=skipTitleRe.test(txt)?'':txt.replace(/[.!?]+$/,'').trim();
        if(p.body!==undefined)return finishNote();
        p.step='content';
        return `Title: “${p.title||'(automatic)'}”. Now, what should the CONTENT of the note be? (say “skip” to leave it empty)`;
      }
      p.body=skipBodyRe.test(txt)?'':raw.trim();
      return finishNote();
    }
    if(p.type==='sched'){
      if(p.step==='text'){return askTime(cap(txt));}
      if(p.step==='time'){
        const clean=normalizePanelCommand(txt).replace(/^(?:at|around|by)\s+/i,'').trim();
        const t=normalizeTime(clean);                                   // the WHOLE answer must be a time
        if(t){pending=null;return addScheduleItem(p.text,t);}
        const b=clean.match(/^(\d{1,2})(?::(\d{2}))?$/);
        if(b&&Number(b[1])>=1&&Number(b[1])<=12)return askAmPm(p.text,Number(b[1]),Number(b[2]||0));
        if(/^(?:add|create|make|put|schedule|book|delete|remove|show|list|what|change|edit|update|move|mark|complete|remember|note)\b/i.test(clean)){pending=null;return null;} // a new command
        if(clean.split(/\s+/).length<=4)return 'I couldn’t read that time. Please say it like 7:30 PM.';
        pending=null;return null;
      }
      if(p.step==='ampm'){
        const am=/\b(?:a\.?\s?m\.?|morning)\b/i.test(txt),pm=/\b(?:p\.?\s?m\.?|afternoon|evening|night|tonight)\b/i.test(txt);
        if(am!==pm){pending=null;return addScheduleItem(p.text,`${fmt(p.h,p.min)} ${am?'AM':'PM'}`);}
        if(txt.split(/\s+/).length<=2)return 'Please answer AM or PM.';
        pending=null;return null;
      }
    }
    pending=null;return null;
  }

  const _controlDashboard=controlDashboard;
  controlDashboard=function(command,source){
    if(pending){const r=continuePending(String(command||''));if(r!==null)return r;}
    const flow=startFlow(normalizePanelCommand(command));
    if(flow!==null)return flow;
    return _controlDashboard(command,source);
  };

  /* ---------- C. Tell the AI the same rules ---------- */
  const _sp=systemPrompt;
  systemPrompt=function(){
    return _sp()+`

EXTRA RULES: (1) A note needs BOTH a title and content. If the user gave only one, ask for the missing one ("What should the title be?" / "What should the content be?") instead of guessing or emitting add_note. (2) Every schedule time needs AM or PM. If the user did not say it, ask "AM or PM?" instead of guessing or emitting add_schedule. (3) Always write times with AM/PM (e.g. 6:30 PM) in your replies, never 24-hour time.`;
  };
})();

// Final synchronization: keep all three visible panels aligned with their live AI/voice state.
window.addEventListener('load',()=>setTimeout(()=>{refreshPanelUI();refreshScheduleInterface();
  // Final visible-interface safety pass: no schedule row is allowed to display a 24-hour time.
  const table=document.getElementById('schedule');
  if(table) table.querySelectorAll('.timeCell').forEach(cell=>{
    const n=normalizeTime(cell.textContent||'');
    if(n)cell.textContent=n;
  });
},0));


/* ======================================================================
   VOICE TOGGLE (mic button next to the type bar) + ONE-TIME MIC PERMISSION
   ====================================================================== */
let micPermissionOK=false;
let micHeld=false;
/* ONE shared microphone stream for Voice ID, enrolment and voice mode.
   The browser is asked at most once; the stream is reused for the next attempts and closed shortly after the last
   one (a few minutes would keep the recording light on, so it is only held longer when the page is opened as a file,
   where the browser would otherwise ask again for every single try). */
const STARK_MIC={stream:null,refs:0,timer:0,pending:null};
function starkMicAcquire(){
  clearTimeout(STARK_MIC.timer);
  const live=STARK_MIC.stream&&STARK_MIC.stream.getAudioTracks().some(t=>t.readyState==='live');
  if(live){STARK_MIC.refs++;return Promise.resolve(STARK_MIC.stream);}
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia))return Promise.reject(new Error('This browser cannot use the microphone. Open STARK in Chrome or Edge.'));
  if(!STARK_MIC.pending){
    STARK_MIC.pending=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})
      .then(st=>{STARK_MIC.stream=st;micPermissionOK=true;return st;})
      .finally(()=>{STARK_MIC.pending=null;});
  }
  return STARK_MIC.pending.then(st=>{STARK_MIC.refs++;return st;});
}
function starkMicRelease(holdMs){
  STARK_MIC.refs=Math.max(0,STARK_MIC.refs-1);
  if(STARK_MIC.refs>0)return;
  clearTimeout(STARK_MIC.timer);
  const hold=holdMs!=null?holdMs:(location.protocol==='file:'?90000:3000);
  STARK_MIC.timer=setTimeout(()=>{
    if(STARK_MIC.refs===0&&STARK_MIC.stream){try{STARK_MIC.stream.getTracks().forEach(t=>t.stop());}catch(_){}STARK_MIC.stream=null;}
  },hold);
}
function releaseMicStream(){if(micHeld){micHeld=false;starkMicRelease();}}
async function ensureMicPermission(){
  if(micPermissionOK)return true;
  // 1) Already granted earlier (Chrome remembers this on https:// and localhost)? Never ask again.
  try{
    if(navigator.permissions&&navigator.permissions.query){
      const st=await navigator.permissions.query({name:'microphone'});
      if(st.state==='granted'){micPermissionOK=true;return true;}
      if(st.state==='denied'){
        showToast(window.permHelp?permHelp('microphone'):'Microphone is blocked. Allow it in the site settings and try again.');
        return false;
      }
    }
  }catch(_){}
  // 2) Ask exactly once, then keep that grant for the whole session.
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia))return true;
  try{
    await starkMicAcquire();micHeld=true;   // held while voice mode is ON, so the browser doesn't re-ask on every restart
    if(location.protocol==='file:'&&!STORE.getItem('starkMicTipShown')){
      try{STORE.setItem('starkMicTipShown','1')}catch(_){}
      showToast('Tip: opened as a file, the browser asks for the microphone on every visit. Use the STARK desktop app, the extension, or host the folder on https so it asks only once.');
    }
    return true;
  }catch(err){
    showToast(window.permHelp?permHelp('microphone'):'Microphone permission was denied.');
    return false;
  }
}
function toggleVoice(){
  if(voiceModeActive){
    try{speechSynthesis.cancel()}catch(_){}
    stopVoice();
  }else{
    startVoice();   // password gate wrapper applies here too
  }
}

/* ======================================================================
   OPEN APPS / WEBSITES BY VOICE OR CHAT
   No API keys are needed: apps are opened through their normal web URLs
   (or desktop deep-links such as spotify:, whatsapp:, ms-settings:).
   ====================================================================== */
const STARK_APPS={
  youtube:{n:'YouTube',web:'https://www.youtube.com',alias:['youtube','you tube']},
  google:{n:'Google',web:'https://www.google.com',alias:['google','google search']},
  gmail:{n:'Gmail',web:'https://mail.google.com',alias:['gmail','google mail','mail','email','e-mail','my mail','my email']},
  maps:{n:'Google Maps',web:'https://www.google.com/maps',alias:['maps','google maps','map']},
  drive:{n:'Google Drive',web:'https://drive.google.com',alias:['drive','google drive']},
  docs:{n:'Google Docs',web:'https://docs.google.com/document/u/0/',alias:['docs','google docs']},
  sheets:{n:'Google Sheets',web:'https://docs.google.com/spreadsheets/u/0/',alias:['sheets','google sheets','spreadsheet']},
  slides:{n:'Google Slides',web:'https://docs.google.com/presentation/u/0/',alias:['slides','google slides']},
  calendar:{n:'Google Calendar',web:'https://calendar.google.com',alias:['google calendar','calendar app','my calendar']},
  meet:{n:'Google Meet',web:'https://meet.google.com',alias:['meet','google meet']},
  photos:{n:'Google Photos',web:'https://photos.google.com',alias:['google photos','photos']},
  translate:{n:'Google Translate',web:'https://translate.google.com',alias:['translate','google translate','translator']},
  whatsapp:{n:'WhatsApp',web:'https://web.whatsapp.com',native:'whatsapp://',alias:['whatsapp','whats app','watsapp']},
  instagram:{n:'Instagram',web:'https://www.instagram.com',alias:['instagram','insta']},
  facebook:{n:'Facebook',web:'https://www.facebook.com',alias:['facebook','fb']},
  twitter:{n:'X (Twitter)',web:'https://x.com',alias:['twitter','x','x.com']},
  linkedin:{n:'LinkedIn',web:'https://www.linkedin.com',alias:['linkedin','linked in']},
  reddit:{n:'Reddit',web:'https://www.reddit.com',alias:['reddit']},
  github:{n:'GitHub',web:'https://github.com',alias:['github','git hub']},
  chatgpt:{n:'ChatGPT',web:'https://chatgpt.com',alias:['chatgpt','chat gpt']},
  claude:{n:'Claude',web:'https://claude.ai',alias:['claude']},
  netflix:{n:'Netflix',web:'https://www.netflix.com',alias:['netflix']},
  primevideo:{n:'Prime Video',web:'https://www.primevideo.com',alias:['prime video','amazon prime','prime']},
  spotify:{n:'Spotify',web:'https://open.spotify.com',native:'spotify:',alias:['spotify']},
  amazon:{n:'Amazon',web:'https://www.amazon.com',alias:['amazon']},
  wikipedia:{n:'Wikipedia',web:'https://www.wikipedia.org',alias:['wikipedia','wiki']},
  telegram:{n:'Telegram',web:'https://web.telegram.org',native:'tg://',alias:['telegram']},
  discord:{n:'Discord',web:'https://discord.com/app',native:'discord://',alias:['discord']},
  slack:{n:'Slack',web:'https://app.slack.com',native:'slack://',alias:['slack']},
  zoom:{n:'Zoom',web:'https://zoom.us/join',native:'zoommtg://',alias:['zoom']},
  teams:{n:'Microsoft Teams',web:'https://teams.microsoft.com',native:'msteams:',alias:['teams','microsoft teams','ms teams']},
  outlook:{n:'Outlook',web:'https://outlook.live.com',alias:['outlook']},
  word:{n:'Word',web:'https://www.office.com/launch/word',alias:['word','microsoft word','ms word']},
  excel:{n:'Excel',web:'https://www.office.com/launch/excel',alias:['excel','microsoft excel','ms excel']},
  powerpoint:{n:'PowerPoint',web:'https://www.office.com/launch/powerpoint',alias:['powerpoint','power point','ms powerpoint']},
  vscode:{n:'VS Code',web:'https://vscode.dev',native:'vscode://',alias:['vs code','vscode','visual studio code']},
  // Desktop-only Windows apps (work when installed / on Windows)
  calculator:{n:'Calculator',native:'calculator:',web:'https://www.google.com/search?q=calculator',alias:['calculator','calc']},
  settingsapp:{n:'Windows Settings',native:'ms-settings:',alias:['windows settings','system settings','pc settings']},
  camera:{n:'Camera',native:'microsoft.windows.camera:',alias:['camera']},
  clock:{n:'Clock',native:'ms-clock:',alias:['clock app','alarms','alarm clock']},
  store:{n:'Microsoft Store',native:'ms-windows-store:',alias:['microsoft store','windows store','app store']}
};
// Things inside STARK itself — handled by the left-panel navigation instead of the browser.
const STARK_INTERNAL={tasks:'Tasks',task:'Tasks',schedule:'Schedule',notes:'Notes',note:'Notes',settings:'Settings',chat:'Home',home:'Home','web search':'Live Search','live search':'Live Search','system status':'System Status','status':'System Status',calculator:'Calculator',calc:'Calculator','scientific calculator':'Calculator','home screen':'Home'};

const STARK_SEARCH_SITES={
  youtube:q=>'https://www.youtube.com/results?search_query='+encodeURIComponent(q),
  google:q=>'https://www.google.com/search?q='+encodeURIComponent(q),
  maps:q=>'https://www.google.com/maps/search/'+encodeURIComponent(q),
  'google maps':q=>'https://www.google.com/maps/search/'+encodeURIComponent(q),
  amazon:q=>'https://www.amazon.com/s?k='+encodeURIComponent(q),
  wikipedia:q=>'https://en.wikipedia.org/w/index.php?search='+encodeURIComponent(q),
  spotify:q=>'https://open.spotify.com/search/'+encodeURIComponent(q),
  github:q=>'https://github.com/search?q='+encodeURIComponent(q)
};

function starkLaunch(url,label,isNative){
  if(!isNative&&typeof starkIsOnline==='function'&&!starkIsOnline()){setTimeout(()=>addMsg('You’re offline, so '+label+' can’t be opened right now.'),30);return;}
  let opened=false;
  if(isNative){
    // Desktop deep-link: the browser may show its own "Open app?" prompt (tick "Always allow").
    try{const a=document.createElement('a');a.href=url;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();opened=true;}catch(_){}
    setTimeout(()=>starkLinkBubble(url,label,'If '+label+' did not open, click here: '),30);
  }else{
    let w=null;
    try{w=window.open(url,'_blank');}catch(_){}
    if(w){try{w.opener=null}catch(_){}opened=true;}
    else if(/Electron/i.test(navigator.userAgent))opened=true;
  }
  // Voice commands are not "clicks", so a browser can block the pop-up. Always leave a clickable link as a fallback.
  if(!isNative&&!opened){
    setTimeout(()=>starkLinkBubble(url,label,'Your browser blocked the pop-up. Click to open '+label+': '),30);
    showToast('Allow pop-ups for this page so STARK can open apps by voice');
  }
}
function starkLinkBubble(url,label,prefix){
  const d=document.createElement('div');
  d.className='msg ai';
  d.style.whiteSpace='pre-wrap';
  d.appendChild(document.createTextNode(prefix||''));
  const a=document.createElement('a');
  a.className='appLink';a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open '+label;
  d.appendChild(a);
  $('#messages').appendChild(d);
  $('#messages').scrollTop=$('#messages').scrollHeight;
}

function starkFindApp(raw){
  const t=String(raw||'').toLowerCase().replace(/[.!?,]+$/,'').replace(/^(?:the|my)\s+/,'').replace(/\s+(?:app|application|website|site|page)$/,'').trim();
  if(!t)return null;
  for(const [id,a] of Object.entries(STARK_APPS)){
    if(a.alias.includes(t))return {id,app:a};
  }
  return null;
}

// Returns a reply string if the sentence was an "open …" style command, otherwise null.
function openAppCommand(text){
  const raw=String(text||'').trim();
  if(!raw)return null;
  const q=raw.toLowerCase().replace(/[.!?]+$/,'').replace(/^(?:hey |ok |okay )?(?:stark|jarvis)[,\s]+/,'').replace(/^(?:please|can you|could you|will you)\s+/,'').replace(/\s+please$/,'').trim();

  // "search <thing> on youtube / google / maps / amazon …"  and  "play <thing> on youtube / spotify"
  let m=q.match(/^(?:search|find|look up|look for|play|show me|watch|listen to)\s+(.+?)\s+(?:on|in|at|using)\s+(?:the\s+)?(youtube|google maps|google|maps|amazon|wikipedia|spotify|github)$/);
  if(m){
    const site=m[2],term=m[1].replace(/^(?:for|songs? |videos? )\s*/,'').trim();
    const build=STARK_SEARCH_SITES[site];
    if(build&&term){
      const label=(STARK_APPS[site==='google maps'?'maps':site]||{n:site}).n;
      starkLaunch(build(term),label+' search',false);
      return 'Searching '+label+' for '+term+'.';
    }
  }
  // "directions to X" / "navigate to X"
  m=q.match(/^(?:get\s+)?(?:directions?|navigate|route|take me)\s+to\s+(.+)$/);
  if(m){
    starkLaunch('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(m[1].trim()),'Google Maps',false);
    return 'Getting directions to '+m[1].trim()+' in Google Maps.';
  }

  m=q.match(/^(?:open|launch|start|run|go to|goto|take me to|show me|bring up|load)\s+(.+)$/);
  if(!m)return null;
  let target=m[1].trim();
  const wantsNative=/\b(?:desktop|native|installed)\s*(?:app|version)?$|\bapp$/.test(target)&&/\b(?:desktop|native|installed)\b/.test(target);
  target=target.replace(/\s+(?:on|in)\s+(?:my\s+)?(?:browser|chrome|web|the web)$/,'').replace(/\s+(?:desktop|native|installed)(?:\s+(?:app|version))?$/,'').trim();

  // STARK's own panels: let the normal navigation handle them
  const internalKey=target.replace(/^(?:the|my)\s+/,'').replace(/\s+(?:panel|section|tab|page|mode)$/,'');
  if(STARK_INTERNAL[internalKey]){
    const name=STARK_INTERNAL[internalKey];
    const navEl=[...document.querySelectorAll('.nav')].find(n=>n.dataset.nav===name);
    if(navEl){navEl.click();return 'Opening '+name+'.';}
  }

  // Known app
  const hit=starkFindApp(target);
  if(hit){
    const a=hit.app;
    if(a.native&&(!a.web||wantsNative)){
      starkLaunch(a.native,a.n,true);
      return 'Opening '+a.n+'.';
    }
    starkLaunch(a.web,a.n,false);
    return 'Opening '+a.n+'.';
  }

  // A web address / domain name:  "open example.com", "open github dot com"
  const domainText=target.replace(/\s+dot\s+/g,'.').replace(/\s+/g,'');
  if(/^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/i.test(domainText)){
    const url=/^https?:\/\//i.test(domainText)?domainText:'https://'+domainText;
    starkLaunch(url,domainText,false);
    return 'Opening '+domainText+'.';
  }

  // Unknown app name: don't guess a random site, search for it instead.
  if(target.split(/\s+/).length<=4){
    starkLaunch('https://www.google.com/search?q='+encodeURIComponent(target),'search for '+target,false);
    return 'I don’t have “'+target+'” saved as an app, so I’m searching Google for it.';
  }
  return null;
}

// Chat, Task mode and Voice all go through controlDashboard, so wrapping it here covers all three.
(function(){
  const _cd=controlDashboard;
  controlDashboard=function(command,source){
    const r=openAppCommand(command);
    if(r!==null)return r;
    return _cd.apply(this,arguments);
  };
})();

// Spoken mode switches: "live search mode", "chat mode", "tasks mode"
(function(){
  const _cd=controlDashboard;
  controlDashboard=function(command,source){
    const q=String(command||'').toLowerCase().replace(/[.!?]+$/,'').trim();
    const pick=name=>[...document.querySelectorAll('.nav')].find(n=>n.dataset.nav===name);
    if(/^(?:switch to |go to |turn on |enable )?(?:live search|web search|live|web)(?: mode)?(?: on)?$/.test(q)&&pick('Live Search')){pick('Live Search').click();return 'Live Search mode on.';}
    if(/^(?:switch to |go to |turn on |enable )?(?:chat|normal)(?: mode)$/.test(q)&&(pick('Chat')||pick('Home'))){(pick('Chat')||pick('Home')).click();return 'Chat mode on.';}
    if(/^(?:switch to |go to |turn on |enable |open |show )?(?:the )?(?:task|tasks)(?: mode| panel)?$/.test(q)&&pick('Tasks')){pick('Tasks').click();return 'Here are your tasks. Say “add” and the task, or type it in the command bar.';}
    return _cd.apply(this,arguments);
  };
})();


/* ======================================================================
   NETWORK STATE (Online / Offline option in SYSTEM STATUS)
   ====================================================================== */
function starkNetMode(){return STORE.getItem('starkNetMode')==='offline'?'offline':'auto';}
function starkIsOnline(){return navigator.onLine!==false&&window.__netProbeOK!==false&&starkNetMode()!=='offline';}
function setStarkNetMode(mode){
  try{STORE.setItem('starkNetMode',mode==='offline'?'offline':'auto');}catch(_){}
  starkRefreshNetUI();
  showToast(starkIsOnline()?'Online — Live Search and AI are available':(navigator.onLine===false?'No internet detected — working offline':'Offline mode — answering from saved data'));
}
function starkRefreshNetUI(){
  const on=starkIsOnline();
  const bOn=$('#netBtnOnline'),bOff=$('#netBtnOffline');
  if(bOn)bOn.classList.toggle('on',on);
  if(bOff)bOff.classList.toggle('on',!on);
  const core=$('#aiCoreState');
  if(core){core.textContent=on?'● ONLINE':'● OFFLINE · SAVED DATA';core.style.color=on?'#32e6a1':'#ffb04a';}
  const hint=$('#netHint');
  if(hint)hint.textContent=navigator.onLine===false?'No internet detected — working offline':(starkNetMode()==='offline'?'Offline mode forced — nothing is sent online':'Auto: online whenever a connection exists');
  const kc=$('#kbCount');if(kc){const n=kbLoad().length;kc.textContent='● '+n+' SAVED';}
}
window.addEventListener('online',()=>{starkRefreshNetUI();if(starkNetMode()==='auto')showToast('Back online');});
window.addEventListener('offline',()=>{starkRefreshNetUI();showToast('Connection lost — switched to saved data');});

/* ======================================================================
   LIVE SEARCH KNOWLEDGE BASE — everything Live Search finds is stored on
   this device, so those questions can be answered again with no internet.
   ====================================================================== */
const KB_KEY='starkLiveKB';
const KB_MAX_ENTRIES=400;
const KB_MAX_BYTES=2200000;
const KB_SYN={died:'die',dies:'die',dead:'die',death:'die',birth:'born',birthday:'born',invent:'discover',inventor:'discover',discovery:'discover',kilometer:'kilometre',liter:'litre',meter:'metre',kilometers:'kilometre',liters:'litre',meters:'metre',presidents:'president',ii:'2',man:'person',men:'person',woman:'woman',usa:'usa'};
const KB_STOP=new Set('a an the is are was were be been being am do does did of in on at to for from by with about into over as and or but if then than so that this these those it its i me my you your we our they their what whats which who whom when where why how can could would should will shall may might must tell give show please stark hey explain latest current news today now many much there become became becomes due'.split(' '));
function kbLoad(){try{const a=JSON.parse(STORE.getItem(KB_KEY)||'[]');return Array.isArray(a)?a:[];}catch(_){return [];}}
function kbStore(list){
  list=list.slice(-KB_MAX_ENTRIES);
  for(;;){
    try{
      const js=JSON.stringify(list);
      if(js.length>KB_MAX_BYTES&&list.length>1){list.shift();continue;}
      STORE.setItem(KB_KEY,js);return true;
    }catch(_){ if(list.length<=1)return false; list.shift(); }
  }
}
function kbTokens(text){
  const out=[];
  String(text||'').toLowerCase().normalize('NFKC').replace(/https?:\/\/\S+/g,' ').split(/[^\p{L}\p{M}\p{N}]+/u).forEach(w=>{
    if(!w)return;
    if(/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/.test(w)){            // Chinese / Japanese / Thai: no spaces -> 2-letter pieces
      if(w.length===1)out.push(w);else for(let i=0;i<w.length-1;i++)out.push(w.slice(i,i+2));
      return;
    }
    if(KB_STOP.has(w)||(w.length<=1&&!/\d/.test(w)))return;
    let t=w;
    if(/^[a-z]+$/.test(t)){if(t.length>4)t=t.replace(/(?:ing|ed|es|s)$/,'');if(t.length>7)t=t.slice(0,7);}   // same stem for both the question and the stored text
    if(KB_SYN[t])t=KB_SYN[t];
    out.push(t);
  });
  return out;
}
function kbSave(query,reply){
  query=String(query||'').trim();reply=String(reply||'').trim();
  if(!query||!reply)return;
  const key=kbTokens(query).sort().join(' ');
  let list=kbLoad().filter(e=>e.key!==key);
  list.push({id:Date.now().toString(36),q:query,key,reply:reply.slice(0,6000),t:Date.now()});
  kbStore(list);
  starkRefreshNetUI();
}
// Finds the saved answer that best covers the words in the question (IDF-weighted).
function kbFind(query){
  const list=kbLoad();if(!list.length)return null;
  const qt=[...new Set(kbTokens(query))];if(!qt.length)return null;
  const docs=list.map(e=>({e,qset:new Set(kbTokens(e.q)),tset:new Set(kbTokens(e.q+' '+e.reply))}));
  const N=docs.length;
  const idf=t=>{let df=0;docs.forEach(d=>{if(d.tset.has(t))df++;});return Math.log(1+(N+1)/(df+.5));};
  const total=qt.reduce((s,t)=>s+idf(t),0)||1;
  let best=null;
  docs.forEach(d=>{
    let hit=0;qt.forEach(t=>{if(d.tset.has(t))hit+=idf(t)*(d.qset.has(t)?1.25:1);});
    const cov=Math.min(1,hit/total);
    if(!best||cov>best.cov||(cov===best.cov&&d.e.t>best.e.t))best={e:d.e,cov};
  });
  return best&&best.cov>=0.55?best.e:null;
}
function kbFormatOffline(entry,connectionLost){
  const when=new Date(entry.t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  return (connectionLost?'The connection failed, so here is what I saved earlier.':'You’re offline, so this comes from data saved by Live Search.')
    +' (Saved '+when+' — it may be out of date.)\n\n'+entry.reply;
}
function kbClearAll(){
  starkAsk('Delete everything Live Search has saved on this device?',{danger:true,ok:'Delete all'}).then(yes=>{if(!yes)return;
  try{STORE.removeItem(KB_KEY);}catch(_){}
  starkRefreshNetUI();refreshSettingsInfo();showToast('Saved Live Search data cleared');
  });
}

// Live Search: every successful online search is saved; offline it is answered from the saved data.
(function(){
  const _askTavily=askTavily;
  askTavily=async function(q){
    if(!starkIsOnline()){
      const hit=kbFind(q);
      if(hit)return kbFormatOffline(hit);
      throw new Error('You are offline and nothing about that is saved yet. Ask it with Live Search while online and I will keep the answer for offline use.');
    }
    try{
      const r=await _askTavily(q);
      kbSave(q,r);                      // store the data live, while Live Search is on
      return r;
    }catch(err){
      if(/failed to fetch|network|load failed/i.test(String(err&&err.message))){
        const hit=kbFind(q);if(hit)return kbFormatOffline(hit,true);
      }
      throw err;
    }
  };

  // Normal chat: use the saved data when there is no connection.
  const _askOpenAI=askOpenAI;
  const NOTHING_SAVED='I’m offline and have nothing saved about that. Turn on Live Search while online and ask it once, and I’ll be able to answer it offline. Tasks, schedule and notes keep working offline.';
  async function viaGoogle(q,gk){
    const keep={};['starkProvider','starkApiKey','starkModel'].forEach(k=>keep[k]=STORE.getItem(k));
    STORE.setItem('starkProvider','gemini');STORE.setItem('starkApiKey',gk);STORE.setItem('starkModel','gemini-flash-latest');
    try{return await _askOpenAI(q);}
    finally{Object.entries(keep).forEach(([k,v])=>v===null?STORE.removeItem(k):STORE.setItem(k,v));}
  }
  askOpenAI=async function(q){
    if(!starkIsOnline()){const hit=kbFind(q);return hit?kbFormatOffline(hit):NOTHING_SAVED;}
    try{
      const gk=starkGoogleKey();
      if(gk){
        try{return await viaGoogle(q,gk);}
        catch(e){ if(/failed to fetch|network|load failed/i.test(String(e&&e.message)))throw e; /* otherwise fall back to the built-in model */ }
      }
      return await _askOpenAI(q);
    }catch(err){
      if(/failed to fetch|network request failed|load failed/i.test(String(err&&err.message))){
        const hit=kbFind(q);if(hit)return kbFormatOffline(hit,true);
      }
      throw err;
    }
  };
})();

/* ======================================================================
   GOOGLE (GEMINI) KEY — permanent slot. Paste your key into STARK_GOOGLE_KEY
   at the top of the script (or in Settings) and it is used on every load.
   ====================================================================== */
function starkGoogleKey(){return String(STARK_GOOGLE_KEY||STORE.getItem('starkGoogleKey')||'').trim();}

/* ======================================================================
   VOICE-PRINT (speaker) RECOGNITION — checks WHO is speaking, not just the words
   ====================================================================== */
const VP_KEY='starkVoiceprint';
const VP_BANDS=24,VP_MFCC=12,VP_SAMPLES=6;
const VP_LEVELS={strict:1.5,normal:2.0,relaxed:2.8};
const VP_PHRASE=/\b(?:hey|hay|hi)[\s,.-]*(?:stark|starc|starke|starks|start|star|sark)\b/i;
function vpLoad(u){try{const raw=u?REAL_LS.getItem(userKey(u,VP_KEY)):STORE.getItem(VP_KEY);const v=JSON.parse(raw||'null');return v&&Array.isArray(v.mu)&&Array.isArray(v.sigma)?v:null;}catch(_){return null;}}
function vpThreshold(){return VP_LEVELS[STORE.getItem('starkVoiceStrict')||'normal']||VP_LEVELS.normal;}

function vpBuildFilters(sr,fftSize){
  const hz=sr/fftSize,bins=fftSize/2,fmin=100,fmax=Math.min(4000,sr/2-1);
  const mel=f=>2595*Math.log10(1+f/700),inv=m=>700*(Math.pow(10,m/2595)-1);
  const m0=mel(fmin),m1=mel(fmax),edges=[];
  for(let i=0;i<VP_BANDS+2;i++)edges.push(inv(m0+(m1-m0)*i/(VP_BANDS+1))/hz);
  const filters=[];
  for(let b=0;b<VP_BANDS;b++){
    const lo=edges[b],mid=edges[b+1],hi=edges[b+2],start=Math.max(0,Math.floor(lo)),end=Math.min(bins-1,Math.ceil(hi)),w=[];
    for(let k=start;k<=end;k++)w.push(k<mid?Math.max(0,(k-lo)/(mid-lo||1)):Math.max(0,(hi-k)/(hi-mid||1)));
    filters.push({start,w});
  }
  return filters;
}
function vpFrameFeatures(spectrumDb,filters){
  const logE=filters.map(f=>{let s=0;for(let i=0;i<f.w.length;i++){s+=f.w[i]*Math.pow(10,(spectrumDb[f.start+i]||-120)/10);}return Math.log(s+1e-12);});
  const c=[];
  for(let k=1;k<=VP_MFCC;k++){let s=0;for(let n=0;n<VP_BANDS;n++)s+=logE[n]*Math.cos(Math.PI*k*(n+.5)/VP_BANDS);c.push(s/VP_BANDS);}
  return c;
}
function vpPitch(t,sr){
  const minLag=Math.floor(sr/400),maxLag=Math.min(Math.floor(sr/70),t.length>>1);
  let e0=0;for(let i=0;i<t.length-maxLag;i++)e0+=t[i]*t[i];
  if(e0<=0)return 0;
  let bestLag=0,best=0;
  for(let lag=minLag;lag<=maxLag;lag++){
    let s=0;for(let i=0;i<t.length-maxLag;i++)s+=t[i]*t[i+lag];
    if(s>best){best=s;bestLag=lag;}
  }
  return best/e0>0.45&&bestLag?sr/bestLag:0;
}
function vpSummarise(frames,pitches){
  if(frames.length<8)return null;
  const d=VP_MFCC,mean=new Array(d).fill(0),sd=new Array(d).fill(0);
  frames.forEach(f=>f.forEach((v,i)=>mean[i]+=v/frames.length));
  frames.forEach(f=>f.forEach((v,i)=>sd[i]+=Math.pow(v-mean[i],2)/frames.length));
  const lp=pitches.filter(p=>p>0).map(Math.log);
  let pm=0,ps=0;
  if(lp.length>=4){pm=lp.reduce((a,b)=>a+b,0)/lp.length;ps=Math.sqrt(lp.reduce((a,b)=>a+Math.pow(b-pm,2),0)/lp.length);}
  return mean.concat(sd.map(Math.sqrt),[pm,ps]);
}
function vpDistance(x,vp){
  let s=0;
  for(let i=0;i<x.length;i++){
    const scale=Math.sqrt(Math.pow(vp.sigma[i],2)+Math.pow(0.10*(Math.abs(vp.mu[i])+0.3),2));
    s+=Math.pow((x[i]-vp.mu[i])/scale,2);
  }
  return Math.sqrt(s/x.length);
}
function vpBuildProfile(samples){
  const n=samples.length,d=samples[0].length,mu=new Array(d).fill(0),sigma=new Array(d).fill(0);
  samples.forEach(v=>v.forEach((x,i)=>mu[i]+=x/n));
  samples.forEach(v=>v.forEach((x,i)=>sigma[i]+=Math.pow(x-mu[i],2)/n));
  return {v:1,n,t:Date.now(),mu,sigma:sigma.map(Math.sqrt)};
}

// One AudioContext for the whole app: phones only let it start inside a tap, so it is created (and resumed) the moment
// the person taps the Voice ID button, and reused for every later recording and cue sound.
let VP_CTX=null;
function vpPrimeAudio(){
  try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
    if(!VP_CTX||VP_CTX.state==='closed')VP_CTX=new AC();
    if(VP_CTX.state==='suspended'){const p=VP_CTX.resume();if(p&&p.catch)p.catch(()=>{});}
  }catch(_){}
  return VP_CTX;
}
function vpIsTouch(){return document.documentElement.dataset.input==='touch'||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);}
// Listens on the shared mic, collects voiced frames until stop() is called, then returns the voice vector (or null).
async function vpStartCapture(){
  const stream=await starkMicAcquire();
  try{
    const ctx=vpPrimeAudio();if(!ctx)throw new Error('This browser cannot analyse audio.');
    if(ctx.state==='suspended')await ctx.resume();
    const src=ctx.createMediaStreamSource(stream),an=ctx.createAnalyser();
    an.fftSize=2048;an.smoothingTimeConstant=0;src.connect(an);
    const sr=ctx.sampleRate,filters=vpBuildFilters(sr,an.fftSize);
    const spec=new Float32Array(an.frequencyBinCount),td=new Float32Array(an.fftSize);
    let frames=[],pitches=[],floor=1,lastVoiced=0,done=false;
    const timer=setInterval(()=>{
      an.getFloatTimeDomainData(td);
      let e=0;for(let i=0;i<td.length;i++)e+=td[i]*td[i];
      const rms=Math.sqrt(e/td.length);
      floor=Math.min(floor,Math.max(rms,0.0005));
      if(rms>Math.max(0.012,floor*3)){
        an.getFloatFrequencyData(spec);
        frames.push(vpFrameFeatures(spec,filters));
        pitches.push(vpPitch(td,sr));
        lastVoiced=Date.now();
      }
    },30);
    const end=()=>{if(done)return false;done=true;clearInterval(timer);try{src.disconnect();}catch(_){}starkMicRelease(vpIsTouch()?0:null);return true;};
    return {
      stop(){const had=!done;end();return had?vpSummarise(frames,pitches):null;},
      cancel(){end();},
      reset(){frames=[];pitches=[];lastVoiced=0;},      // forget what was heard before the “speak now” cue
      voicedFrames:()=>frames.length,
      lastVoiced:()=>lastVoiced
    };
  }catch(err){starkMicRelease(0);throw err;}
}
// Short soft cue so the person knows exactly when to speak (played BEFORE capturing, so it is never recorded).
function vpCue(){
  return new Promise(res=>{
    try{
      const c=vpPrimeAudio();if(!c){res();return;}
      const o=c.createOscillator(),g=c.createGain();
      o.type='sine';o.frequency.value=880;g.gain.value=0.04;o.connect(g);g.connect(c.destination);o.start();
      setTimeout(()=>{try{o.stop();o.disconnect();g.disconnect();}catch(_){}setTimeout(res,160);},130);
    }catch(_){res();}
  });
}
// Waits until a phrase has been spoken AND the speaker has stopped for tailMs (or maxMs runs out).
async function vpWaitForUtterance(cap,maxMs,tailMs,minFrames){
  const t0=Date.now();
  while(Date.now()-t0<maxMs){
    await vpSleep(70);
    if(cap.voicedFrames()>=minFrames&&Date.now()-cap.lastVoiced()>tailMs)return true;
  }
  return cap.voicedFrames()>=minFrames;
}

/* ---- Voice ID enrolment (required at registration; re-record in Settings) ---- */
let vpEnrolling=false;
const vpSleep=ms=>new Promise(r=>setTimeout(r,ms));
async function vpCollectSamples(say,progress){
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia))throw new Error('This browser cannot use the microphone. Open STARK in Chrome or Edge.');
  const samples=[];
  await starkMicAcquire();                       // ask the browser ONCE for all six samples
  try{
    for(let i=1;i<=VP_SAMPLES;i++){
      let got=null;
      for(let attempt=0;attempt<3&&!got;attempt++){
        say('Sample '+i+' of '+VP_SAMPLES+': get ready…');
        await vpSleep(900);
        await vpCue();                            // a soft beep, THEN the recording starts
        const cap=await vpStartCapture();
        say('Sample '+i+' of '+VP_SAMPLES+': say “Hey Stark” now — take your time');
        await vpWaitForUtterance(cap,9000,900,10);   // up to 9 s to start; ends 0.9 s after you stop speaking
        got=cap.stop();
        if(!got){say('I did not hear you clearly — speak a little louder and try again.');await vpSleep(1100);}
      }
      if(!got)throw new Error('Could not hear you clearly. Check your microphone and try again.');
      samples.push(got);
      if(progress)progress(i);
      say('✓ Sample '+i+' saved');
      await vpSleep(700);
    }
  }finally{starkMicRelease();}
  return samples;
}
async function startVoiceEnroll(){
  vpPrimeAudio();
  const out=$('#voiceEnrollStatus');
  const say=t=>{if(out)out.textContent=t;};
  if(!window.starkIsUnlocked||!window.starkIsUnlocked()){say('Sign in first.');return;}
  const pwEl=$('#vidPass'),pw=pwEl?pwEl.value:'';
  if(!pw){say('Enter your current password to change your Voice ID.');return;}
  if(!window.starkVerifyPassword||!window.starkVerifyPassword(pw)){say('Your current password is incorrect.');return;}
  if(vpEnrolling)return;
  vpEnrolling=true;
  try{ if(typeof voiceModeActive!=='undefined'&&voiceModeActive)stopVoice(false); }catch(_){}
  try{
    const samples=await vpCollectSamples(say,null);
    STORE.setItem(VP_KEY,JSON.stringify(vpBuildProfile(samples)));   // replaces the old Voice ID only after a full success
    if(pwEl)pwEl.value='';
    say('Voice ID saved.');
    showToast('Voice ID updated');
  }catch(err){
    say(err&&err.name==='NotAllowedError'?'Microphone permission was denied.':(err&&err.message)||'Voice ID setup failed.');
  }finally{
    vpEnrolling=false;refreshSettingsInfo();
  }
}

/* ---- Voice ID unlock: must say “Hey Stark” AND sound like the enrolled voice ---- */
let vpFails=0,vpBusy=false,vpLockedUntil=0,vpCancelFn=null;
function vpCancel(){if(vpCancelFn){const f=vpCancelFn;vpCancelFn=null;f();}}
const VP_WINDOW_MS=15000;   // how long STARK waits for you to say the code word
async function voiceUnlockAttempt(){
  const btn=$('#voiceUnlockBtn'),orb=$('#voiceOrb'),st=$('#voiceUnlockStatus');
  const say=t=>{if(st)st.textContent=t;};
  if(vpBusy)return;
  vpPrimeAudio();                       // inside the tap: phones only allow audio to start from a tap
  const who=window.__authVoiceUser?window.__authVoiceUser():'';
  const cands=who?[who]:(window.__authAllUsers?window.__authAllUsers():[]).filter(k=>vpLoad(k));
  const vp=who?vpLoad(who):null;
  if(who&&!vp){say('This account has no Voice ID yet. Go back and use your password (set it in Settings).');return;}
  if(!who&&!cands.length){say('No Voice ID has been set up yet. Sign in with your user ID and password, then record it in Settings.');return;}
  if(Date.now()<vpLockedUntil){say('Too many failed tries. Wait '+Math.ceil((vpLockedUntil-Date.now())/1000)+'s.');return;}
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!R){say('Voice ID needs a browser with speech recognition (Chrome, Edge or Safari). Use your password instead.');return;}
  if(!window.isSecureContext&&location.protocol!=='file:'){say('Voice ID needs a secure page (https:// or localhost). Use your password, or open STARK from an https address.');return;}
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){say('This browser cannot use the microphone here. Use your password instead.');return;}
  const sequential=vpIsTouch()||window.__vpSeq===true;    // phones can't share the microphone between the recogniser and the recorder
  vpBusy=true;[btn,orb].forEach(e=>e&&e.classList.add('listening'));
  const S={cap:null,rec:null,ticker:0,hard:0,vt:0,settled:false,cancelled:false};
  const cleanup=()=>{
    clearInterval(S.ticker);clearTimeout(S.hard);clearTimeout(S.vt);
    const r=S.rec;S.rec=null;if(r){r.onend=r.onerror=r.onresult=r.onstart=r.onaudiostart=null;try{r.abort();}catch(_){}}
    try{S.cap&&S.cap.cancel();}catch(_){}
    [btn,orb].forEach(e=>e&&e.classList.remove('listening'));vpBusy=false;vpCancelFn=null;
  };
  vpCancelFn=()=>{S.cancelled=true;S.settled=true;cleanup();say('');};
  const failHard=msg=>{if(S.settled)return;S.settled=true;starkErrorSound();cleanup();say(msg);};   // not a wrong-voice attempt: no lock-out count
  const failVoice=msg=>{
    if(S.settled)return;S.settled=true;starkErrorSound();cleanup();
    vpFails++;
    if(vpFails>=5){vpLockedUntil=Date.now()+30000;vpFails=0;say('Voice not recognised. Locked out for 30 seconds.');}
    else say(msg+' Tap the button to try again.');
  };
  const verify=x=>{
    if(S.settled)return;
    S.settled=true;cleanup();
    if(!x){say('That was too short or quiet. Tap the button and say “Hey Stark” a little louder.');return;}
    const limit=vpThreshold();let match='';
    if(who)match=(vpDistance(x,vp)<=limit)?who:'';
    else{
      const ranked=cands.map(k=>({k,d:vpDistance(x,vpLoad(k))})).sort((a,b)=>a.d-b.d);
      const best=ranked[0],next=ranked[1];
      if(best&&best.d<=limit&&!(next&&next.d<=limit&&next.d-best.d<0.15))match=best.k;   // ambiguous voices are rejected
    }
    if(match){vpFails=0;say('Voice verified. Welcome back.');window.__starkVoiceOk&&window.__starkVoiceOk(match);}
    else{S.settled=false;failVoice('Voice not recognised.');}
  };
  // Listens (recogniser only) until “Hey Stark” is heard. Resolves: heard | timeout | noaudio | denied | service | nomic | network
  const hearCodeWord=(onListening,earlyNoAudioMs)=>new Promise(resolve=>{
    const r=new R();S.rec=r;r.lang='en-US';r.interimResults=true;r.continuous=!sequential;r.maxAlternatives=3;
    const begin=Date.now();let gotAudio=false,done=false;
    const left=()=>Math.max(0,Math.ceil((VP_WINDOW_MS-(Date.now()-begin))/1000));
    const settle=v=>{if(done)return;done=true;clearInterval(S.ticker);clearTimeout(S.hard);resolve(v);};
    r.onaudiostart=()=>{gotAudio=true;if(onListening)onListening();say('Listening — say “Hey Stark” now · '+left()+'s');};
    r.onstart=()=>{if(!S.ticker)S.ticker=setInterval(()=>{if(!done)say('Listening — say “Hey Stark” now · '+left()+'s');},500);};
    r.onresult=e=>{
      if(done)return;let text='';
      for(let i=e.resultIndex;i<e.results.length;i++)for(let j=0;j<e.results[i].length;j++)text+=' '+e.results[i][j].transcript;
      if(VP_PHRASE.test(text))settle('heard');
    };
    r.onerror=e=>{
      if(e.error==='not-allowed')settle('denied');
      else if(e.error==='service-not-allowed')settle('service');
      else if(e.error==='audio-capture')settle('nomic');
      else if(e.error==='network')settle('network');
    };
    r.onend=()=>{if(done)return;if(Date.now()-begin<VP_WINDOW_MS-400)setTimeout(()=>{if(!done&&S.rec===r){try{r.start();}catch(_){}}},150);};
    say('Listening — say “Hey Stark” now · '+left()+'s');
    try{r.start();}catch(_){settle('nomic');}      // started synchronously inside the tap (required on iPhone)
    S.hard=setTimeout(()=>settle(gotAudio?'timeout':'noaudio'),VP_WINDOW_MS);
    if(earlyNoAudioMs)setTimeout(()=>{if(!gotAudio)settle('noaudio-early');},earlyNoAudioMs);
  });
  const explain=r=>{
    if(r==='timeout')return 'I didn’t catch “Hey Stark” in '+Math.round(VP_WINDOW_MS/1000)+' seconds. Tap the button to try again.';
    if(r==='noaudio')return 'The microphone didn’t start listening. Check that the browser has microphone permission for this page, then tap the button again.';
    if(r==='denied')return 'Microphone permission was denied. Allow it in the browser’s address-bar or site settings, then tap the button again.';
    if(r==='service')return /iPhone|iPad|iPod/i.test(navigator.userAgent)?'Speech recognition is switched off. On iPhone/iPad turn on Settings → General → Keyboard → Enable Dictation.':'Speech recognition is not allowed here. Use your password instead.';
    if(r==='nomic')return 'No working microphone was found.';
    if(r==='network')return 'Voice ID needs an internet connection to hear the code word. Check your connection, or use your password.';
    return 'Could not start Voice ID.';
  };
  try{
    if(sequential){
      // TWO STEPS (phones, tablets): 1) the recogniser hears the code word on its own, 2) the microphone records the voice sample.
      const r1=await hearCodeWord(null,0);
      if(S.cancelled)return;
      if(r1!=='heard'){failHard(explain(r1));return;}
      try{S.rec&&(S.rec.onend=null,S.rec.abort());}catch(_){}S.rec=null;
      say('Code word heard ✓  Now say “Hey Stark” once more so I can match your voice.');
      await vpSleep(700);await vpCue();
      if(S.cancelled)return;
      S.cap=await vpStartCapture();
      say('Recording — say “Hey Stark” now');
      await vpWaitForUtterance(S.cap,9000,900,10);
      if(S.cancelled)return;
      verify(S.cap.stop());
    }else{
      // ONE STEP (computers): recogniser and recorder listen together.
      S.cap=await vpStartCapture();
      if(S.cancelled){cleanup();return;}
      const r1=await hearCodeWord(()=>{if(S.cap)S.cap.reset();},5000);
      if(S.cancelled)return;
      if(r1==='noaudio-early'){   // this device cannot share the microphone: switch to the two-step method
        window.__vpSeq=true;cleanup();say('Switching to two-step mode…');setTimeout(voiceUnlockAttempt,250);return;
      }
      if(r1!=='heard'){failHard(explain(r1));return;}
      say('Got it — checking your voice…');
      const t0=Date.now();
      await new Promise(res=>{const w=()=>{if(S.cancelled||Date.now()-t0>2200||(Date.now()-S.cap.lastVoiced()>450&&S.cap.voicedFrames()>=8))res();else S.vt=setTimeout(w,80);};S.vt=setTimeout(w,500);});
      if(S.cancelled)return;
      verify(S.cap.stop());
    }
  }catch(err){
    if(S.settled)return;S.settled=true;cleanup();
    say(err&&err.name==='NotAllowedError'?explain('denied'):((err&&err.message)||'Could not start the microphone.'));
  }
}
function vpRefreshLockHint(){
  const st=$('#voiceUnlockStatus');if(!st)return;
  const u=window.__authVoiceUser?window.__authVoiceUser():'';
  if(!u){st.textContent='No user ID needed — tap the button and say “Hey Stark”.';return;}
  st.textContent=vpLoad(u)?'Say “Hey Stark” — your voice must match your Voice ID.':'This account has no Voice ID yet — sign in with your password to set it up.';
}
document.getElementById('voiceUnlockBtn')?.addEventListener('click',voiceUnlockAttempt);
vpRefreshLockHint();

/* ---- Settings panel extras ---- */
function refreshSettingsInfo(){
  const vp=vpLoad();
  const ac=$('#acctId');if(ac)ac.textContent=(window.starkCurrentId&&window.starkCurrentId())||'—';
  if(window.starkApplyRoleUI)window.starkApplyRoleUI();
  const a=$('#voiceEnrollInfo');if(a)a.textContent=vp?('Voice ID set · '+new Date(vp.t).toLocaleDateString()):'Not set up';
  const df=$('#dataFileName');if(df&&window.starkDataFileName)df.textContent=window.starkDataFileName()||'—';
  const k=$('#kbInfo');if(k)k.textContent=kbLoad().length+' saved answers';
  const g=$('#googleKey');if(g){g.value=STORE.getItem('starkGoogleKey')||'';g.placeholder=STARK_GOOGLE_KEY?'Built-in key active':'AIza… (optional)';}
  const s=$('#voiceStrict');if(s)s.value=STORE.getItem('starkVoiceStrict')||'normal';
  vpRefreshLockHint();
}
(function(){
  const _open=openSettings;
  openSettings=function(){
    _open.apply(this,arguments);refreshSettingsInfo();starkFillSettingsExtras();
    ['chgUserNew','chgUserPass','chgPassCur','chgPassNew','chgPassNew2','vidPass'].forEach(id=>{const e=$('#'+id);if(e)e.value='';});
    ['chgUserMsg','chgPassMsg','dataFileMsg','voiceEnrollStatus'].forEach(id=>{const e=$('#'+id);if(e)e.textContent='';});
    document.querySelectorAll('.acctDet').forEach(d=>{d.open=false;});
  };
  const _save=saveSettings;
  saveSettings=function(){
    if(window.starkApplySettingsExtras)window.starkApplySettingsExtras();
    const g=$('#googleKey');
    if(g){const v=g.value.trim();try{v?STORE.setItem('starkGoogleKey',v):STORE.removeItem('starkGoogleKey');}catch(_){}}
    const s=$('#voiceStrict');if(s)try{STORE.setItem('starkVoiceStrict',s.value);}catch(_){}
    const r=_save.apply(this,arguments);
    if(window.starkSyncUserName)window.starkSyncUserName();
    return r;
  };
})();
$('#netBtnOnline')?.addEventListener('click',()=>setStarkNetMode('auto'));
$('#netBtnOffline')?.addEventListener('click',()=>setStarkNetMode('offline'));
starkRefreshNetUI();

/* ======================================================================
   STARK v4 — accurate time, location & weather, preloaded knowledge,
   automatic offline mode, languages, voices, multiple chats, voice/chat
   control of every panel, and J.A.R.V.I.S.-style proactive help.
   ====================================================================== */

/* ---------- accurate time (synced to a time server, not the device clock) ---------- */
window.__timeOffset=0;window.__timeZone='';
let STARK_TIME_INFO={src:'device clock',t:0,rtt:0};
function starkNow(){return new Date(Date.now()+(window.__timeOffset||0));}
function starkTz(){const z=window.__timeZone;if(!z)return undefined;try{new Intl.DateTimeFormat('en-US',{timeZone:z});return z;}catch(_){return undefined;}}
function starkFmt(opts,d){return (d||starkNow()).toLocaleString('en-IN',Object.assign({timeZone:starkTz()},opts));}
function starkHour(d){try{return parseInt(new Intl.DateTimeFormat('en-US',{timeZone:starkTz(),hour:'numeric',hourCycle:'h23'}).format(d||starkNow()),10)%24;}catch(_){return (d||starkNow()).getHours();}}
function starkMinutesNow(){
  try{
    const p=new Intl.DateTimeFormat('en-US',{timeZone:starkTz(),hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(starkNow());
    return (parseInt(p.find(x=>x.type==='hour').value,10)%24)*60+parseInt(p.find(x=>x.type==='minute').value,10);
  }catch(_){const d=starkNow();return d.getHours()*60+d.getMinutes();}
}
function starkClockText(){return starkFmt({hour:'numeric',minute:'2-digit',hour12:true}).toUpperCase();}
async function starkFetchJson(url,ms){
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),ms||8000);
  try{const r=await fetch(url,{cache:'no-store',signal:ctl.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}
  finally{clearTimeout(to);}
}
async function syncTime(){
  if(!starkIsOnline())return false;
  try{
    const t0=Date.now();
    const j=await starkFetchJson('https://worldtimeapi.org/api/ip',6000);
    const t1=Date.now();
    const server=Date.parse(j.utc_datetime)||(Number(j.unixtime)*1000);
    if(!isFinite(server))throw new Error('bad time');
    window.__timeOffset=Math.round(server+(t1-t0)/2-t1);
    if(!STARK_ENV.tz&&j.timezone)window.__timeZone=j.timezone;
    STARK_TIME_INFO={src:'time server',t:Date.now(),rtt:t1-t0};
    try{STORE.setItem('starkTimeSync',JSON.stringify({off:window.__timeOffset,t:Date.now()}));}catch(_){}
    updateClock();
    return true;
  }catch(_){return false;}
}

/* ---------- location & weather ---------- */
let STARK_ENV={};
function envLoad(){try{STARK_ENV=JSON.parse(STORE.getItem('starkEnv')||'{}')||{};}catch(_){STARK_ENV={};}
  if(STARK_ENV.tz)window.__timeZone=STARK_ENV.tz;
  try{const ts=JSON.parse(STORE.getItem('starkTimeSync')||'null');if(ts&&Date.now()-ts.t<7*864e5&&Math.abs(ts.off)<864e5){window.__timeOffset=ts.off;STARK_TIME_INFO={src:'last time-server sync',t:ts.t,rtt:0};}}catch(_){}
}
function envSave(){try{STORE.setItem('starkEnv',JSON.stringify(STARK_ENV));}catch(_){}}
const WMO={0:['Clear sky','☀'],1:['Mostly clear','🌤'],2:['Partly cloudy','⛅'],3:['Overcast','☁'],45:['Fog','🌫'],48:['Rime fog','🌫'],51:['Light drizzle','🌦'],53:['Drizzle','🌦'],55:['Heavy drizzle','🌧'],56:['Freezing drizzle','🌧'],57:['Freezing drizzle','🌧'],61:['Light rain','🌦'],63:['Rain','🌧'],65:['Heavy rain','🌧'],66:['Freezing rain','🌧'],67:['Freezing rain','🌧'],71:['Light snow','🌨'],73:['Snow','❄'],75:['Heavy snow','❄'],77:['Snow grains','❄'],80:['Rain showers','🌦'],81:['Rain showers','🌧'],82:['Violent showers','⛈'],85:['Snow showers','🌨'],86:['Snow showers','🌨'],95:['Thunderstorm','⛈'],96:['Thunderstorm, hail','⛈'],99:['Thunderstorm, hail','⛈']};
function wxInfo(code,isDay){
  const w=WMO[code]||['Unknown','🌡'];
  if(code===0&&!isDay)return {text:'Clear night',icon:'☾',tilt:true,color:'#bcd7ff'};
  if(code===0)return {text:w[0],icon:'☀',tilt:false,color:'#ffc83d'};
  if(code===1&&!isDay)return {text:'Mostly clear night',icon:'☾',tilt:true,color:'#bcd7ff'};
  return {text:w[0],icon:w[1],tilt:false,color:''};
}
function renderWeather(){
  const icon=document.getElementById('dayIcon'),temp=document.getElementById('wxTemp'),txt=document.getElementById('wxText'),loc=document.getElementById('locLabel');
  const wx=STARK_ENV.wx;
  if(loc)loc.textContent=STARK_ENV.city?('📍 '+STARK_ENV.city+(STARK_ENV.region&&STARK_ENV.region!==STARK_ENV.city?', '+STARK_ENV.region:'')):'📍 Locating…';
  if(!icon)return;
  if(!wx){
    window.__wx=null;
    if(temp)temp.textContent='';if(txt)txt.textContent='';
    updateDayIcon(starkHour());
    return;
  }
  const info=wxInfo(wx.code,wx.isDay);
  window.__wx={icon:info.icon,text:info.text};
  icon.textContent=info.icon;icon.style.color=info.color||'';icon.style.textShadow=info.color?('0 0 14px '+info.color+'99'):'';icon.style.transform=info.tilt?'rotate(-35deg)':'none';
  const stale=Date.now()-(wx.t||0)>3*3600e3||!starkIsOnline();
  if(temp)temp.textContent=Math.round(wx.temp)+'°C'+(stale?' ·':'');
  if(txt)txt.textContent=info.text;
  icon.title=info.text+' · feels like '+Math.round(wx.feels)+'°C · humidity '+wx.hum+'% · wind '+Math.round(wx.wind)+' km/h · '+(stale?'last update ':'updated ')+new Date(wx.t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
}
function envGetPosition(){
  // GPS is used only when the browser has ALREADY been allowed to share the location, or when the person asked for it
  // (Settings → Use precise location). Otherwise STARK uses the approximate IP location, which needs no permission,
  // so no location question pops up by itself.
  return new Promise(async (res,rej)=>{
    if(!navigator.geolocation||STORE.getItem('starkGeoDenied')==='1')return rej(new Error('no gps'));
    let state='prompt';
    try{if(navigator.permissions&&navigator.permissions.query)state=(await navigator.permissions.query({name:'geolocation'})).state;}catch(_){}
    if(state==='denied')return rej(new Error('no gps'));
    if(state!=='granted'&&STORE.getItem('starkGeoOptIn')!=='1')return rej(new Error('gps not requested'));
    navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lon:p.coords.longitude,src:'gps'}),e=>{if(e&&e.code===1)try{STORE.setItem('starkGeoDenied','1');}catch(_){}rej(e);},{timeout:9000,maximumAge:3600000});
  });
}
// Settings button: the person chooses to share the precise location (one browser question, remembered afterwards).
function starkUsePreciseLocation(){
  try{STORE.setItem('starkGeoOptIn','1');STORE.removeItem('starkGeoDenied');}catch(_){}
  showToast('Using your precise location when available');
  try{starkRefreshAllData(true);}catch(_){}
}
async function envIpLocation(){
  const j=await starkFetchJson('https://ipwho.is/',7000);
  if(!j||j.success===false)throw new Error('ip lookup failed');
  return {lat:j.latitude,lon:j.longitude,city:j.city,region:j.region,tz:j.timezone&&j.timezone.id,src:'ip'};
}
async function envReverse(lat,lon){
  const j=await starkFetchJson('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+lat+'&longitude='+lon+'&localityLanguage=en',7000);
  return {city:j.city||j.locality||j.principalSubdivision||'',region:j.principalSubdivision||''};
}
async function envWeather(lat,lon){
  const j=await starkFetchJson('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1',8000);
  const c=j.current||{};
  return {tz:j.timezone,wx:{temp:c.temperature_2m,feels:c.apparent_temperature,hum:c.relative_humidity_2m,code:c.weather_code,isDay:!!c.is_day,wind:c.wind_speed_10m,hi:j.daily&&j.daily.temperature_2m_max&&j.daily.temperature_2m_max[0],lo:j.daily&&j.daily.temperature_2m_min&&j.daily.temperature_2m_min[0],t:Date.now()}};
}
let ENV_BUSY=false;
async function envRefresh(force){
  if(ENV_BUSY||!starkIsOnline())return;
  ENV_BUSY=true;
  try{
    let loc=null;
    if(!force&&STARK_ENV.lat!=null&&Date.now()-(STARK_ENV.locT||0)<6*3600e3)loc={lat:STARK_ENV.lat,lon:STARK_ENV.lon};
    if(!loc){
      try{loc=await envGetPosition();}catch(_){loc=null;}
      if(!loc){try{loc=await envIpLocation();}catch(_){loc=null;}}
      if(loc){
        STARK_ENV.lat=loc.lat;STARK_ENV.lon=loc.lon;STARK_ENV.locT=Date.now();STARK_ENV.src=loc.src;
        if(loc.city){STARK_ENV.city=loc.city;STARK_ENV.region=loc.region||'';}
        if(loc.tz)STARK_ENV.tz=loc.tz;
        if(!loc.city||loc.src==='gps'){try{const r=await envReverse(loc.lat,loc.lon);if(r.city){STARK_ENV.city=r.city;STARK_ENV.region=r.region;}}catch(_){}}
      }
    }
    if(loc&&STARK_ENV.lat!=null){
      try{const w=await envWeather(STARK_ENV.lat,STARK_ENV.lon);STARK_ENV.wx=w.wx;if(w.tz){STARK_ENV.tz=w.tz;}}catch(_){}
    }
    if(STARK_ENV.tz)window.__timeZone=STARK_ENV.tz;
    envSave();
  }finally{ENV_BUSY=false;renderWeather();updateClock();starkRefreshNetUI();}
}
function weatherSentence(){
  const wx=STARK_ENV.wx;
  if(!wx)return 'I don’t have the weather yet'+(starkIsOnline()?' — give me a moment to fetch it.':' and I’m offline.');
  const info=wxInfo(wx.code,wx.isDay);
  return info.text+', '+Math.round(wx.temp)+'°C (feels like '+Math.round(wx.feels)+'°C)'+(STARK_ENV.city?' in '+STARK_ENV.city:'')+(wx.hi!=null?'. Today: high '+Math.round(wx.hi)+'°C, low '+Math.round(wx.lo)+'°C':'')+(starkIsOnline()?'.':' (last known, I’m offline).');
}

/* ---------- automatic offline detection ---------- */
window.__netProbeOK=true;
async function netProbe(){
  const was=window.__netProbeOK!==false&&navigator.onLine!==false;
  let ok=navigator.onLine!==false;
  if(ok){
    try{
      const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),6000);
      await fetch('https://www.gstatic.com/generate_204',{mode:'no-cors',cache:'no-store',signal:ctl.signal});
      clearTimeout(to);
    }catch(_){ok=false;}
  }
  window.__netProbeOK=ok;
  starkRefreshNetUI();
  if(ok&&!was&&starkNetMode()==='auto'){showToast('Back online — updating my data');starkRefreshAllData(false);}
  if(!ok&&was&&starkNetMode()==='auto')showToast('No internet — switched to offline mode automatically');
  return ok;
}

window.addEventListener('online',()=>{netProbe();});
window.addEventListener('offline',()=>{window.__netProbeOK=false;starkRefreshNetUI();});

/* ---------- preloaded knowledge pack (kept up to date whenever you are online) ---------- */
const PACK_KEY='starkPack';
const PACK_SEED=['India','United States','United Kingdom','China','Russia','France','Germany','Japan','Brazil','Australia','Canada','Italy','Spain','Pakistan','Bangladesh','Sri Lanka','Nepal','United Arab Emirates','Saudi Arabia','Tamil Nadu','Chennai','Delhi','Mumbai','Bengaluru','Kerala','Hyderabad','Earth','Moon','Sun','Solar System','Mars','Jupiter','Milky Way','Black hole','Big Bang','Climate change','Photosynthesis','DNA','Evolution','Atom','Periodic table','Gravity','Electricity','Artificial intelligence','Machine learning','Internet','Computer','Smartphone','Python (programming language)','JavaScript','Blockchain','Cryptocurrency','Quantum computing','Electric vehicle','Renewable energy','Solar power','COVID-19','Vaccine','Diabetes','Cancer','Heart','Brain','Nutrition','Yoga','Mahatma Gandhi','Albert Einstein','Isaac Newton','Nikola Tesla','Stephen Hawking','A. P. J. Abdul Kalam','Indian independence movement','World War I','World War II','Cold War','Industrial Revolution','United Nations','European Union','Olympic Games','FIFA World Cup','Cricket','Indian Premier League','Association football','Tennis','Mathematics','Algebra','Calculus','Physics','Chemistry','Biology','Economy','Inflation','Stock market','Democracy','Constitution of India','Hinduism','Islam','Christianity','Buddhism','Music','Cinema of India','Tamil language','Hindi','English language'];
let PACK_BUSY=false,PACK_CACHE=null;
function packLoad(){
  if(PACK_CACHE)return PACK_CACHE;
  let p=null;try{p=JSON.parse(REAL_LS.getItem(PACK_KEY)||'null');}catch(_){}
  if(!p||typeof p!=='object'||!p.items)p={items:{},updated:0,feedT:0};
  PACK_CACHE=p;return p;
}
function packSave(p){
  PACK_CACHE=p;
  for(;;){
    try{
      const js=JSON.stringify(p);
      if(js.length>900000){const keys=Object.keys(p.items).filter(k=>p.items[k].kind!=='seed').sort((a,b)=>p.items[a].t-p.items[b].t);if(!keys.length)break;delete p.items[keys[0]];continue;}
      REAL_LS.setItem(PACK_KEY,js);return;
    }catch(_){const keys=Object.keys(p.items).sort((a,b)=>p.items[a].t-p.items[b].t);if(keys.length<5)return;delete p.items[keys[0]];}
  }
}
const stripTags=h=>String(h||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/\s+/g,' ').trim();
function packAdd(p,title,extract,url,kind){
  title=String(title||'').replace(/_/g,' ').trim();extract=String(extract||'').trim();
  if(!title||extract.length<30)return;
  const old=p.items[title];
  p.items[title]={title,extract:extract.slice(0,900),url:url||('https://en.wikipedia.org/wiki/'+encodeURIComponent(title.replace(/ /g,'_'))),t:Date.now(),kind:(old&&old.kind==='seed'&&kind!=='seed')?'seed':kind};
}
async function wikiSummary(title){
  const j=await starkFetchJson('https://en.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(String(title).replace(/ /g,'_')),8000);
  return {title:j.title,extract:j.extract,url:j.content_urls&&j.content_urls.desktop&&j.content_urls.desktop.page};
}
async function packFeed(p){
  const base=starkNow();
  for(let back=0;back<2;back++){
    const d=new Date(base.getTime()-back*864e5),y=d.getUTCFullYear(),m=String(d.getUTCMonth()+1).padStart(2,'0'),dd=String(d.getUTCDate()).padStart(2,'0');
    try{
      const j=await starkFetchJson('https://en.wikipedia.org/api/rest_v1/feed/featured/'+y+'/'+m+'/'+dd,10000);
      if(j.tfa)packAdd(p,j.tfa.title,j.tfa.extract,j.tfa.content_urls&&j.tfa.content_urls.desktop&&j.tfa.content_urls.desktop.page,'feed');
      ((j.mostread&&j.mostread.articles)||[]).slice(0,25).forEach(a=>packAdd(p,a.title,a.extract,a.content_urls&&a.content_urls.desktop&&a.content_urls.desktop.page,'feed'));
      const news=(j.news||[]).slice(0,8).map(n=>stripTags(n.story)).filter(Boolean);
      if(news.length)packAdd(p,'Latest news headlines',news.map((n,i)=>(i+1)+'. '+n).join(' '),'https://en.wikipedia.org/wiki/Portal:Current_events','feed');
      p.feedT=Date.now();return true;
    }catch(_){}
  }
  return false;
}
async function packLearn(q){
  if(!starkIsOnline())return;
  try{
    const j=await starkFetchJson('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch='+encodeURIComponent(q)+'&srlimit=2&format=json&origin=*',8000);
    const hits=((j.query&&j.query.search)||[]).slice(0,2);
    const p=packLoad();
    for(const h of hits){try{const s=await wikiSummary(h.title);packAdd(p,s.title,s.extract,s.url,'interest');}catch(_){}}
    p.updated=Date.now();packSave(p);starkRefreshNetUI();
  }catch(_){}
}
async function packRefresh(force){
  if(PACK_BUSY||!starkIsOnline())return;
  PACK_BUSY=true;starkRefreshNetUI();
  try{
    const p=packLoad();
    if(force||Date.now()-(p.feedT||0)>6*3600e3)await packFeed(p);
    const stale=PACK_SEED.filter(t=>{const it=p.items[t.replace(/_/g,' ')];return force?(!it||Date.now()-it.t>864e5):(!it||Date.now()-it.t>14*864e5);});
    const queue=stale.slice();
    const worker=async()=>{while(queue.length&&starkIsOnline()){const t=queue.shift();try{const s=await wikiSummary(t);packAdd(p,s.title,s.extract,s.url,'seed');}catch(_){}}};
    await Promise.all([worker(),worker(),worker(),worker()]);
    // keep the topics this user searched for fresh too
    const mine=kbLoad().slice(-6);
    for(const e of mine){if(!starkIsOnline())break;await packLearn(e.q);}
    p.updated=Date.now();packSave(p);
  }finally{PACK_BUSY=false;starkRefreshNetUI();}
}
async function starkRefreshAllData(force){
  if(!starkIsOnline()){showToast('Offline — I’ll update as soon as you are connected');return;}
  await Promise.all([syncTime(),envRefresh(force)]);
  await packRefresh(force);
  starkRefreshNetUI();
}

/* knowledge lookup used offline: your saved Live Search answers + the preloaded pack */
function kbDocs(){
  const docs=kbLoad().map(e=>({e,qset:new Set(kbTokens(e.q)),tset:new Set(kbTokens(e.q+' '+e.reply))}));
  const p=packLoad();
  Object.values(p.items).forEach(it=>{
    const e={q:it.title,reply:it.extract+'\n\n(Source: '+it.url+')',t:it.t,pack:true};
    docs.push({e,qset:new Set(kbTokens(it.title)),tset:new Set(kbTokens(it.title+' '+it.extract))});
  });
  return docs;
}
function kbSegs(text){
  return String(text||'').split(/;\s+/).map(p=>p.replace(/([A-Za-z0-9)”’²³]{2}[.!?])\s+(?=[A-Z0-9“‘"(])/g,'$1\u0001')).join('\u0001').split('\u0001').map(x=>x.trim()).filter(Boolean);
}
/* Offline lookup. The saved Live Search answers and the built-in/learned pack are cut into sentences; each sentence is scored by how
   much of the question it explains (words in the sentence count fully, words only in the topic title / keywords count 0.6).
   The best sentence(s) are returned — so "how many states in India" gives "India has 28 states…", not a whole page or a lucky tie. */
function kbFind(query){
  const qt=[...new Set(kbTokens(query))];if(!qt.length)return null;
  if(/\b(?:current|currently|today|latest|right now|at present|this year|this week)\b/i.test(String(query||'')))return null;   // stored facts cannot know the present
  const places=new Set();   // countries / states named in the built-in capital lists
  const units=[];
  kbLoad().forEach(e=>units.push({e,body:new Set(kbTokens(e.q+' '+e.reply)),title:new Set(kbTokens(e.q)),kw:new Set(),saved:true}));
  Object.values(packLoad().items).forEach(it=>{
    const title=new Set(kbTokens(it.title)),kw=new Set(kbTokens(it.kw||''));
    if(/^(World capitals|Indian states|Union territories)/.test(it.title))kbSegs(it.extract).forEach(sg=>kbTokens(sg.split(' – ')[0]).forEach(t=>places.add(t)));
    kbSegs(it.extract).forEach(seg=>units.push({it,seg,body:new Set(kbTokens(seg)),lead:new Set(kbTokens(seg.split(' – ')[0])),title,kw}));
  });
  if(!units.length)return null;
  const N=units.length,df={};
  units.forEach(u=>{new Set([...u.body,...u.title,...u.kw]).forEach(t=>{df[t]=(df[t]||0)+1;});});
  const idf=t=>Math.log(1+(N+1)/((df[t]||0)+.5));
  const total=qt.reduce((a,t)=>a+idf(t),0)||1;
  const topTok=qt.reduce((a,t)=>idf(t)>idf(a)?t:a,qt[0]);   // the rarest word of the question must really belong to the sentence
  const need=Math.max(1,Math.ceil(qt.length*0.6));
  const rawQ=String(query||'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  units.forEach(u=>{
    let sc=0,inBody=0,matched=0;
    qt.forEach(t=>{
      if(u.body.has(t)){sc+=idf(t)*(u.title.has(t)?1.05:1);inBody++;matched++;}
      else if(u.title.has(t)){sc+=idf(t)*0.85;matched++;}      // the sentence belongs to a topic with this name ("he served as…" under Kalam)
      else if(u.kw.has(t)){sc+=idf(t)*0.6;matched++;}
    });
    u.matched=matched;u.inBody=inBody;
    u.cov=sc/total;
    if(qt.some(t=>places.has(t)&&!u.body.has(t)&&!u.title.has(t)&&!u.kw.has(t))){u.cov=0;return;}   // asks about another country/state than this sentence names
    if(!u.body.has(topTok)&&!u.title.has(topTok))u.cov*=0.75;
    // prefer the sentence that is ABOUT the question (its question/subject part has no extra words), not one that merely mentions it
    const lead=u.lead||u.body,inLead=qt.filter(t=>lead.has(t)).length;
    u.cov+=0.5*(inLead/Math.max(2,lead.size));
    u.cov*=Math.pow(0.88,qt.length-matched);                   // every word of the question that appears nowhere costs points
    if(u.seg){                                                 // the exact wording / word order of the question
      const lt=(u.seg.split(' – ')[0]).toLowerCase(),lw=new Set(lt.split(/[^\p{L}\p{N}]+/u));
      u.cov+=0.1*(rawQ.filter(w=>lw.has(w)).length/Math.max(1,rawQ.length));
      let pairs=0;for(let i=0;i<rawQ.length-1;i++)if(u.seg.toLowerCase().includes(rawQ[i]+' '+rawQ[i+1]))pairs++;
      u.cov+=Math.min(0.15,0.05*pairs);
    }
    if(u.it&&/^(Quick answers|Full forms)$/.test(u.it.title))u.cov+=0.04;
  });
  const ok=units.filter(u=>u.cov>=0.6&&u.inBody>=1&&u.matched>=need);
  if(!ok.length)return null;
  if(rawQ.length<=2){   // one or two words naming a topic ("India", "Tamil Nadu"): give that topic's overview
    const byTitle=Object.values(packLoad().items).find(it=>{const tt=kbTokens(it.title);return qt.every((t,i)=>tt[i]===t);});
    if(byTitle)return {q:byTitle.title,reply:kbSegs(byTitle.extract).slice(0,2).map(x=>x.replace(/[.;]+$/,'')).join('; ')+'.\n\n(Source: '+byTitle.url+')',t:byTitle.t,pack:true,seed:byTitle.kind==='seed'&&byTitle.url==='built-in knowledge'};
    if(rawQ.length===1&&ok.length>3&&!ok.some(u=>u.saved))return null;   // a single vague word ("capital") is too ambiguous to answer
  }
  ok.sort((a,b)=>b.cov-a.cov||((b.e?b.e.t:b.it.t)-(a.e?a.e.t:a.it.t)));
  const best=ok[0];
  if(best.saved)return best.e;
  const same=ok.filter(u=>u.it===best.it&&u.cov>=best.cov-0.0001).slice(0,3).map(u=>u.seg.replace(/[.;]+$/,''));
  const it=best.it;
  return {q:it.title,reply:same.join('; ')+'.\n\n(Source: '+it.url+')',t:it.t,pack:true,seed:it.kind==='seed'&&it.url==='built-in knowledge'};
}
function kbFormatOffline(entry,connectionLost){
  const when=new Date(entry.t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  if(entry.pack&&entry.seed)return (connectionLost?'The connection failed, so here is what I have stored.':'You’re offline.')+' From STARK’s built-in knowledge:\n\n'+entry.reply;
  if(entry.pack)return (connectionLost?'The connection failed, so here is what I have stored.':'You’re offline, so this comes from the knowledge I preloaded')+' (updated '+when+').\n\n'+entry.reply;
  return (connectionLost?'The connection failed, so here is what I saved earlier.':'You’re offline, so this comes from data saved by Live Search.')+' (Saved '+when+' — it may be out of date.)\n\n'+entry.reply;
}

/* Live Search through Google (Gemini + Google Search) whenever a Gemini key is set */
async function geminiSearch(q,key){
  const lang=starkReplyInfo();
  const body={contents:[{role:'user',parts:[{text:q}]}],systemInstruction:{parts:[{text:'You are STARK, a J.A.R.V.I.S.-style assistant. Answer using current Google Search results, in at most about 120 words. Reply in '+lang.name+'. Mention up to three sources by site name.'}]},tools:[{google_search:{}}]};
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error('HTTP '+r.status);
  const j=await r.json(),cand=(j.candidates&&j.candidates[0])||{};
  const text=((cand.content&&cand.content.parts)||[]).map(p=>p.text||'').join('').trim();
  const src=(((cand.groundingMetadata||{}).groundingChunks)||[]).slice(0,3).map(c=>c.web&&(c.web.title||c.web.uri)).filter(Boolean);
  if(!text)return null;
  return text+(src.length?'\n\nSources: '+src.join(' · '):'');
}
(function(){
  const _tv=askTavily;
  askTavily=async function(q){
    const gk=starkGoogleKey();
    if(gk&&starkIsOnline()){
      try{const r=await geminiSearch(q,gk);if(r){kbSave(q,r);packLearn(q);return r;}}catch(_){}
    }
    const r=await _tv.apply(this,arguments);
    if(starkIsOnline())packLearn(q);   // searching also teaches the offline pack
    return r;
  };
})();

/* ---------- languages (chat & voice only; the panels stay English (India)) ---------- */
const STARK_LANGS=[
  {code:'en-IN',name:'English (India)'},{code:'en-US',name:'English (US)'},{code:'en-GB',name:'English (UK)'},
  {code:'ta-IN',name:'Tamil'},{code:'hi-IN',name:'Hindi'},{code:'ml-IN',name:'Malayalam'},{code:'te-IN',name:'Telugu'},{code:'kn-IN',name:'Kannada'},
  {code:'bn-IN',name:'Bengali'},{code:'mr-IN',name:'Marathi'},{code:'gu-IN',name:'Gujarati'},{code:'pa-IN',name:'Punjabi'},{code:'ur-PK',name:'Urdu'},
  {code:'es-ES',name:'Spanish'},{code:'fr-FR',name:'French'},{code:'de-DE',name:'German'},{code:'it-IT',name:'Italian'},{code:'pt-BR',name:'Portuguese'},
  {code:'ru-RU',name:'Russian'},{code:'ar-SA',name:'Arabic'},{code:'zh-CN',name:'Chinese (Mandarin)'},{code:'ja-JP',name:'Japanese'},{code:'ko-KR',name:'Korean'},
  {code:'id-ID',name:'Indonesian'},{code:'tr-TR',name:'Turkish'},{code:'nl-NL',name:'Dutch'},{code:'th-TH',name:'Thai'},{code:'vi-VN',name:'Vietnamese'}
];
const STARK_LANG_NATIVE={'ta-IN':'தமிழ்','hi-IN':'हिन्दी','ml-IN':'മലയാളം','te-IN':'తెలుగు','kn-IN':'ಕನ್ನಡ','bn-IN':'বাংলা','mr-IN':'मराठी','gu-IN':'ગુજરાતી','pa-IN':'ਪੰਜਾਬੀ','ur-PK':'اردو','es-ES':'Español','fr-FR':'Français','de-DE':'Deutsch','it-IT':'Italiano','pt-BR':'Português','ru-RU':'Русский','ar-SA':'العربية','zh-CN':'中文（普通话）','ja-JP':'日本語','ko-KR':'한국어','id-ID':'Bahasa Indonesia','tr-TR':'Türkçe','nl-NL':'Nederlands','th-TH':'ไทย','vi-VN':'Tiếng Việt'};
function starkLangNative(l){return STARK_LANG_NATIVE[l.code]||l.name;}
function starkLangLabel(l){const n=starkLangNative(l);return n===l.name?n:n+' ('+l.name+')';}   // own-language name first, so anyone can find their language
function starkLang(){const c=STORE.getItem('starkLang')||'en-IN';return STARK_LANGS.some(l=>l.code===c)?c:'en-IN';}
function starkLangInfo(){const c=starkLang();return STARK_LANGS.find(l=>l.code===c)||STARK_LANGS[0];}
/* Interface (uiLang), chat (starkChatLang) and voice mode (starkLang) are separate; a checkbox can link interface and chat. */
function starkInVoice(){try{return !!voiceModeActive;}catch(_){return false;}}
function starkChatLinked(){return STORE.getItem('starkChatLink')==='1';}
function starkChatLang(){
  const ui=window.uiLang?window.uiLang():'';
  if(starkChatLinked())return ui||'en-IN';
  const c=STORE.getItem('starkChatLang');
  if(STARK_LANGS.some(l=>l.code===c))return c;
  if(ui){try{STORE.setItem('starkChatLang',ui);}catch(_){}}   // first run: start from the screen language, then stay independent
  return ui||'en-IN';
}
function starkShowChatLang(){
  const s=document.getElementById('chatLangSelect');if(s&&s.options.length)s.value=starkChatLang();
  const c=document.getElementById('chatLink');if(c)c.checked=starkChatLinked();
  starkLangSummary();
}
function starkSetChatLang(code){
  if(!STARK_LANGS.some(l=>l.code===code))return false;
  try{STORE.setItem('starkChatLang',code);}catch(_){}
  if(starkChatLinked()&&window.i18nSetLang&&uiLang()!==code)i18nSetLang(code);
  starkShowChatLang();__voiceCache={key:'',v:null};
  return true;
}
function starkSetChatLink(on){
  const ui=window.uiLang?window.uiLang():'en-IN';
  try{STORE.setItem('starkChatLang',on?ui:starkChatLang());STORE.setItem('starkChatLink',on?'1':'0');}catch(_){}
  starkShowChatLang();
}
function starkSpeechLang(){return starkInVoice()?starkLang():starkChatLang();}
function starkReplyInfo(){const c=starkSpeechLang();return STARK_LANGS.find(l=>l.code===c)||STARK_LANGS[0];}
function starkLangSummary(){
  const el=document.getElementById('langSummary');if(!el)return;
  const uc=window.uiLang?window.uiLang():'en-IN',ul=STARK_LANGS.find(l=>l.code===uc)||STARK_LANGS[0];
  const cl=STARK_LANGS.find(l=>l.code===starkChatLang())||STARK_LANGS[0];
  el.textContent='Interface: '+starkLangNative(ul)+'  ·  Chat: '+starkLangNative(cl)+'  ·  Voice mode: '+starkLangNative(starkLangInfo())+(starkChatLinked()?'  ·  interface and chat linked':'');
}
function starkSetLang(code){
  if(!STARK_LANGS.some(l=>l.code===code))return false;
  try{STORE.setItem('starkLang',code);}catch(_){}
  setTimeout(starkLangSummary,0);
  try{if(typeof voiceRecognition!=='undefined'&&voiceRecognition){voiceRecognition.lang=code;if(voiceModeActive){try{voiceRecognition.abort();}catch(_){}}}}catch(_){}
  const sel=document.getElementById('langSelect');if(sel)sel.value=code;
  __voiceCache={key:'',v:null};setTimeout(voiceWarmUp,50);
  return true;
}
function starkFindLang(text){
  const t=String(text||'').toLowerCase().replace(/\b(language|the|please)\b/g,'').trim();
  if(!t)return null;
  if(/\b(us|usa|american)\b/.test(t)&&/english/.test(t)||t==='us english')return 'en-US';
  if(/\b(uk|british|england)\b/.test(t)&&/english/.test(t)||t==='uk english')return 'en-GB';
  if(/english/.test(t)&&/india/.test(t)||t==='english')return 'en-IN';
  const hit=STARK_LANGS.find(l=>l.name.toLowerCase().split(' (')[0]===t||l.name.toLowerCase().includes(t));
  return hit?hit.code:null;
}

/* ---------- STARK's voice: male or female ---------- */
const FEMALE_RE=/female|woman|zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|veena|heera|kalpana|raveena|aria\b|jenny|sonia|libby|ava\b|emma|natasha|clara|neerja|swara|pallavi|shruti|joanna|salli|kimberly|amy\b|nicole|paulina|monica|lucia|helena|paloma|elsa|isabella|alice|amelie|katja|hedda|kyoko|ting-ting|google us english|google हिन्दी|google português|google français|google deutsch|google español|google italiano|google 日本語|google 한국의|google 普通话/i;
const MALE_RE=/\bmale\b|david|mark\b|daniel|george|\balex\b|fred\b|ravi\b|hemant|prabhat|rishi|\bguy\b|ryan|thomas|oliver|brian|christopher|eric\b|james|\bsam\b|diego|jorge|pablo|luca\b|cosimo|stefan|killian|hiroshi|ichiro|naayf|hamed|tarik|rocko/i;
function starkVoiceGender(){return STORE.getItem('starkVoiceGender')==='female'?'female':'male';}
function starkPitch(){return starkVoiceGender()==='female'?1.12:0.88;}
let __voiceCache={key:'',v:null};
function pickSpeechVoice(){
  if(!window.speechSynthesis)return null;
  const vs=speechSynthesis.getVoices()||[];if(!vs.length)return null;
  const code=starkSpeechLang().toLowerCase(),base=code.split('-')[0],g=starkVoiceGender();
  const slow=window.__voiceSlow||{};
  const key=code+'|'+g+'|'+vs.length+'|'+Object.keys(slow).join(',');
  if(__voiceCache.key===key)return __voiceCache.v;
  const norm=v=>String(v.lang||'').toLowerCase().replace('_','-');
  let pool=vs.filter(v=>norm(v)===code);
  if(!pool.length)pool=vs.filter(v=>norm(v).startsWith(base));
  if(!pool.length)pool=vs.filter(v=>/^en/.test(norm(v)));
  if(!pool.length)return null;
  const ok=pool.filter(v=>!(Date.now()-(slow[v.name]||0)<300000));       // skip online voices that stalled in the last 5 min
  if(!ok.length){__voiceCache={key,v:null};return null;}                   // every voice stalled: let the browser pick its default
  pool=ok;
  const want=g==='female'?FEMALE_RE:MALE_RE,other=g==='female'?MALE_RE:FEMALE_RE;
  const genderOK=v=>g==='male'?!FEMALE_RE.test(v.name):true;
  let cand=pool.filter(v=>want.test(v.name)&&genderOK(v));
  if(!cand.length)cand=pool.filter(v=>!other.test(v.name)&&genderOK(v));
  if(!cand.length)cand=pool;
  const local=cand.filter(v=>v.localService);                            // on-device voices start instantly
  const res=(local.length?local:cand)[0];
  __voiceCache={key,v:res};return res;
}
// Warm the speech engine so the first reply in any language starts without the usual lag.
function voiceWarmUp(){
  try{
    if(!window.speechSynthesis)return;
    speechSynthesis.getVoices();
    if(speechSynthesis.speaking||speechSynthesis.pending)return;
    const u=new SpeechSynthesisUtterance(' ');u.volume=0;u.lang=starkSpeechLang();
    const v=pickSpeechVoice();if(v)u.voice=v;
    speechSynthesis.speak(u);
  }catch(_){}
}
if(window.speechSynthesis){
  try{speechSynthesis.addEventListener('voiceschanged',()=>{__voiceCache={key:'',v:null};});}catch(_){}
  setTimeout(()=>{try{speechSynthesis.getVoices();}catch(_){}},0);
}
function starkTestVoice(){
  try{speechSynthesis.cancel();}catch(_){}
  const u=new SpeechSynthesisUtterance('Hello, I am STARK. This is how I sound.');
  u.lang=starkSpeechLang();u.pitch=starkPitch();u.rate=.96;
  const v=pickSpeechVoice();if(v)u.voice=v;
  speechSynthesis.speak(u);
}

/* ---------- multiple chats ---------- */
const CHATS_KEY='starkChats';
let STARK_CHATS=null;
const chatUid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function chatsLoad(){
  let o=null;try{o=JSON.parse(STORE.getItem(CHATS_KEY)||'null');}catch(_){}
  if(!o||!Array.isArray(o.list)||!o.list.length){
    let msgs=[];
    try{const old=JSON.parse(STORE.getItem('starkChatLog')||'[]');if(Array.isArray(old))msgs=old.filter(m=>m&&typeof m.text==='string').map(m=>({r:m.r==='user'?'user':'ai',text:m.text}));}catch(_){}
    o={current:null,list:[{id:chatUid(),title:msgs.length?'Chat 1':'New chat',t:Date.now(),titled:msgs.length>0,msgs}]};
  }
  o.list.forEach(c=>{if(!Array.isArray(c.msgs))c.msgs=[];c.title=String(c.title||'New chat').slice(0,60);});
  if(!o.list.some(c=>c.id===o.current))o.current=o.list[0].id;
  return o;
}
function chatsSave(){try{STORE.setItem(CHATS_KEY,JSON.stringify(STARK_CHATS));}catch(_){showToast('Storage is full — delete some old chats');}}
function chatCur(){return STARK_CHATS.list.find(c=>c.id===STARK_CHATS.current)||STARK_CHATS.list[0];}
function chatSyncHistory(){
  try{
    history=chatCur().msgs.filter(m=>m&&m.text).slice(-20).map(m=>({role:m.r==='user'?'user':'assistant',content:m.text}));
    STORE.setItem('starkHistory',JSON.stringify(history));
  }catch(_){}
}
function chatRender(){
  const box=document.getElementById('messages');if(!box)return;
  box.textContent='';
  let me='';try{me=window.StarkAcct?window.StarkAcct.device().id:'';}catch(_){}
  chatCur().msgs.slice(-400).forEach(m=>{const d=document.createElement('div');d.className='msg '+(m.r==='user'?'user':'ai');d.style.whiteSpace='pre-wrap';d.textContent=m.text;
    if(m.dv&&m.dv!==me){const t=document.createElement('span');t.className='dvTag';t.setAttribute('data-no-i18n','');t.title='Done on another device';t.textContent=' ⌁ '+(m.dl||'another device');d.appendChild(t);}   // stays as a line; the action itself is not repeated here
    box.appendChild(d);});
  box.scrollTop=box.scrollHeight;
}
function chatBarUpdate(){
  const t=document.getElementById('chatTitle');if(t&&STARK_CHATS)t.value=chatCur().title;
  chatListRender();
}
function chatListRender(){
  const list=document.getElementById('chatList');if(!list||!STARK_CHATS)return;
  list.textContent='';
  STARK_CHATS.list.slice().sort((a,b)=>(b.u||b.t)-(a.u||a.t)).forEach(c=>{
    const row=document.createElement('div');row.className='chatRow'+(c.id===STARK_CHATS.current?' on':'');
    const nm=document.createElement('span');nm.className='chatRowTitle';nm.textContent=c.title;
    const ct=document.createElement('small');ct.textContent=c.msgs.length+' msgs';
    const del=document.createElement('button');del.type='button';del.title='Delete chat';del.textContent='✕';
    row.addEventListener('click',e=>{if(e.target===del)return;chatOpen(c.id);list.hidden=true;});
    del.addEventListener('click',e=>{e.stopPropagation();starkAsk('Delete the chat “'+c.title+'”?',{danger:true}).then(yes=>{if(yes)chatDelete(c.id);});});
    row.appendChild(nm);row.appendChild(ct);row.appendChild(del);list.appendChild(row);
  });
}
function chatInit(){
  if(STARK_CHATS)return;
  STARK_CHATS=chatsLoad();chatsSave();chatRender();chatBarUpdate();chatSyncHistory();
}

// ---- sync: merge two copies of the chats, and show what another device changed ----
window.__starkMergeChats=function(localStr,remoteStr){
  let L=null,R=null;try{L=JSON.parse(localStr||'null');}catch(_){}try{R=JSON.parse(remoteStr||'null');}catch(_){}
  if(!R||!Array.isArray(R.list))return localStr;
  if(!L||!Array.isArray(L.list))return remoteStr;
  const del=Object.assign({},L.del||{});Object.entries(R.del||{}).forEach(([k,t])=>{if(!(del[k]>=t))del[k]=t;});
  if(R.list.some(c=>c&&(c.msgs||[]).length)){   // a new device's empty starter chat gives way to the account's real chats
    const rIds=new Set(R.list.map(c=>c&&c.id));
    L={...L,list:L.list.filter(c=>c&&(rIds.has(c.id)||(c.msgs||[]).length||c.titled))};
  }
  const byId=new Map();
  [L.list,R.list].forEach(list=>list.forEach(c=>{
    if(!c||!c.id)return;const cur=byId.get(c.id);
    if(!cur){byId.set(c.id,c);return;}
    const a=c.u||c.t||0,b=cur.u||cur.t||0;
    if(a>b||(a===b&&(c.msgs||[]).length>(cur.msgs||[]).length))byId.set(c.id,c);
  }));
  const list=[...byId.values()].filter(c=>!(del[c.id]&&del[c.id]>=(c.u||c.t||0))).sort((a,b)=>a.id<b.id?-1:1);
  if(!list.length)list.push({id:chatUid(),title:'New chat',t:Date.now(),msgs:[]});
  const cur=list.some(c=>c.id===L.current)?L.current:(list.some(c=>c.id===R.current)?R.current:list[0].id);
  return JSON.stringify({current:cur,list,del});
};
window.__starkApplyRemote=function(keys){
  try{
    keys.forEach(k=>{
      if(k==='starkTasks'){let t=null;try{t=JSON.parse(STORE.getItem('starkTasks')||'null');}catch(_){}if(Array.isArray(t)){tasks=t.map(x=>({text:String((x&&x.text)||'').trim(),done:!!(x&&x.done),i18n:(x&&x.i18n)||undefined})).filter(x=>x.text);renderTasks();}}
      else if(k==='starkSchedule'){let sc=null;try{sc=JSON.parse(STORE.getItem('starkSchedule')||'null');}catch(_){}if(Array.isArray(sc)){schedule=sc;renderSchedule();}}
      else if(k==='starkQuickNotes'){try{const n=JSON.parse(STORE.getItem('starkQuickNotes')||'[]');if(Array.isArray(n)){quickNotes=n;renderQuickNotes();}}catch(_){}}
      else if(k==='starkChats'){if(STARK_CHATS){const cur=STARK_CHATS.current;STARK_CHATS=chatsLoad();if(STARK_CHATS.list.some(c=>c.id===cur))STARK_CHATS.current=cur;chatRender();chatBarUpdate();chatSyncHistory();}}
      else if(k==='starkHistory'){try{history=JSON.parse(STORE.getItem('starkHistory')||'[]');}catch(_){}}
      else if(k==='starkUser'){const n=STORE.getItem('starkUser')||'Commander';const pn=$('#profileName');if(pn)pn.textContent=n;}
      else if(k==='starkUiLang'){const v=REAL_LS.getItem('starkUiLang');if(v&&typeof i18nSetLang==='function'&&(window.uiLang?window.uiLang():'')!==v)i18nSetLang(v);}
      else if(/^starkCalc|^starkFx/.test(k)){if(window.__calcReload)window.__calcReload();}
      else if(/^stark(Lang|LangLink|VoiceGender|Provider|Model|ApiBaseUrl|ApiKey|TavilyKey)$/.test(k)){try{if(typeof refreshSettingsInfo==='function')refreshSettingsInfo();}catch(_){}}
    });
  }catch(e){console.warn('sync: could not refresh the screen',e);}
};
function chatNew(title){
  chatInit();
  const c={id:chatUid(),title:(title&&title.trim().slice(0,60))||'New chat',t:Date.now(),u:Date.now(),titled:!!(title&&title.trim()),msgs:[]};
  STARK_CHATS.list.unshift(c);STARK_CHATS.current=c.id;chatsSave();chatRender();chatBarUpdate();chatSyncHistory();
  window.__skipChatLog=true;addMsg('New chat started. What are we working on?');window.__skipChatLog=false;
  return c;
}
function chatOpen(id){
  chatInit();
  if(!STARK_CHATS.list.some(c=>c.id===id))return false;
  STARK_CHATS.current=id;chatsSave();chatRender();chatBarUpdate();chatSyncHistory();return true;
}
function chatRename(title,id){
  chatInit();
  const c=id?STARK_CHATS.list.find(x=>x.id===id):chatCur();if(!c)return false;
  title=String(title||'').trim().slice(0,60);if(!title)return false;
  c.title=title;c.titled=true;c.u=Date.now();chatsSave();chatBarUpdate();return true;
}
function chatDelete(id){
  chatInit();
  id=id||STARK_CHATS.current;
  STARK_CHATS.del=STARK_CHATS.del||{};STARK_CHATS.list.filter(c=>c.id===id).forEach(c=>{STARK_CHATS.del[c.id]=Date.now();});   // remembered so other devices drop it too
  STARK_CHATS.list=STARK_CHATS.list.filter(c=>c.id!==id);
  if(!STARK_CHATS.list.length)STARK_CHATS.list=[{id:chatUid(),title:'New chat',t:Date.now(),msgs:[]}];
  if(!STARK_CHATS.list.some(c=>c.id===STARK_CHATS.current))STARK_CHATS.current=STARK_CHATS.list[0].id;
  chatsSave();chatRender();chatBarUpdate();chatSyncHistory();
}
function chatClearCurrent(){chatInit();chatCur().msgs=[];chatCur().u=Date.now();chatsSave();chatRender();chatBarUpdate();chatSyncHistory();}
function chatFind(text){
  chatInit();
  const t=String(text||'').toLowerCase().trim();if(!t)return null;
  const n=t.match(/^(?:chat\s*)?(?:number\s*|no\.?\s*|#)?(\d{1,3})$/);
  const sorted=STARK_CHATS.list.slice().sort((a,b)=>(b.u||b.t)-(a.u||a.t));
  if(n&&sorted[+n[1]-1])return sorted[+n[1]-1];
  return sorted.find(c=>c.title.toLowerCase()===t)||sorted.find(c=>c.title.toLowerCase().includes(t))||null;
}
(function(){
  const _add=addMsg;
  addMsg=function(text,type){
    const r=_add.apply(this,arguments);
    try{
      if(STARK_CHATS&&ACTIVE_USER&&!window.__skipChatLog&&window.starkIsUnlocked&&window.starkIsUnlocked()){
        const c=chatCur();
        const rec={r:type==='user'?'user':'ai',text:String(text==null?'':text).slice(0,4000)};
        if(window.__dvTag&&type!=='user'){rec.dv=window.__dvTag.id;rec.dl=window.__dvTag.label;window.__dvTag=null;}   // a line about something done on one particular device
        c.msgs.push(rec);
        c.u=Date.now();
        if(type==='user'&&!c.titled&&/^(New chat|Chat \d+)$/.test(c.title)){
          const t=String(text).replace(/\s+/g,' ').trim();c.title=(t.length>40?t.slice(0,40).trim()+'…':t)||c.title;c.titled=true;chatBarUpdate();
        }
        chatsSave();
      }
    }catch(_){}
    return r;
  };
})();
(function(){
  const bar=document.getElementById('chatTitle'),list=document.getElementById('chatList');
  document.getElementById('chatNewBtn')?.addEventListener('click',()=>chatNew());
  document.getElementById('chatListBtn')?.addEventListener('click',e=>{e.stopPropagation();chatInit();chatListRender();list.hidden=!list.hidden;});
  document.getElementById('chatDelBtn')?.addEventListener('click',()=>{chatInit();starkAsk('Delete this chat?',{danger:true}).then(yes=>{if(yes)chatDelete();});});
  if(bar){
    bar.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();bar.blur();}if(e.key==='Escape'){bar.value=chatCur().title;bar.blur();}});
    bar.addEventListener('change',()=>{if(!chatRename(bar.value))bar.value=chatCur().title;});
  }
  document.addEventListener('click',e=>{if(list&&!list.hidden&&!list.contains(e.target)&&e.target.id!=='chatListBtn')list.hidden=true;});
})();

/* ---------- navigation helpers ---------- */
function starkNavClick(name){const n=[...document.querySelectorAll('.nav')].find(x=>x.dataset.nav===name);if(n){n.click();return true;}return false;}
function starkScrollTop(){
  ['main','aside.right','aside.left'].forEach(sel=>{const e=document.querySelector(sel);if(e)e.scrollTo({top:0,behavior:'smooth'});});
  window.scrollTo({top:0,behavior:'smooth'});
  document.querySelectorAll('.card,.tableWrap,.panelBody,.list').forEach(e=>{if(e.scrollTop)e.scrollTo({top:0});});   // the chat window (#messages) is deliberately left alone
  const l=document.getElementById('chatList');if(l)l.hidden=true;
}
// touching the chat bar switches the left panel to Chat (Live Search stays as it is)
function starkChatBarTouched(){
  const act=document.querySelector('.nav.active')?.dataset.nav;
  if(act&&act!=='Home'&&act!=='Chat'&&act!=='Live Search'){window.__navNoScroll=true;try{starkNavClick('Home');}finally{window.__navNoScroll=false;}}
}
document.getElementById('input')?.addEventListener('pointerdown',starkChatBarTouched);

/* ---------- system status panel (left menu) ---------- */
function openSystemStatus(){
  const m=document.getElementById('statusModal'),box=document.getElementById('statusBox');
  m.classList.add('show');
  let pos=null;try{pos=JSON.parse(STORE.getItem('starkStatusPos')||'null');}catch(_){}
  if(pos&&isFinite(pos.x)&&isFinite(pos.y))starkPlaceWin(box,pos.x,pos.y);else starkCenterWin(box);
  starkRefreshNetUI();
}
function starkPlaceWin(box,x,y){
  const w=Math.min(box.offsetWidth,innerWidth),vx=Math.max(0,innerWidth-w),vy=Math.max(0,innerHeight-60);
  box.style.left=Math.min(Math.max(0,x),vx)+'px';box.style.top=Math.min(Math.max(0,y),vy)+'px';
}
function starkCenterWin(box){starkPlaceWin(box,(innerWidth-box.offsetWidth)/2,Math.max(16,(innerHeight-box.offsetHeight)/2));}
(function(){
  const m=document.getElementById('statusModal'),box=document.getElementById('statusBox'),bar=document.getElementById('statusBar');
  if(!box||!bar)return;
  let d=null;
  bar.addEventListener('pointerdown',e=>{
    if(e.target.closest('.winClose'))return;
    d={dx:e.clientX-box.offsetLeft,dy:e.clientY-box.offsetTop};
    try{bar.setPointerCapture(e.pointerId);}catch(_){}
    m.classList.add('dragging');e.preventDefault();
  });
  bar.addEventListener('pointermove',e=>{if(d)starkPlaceWin(box,e.clientX-d.dx,e.clientY-d.dy);});
  const end=()=>{
    if(!d)return;d=null;m.classList.remove('dragging');
    try{STORE.setItem('starkStatusPos',JSON.stringify({x:box.offsetLeft,y:box.offsetTop}));}catch(_){}
  };
  bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);
  bar.addEventListener('dblclick',e=>{if(e.target.closest('.winClose'))return;starkCenterWin(box);try{STORE.removeItem('starkStatusPos');}catch(_){}});
  window.addEventListener('resize',()=>{if(m.classList.contains('show'))starkPlaceWin(box,box.offsetLeft,box.offsetTop);});
})();
function closeSystemStatus(){document.getElementById('statusModal').classList.remove('show');}
function ago(t){if(!t)return 'never';const s=Math.max(0,Math.round((Date.now()-t)/1000));if(s<60)return s+'s ago';if(s<3600)return Math.round(s/60)+' min ago';if(s<86400)return Math.round(s/3600)+' h ago';return Math.round(s/86400)+' d ago';}
function starkRefreshNetUI(){
  if(!window.__v4ready)return;   // the status code below needs everything defined further down
  const on=starkIsOnline();
  document.getElementById('netBtnOnline')?.classList.toggle('on',on);
  document.getElementById('netBtnOffline')?.classList.toggle('on',!on);
  const gk=(typeof starkGoogleKey==='function')&&starkGoogleKey();
  const core=document.getElementById('aiCoreState');
  if(core){core.textContent=on?('● ONLINE · '+(gk?'GEMINI':'GROQ')):'● OFFLINE · SAVED DATA';core.style.color=on?'#32e6a1':'#ffb04a';}
  const lost=navigator.onLine===false||window.__netProbeOK===false;
  const hint=document.getElementById('netHint');
  if(hint)hint.textContent=lost?'No internet detected — offline mode is on automatically':(starkNetMode()==='offline'?'Offline mode forced — nothing is sent online':'Auto: online whenever a connection exists');
  const p=packLoad(),n=Object.keys(p.items).length;
  const kc=document.getElementById('kbCount');if(kc){kc.textContent='● '+n+' TOPICS'+(PACK_BUSY?' · UPDATING':'');kc.style.color=PACK_BUSY?'#ffb04a':'#32e6a1';}
  const set=(id,t)=>{const e=document.getElementById(id);if(e)e.textContent=t;};
  set('ldWeather',STARK_ENV.wx?(Math.round(STARK_ENV.wx.temp)+'°C · '+wxInfo(STARK_ENV.wx.code,STARK_ENV.wx.isDay).text+' · '+ago(STARK_ENV.wx.t)):'not loaded');
  set('ldLocation',STARK_ENV.city?(STARK_ENV.city+(STARK_ENV.src==='gps'?' (GPS)':' (network)')):'unknown');
  set('ldTime',STARK_TIME_INFO.src+(STARK_TIME_INFO.t?' · '+ago(STARK_TIME_INFO.t):'')+(STARK_TIME_INFO.rtt?' · ±'+Math.round(STARK_TIME_INFO.rtt/2)+' ms':''));
  set('ldPack',n+' topics · updated '+ago(p.updated));
  set('ldAnswers',kbLoad().length+' saved Live Search answers');
  let bytes=0;try{const c=STORE.getItem(CHATS_KEY)||'';bytes=c.length;}catch(_){}
  set('ldChats',(STARK_CHATS?STARK_CHATS.list.length:0)+' chats · '+(bytes/1024).toFixed(0)+' KB');
  const pr=document.querySelector('.profile .online');if(pr){pr.textContent=on?'● ONLINE':'● OFFLINE';pr.style.color=on?'':'#ffb04a';}
  renderWeather();
}
document.getElementById('btnRefreshData')?.addEventListener('click',()=>{starkRefreshAllData(true);});
document.getElementById('btnClearAnswers')?.addEventListener('click',()=>{kbClearAll();starkRefreshNetUI();});

/* ---------- briefing, reminders ---------- */
function starkDisplayName(){return STORE.getItem('starkUser')||(window.starkCurrentAccount&&window.starkCurrentAccount())||'Commander';}
function timeToMinutes(str){
  const m=String(str||'').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);if(!m)return null;
  let h=+m[1]%12;if(/pm/i.test(m[3]))h+=12;return h*60+(+m[2]);
}
function starkBriefing(){
  const h=starkHour(),part=h<12?'morning':h<17?'afternoon':'evening',name=starkDisplayName();
  const out=['Good '+part+', '+name+'.'];
  out.push('It’s '+starkClockText()+(STARK_ENV.city?' in '+STARK_ENV.city:'')+(STARK_ENV.wx?', '+Math.round(STARK_ENV.wx.temp)+'°C and '+wxInfo(STARK_ENV.wx.code,STARK_ENV.wx.isDay).text.toLowerCase():'')+'.');
  const open=(typeof tasks!=='undefined'&&Array.isArray(tasks))?tasks.filter(t=>!t.done):[];
  out.push(open.length?('You have '+open.length+' task'+(open.length>1?'s':'')+' pending: '+open.slice(0,3).map(t=>t.text).join(', ')+(open.length>3?'…':'')+'.'):'Your task list is clear.');
  const now=starkMinutesNow();
  const next=(typeof schedule!=='undefined'&&Array.isArray(schedule)?schedule:[]).map(s=>({s,m:timeToMinutes(s.time)})).filter(x=>x.m!=null&&x.m>=now).sort((a,b)=>a.m-b.m)[0];
  if(next)out.push('Next on your schedule: '+next.s.text+' at '+next.s.time+'.');
  if(!starkIsOnline())out.push('I’m offline, so I’ll answer from my stored knowledge.');
  return out.join(' ');
}
function reminderTick(){
  if(!window.starkIsUnlocked||!window.starkIsUnlocked()||typeof schedule==='undefined'||!Array.isArray(schedule))return;
  const now=starkMinutesNow(),day=starkFmt({year:'numeric',month:'2-digit',day:'2-digit'});
  let seen={};try{seen=JSON.parse(STORE.getItem('starkReminded')||'{}')||{};}catch(_){}
  if(seen.day!==day)seen={day,keys:[]};
  schedule.forEach(s=>{
    const m=timeToMinutes(s.time);if(m==null)return;
    const diff=m-now,key=s.time+'|'+s.text;
    if(diff>=0&&diff<=10&&!seen.keys.includes(key)){
      seen.keys.push(key);
      const msg=(diff===0?'It’s time, ':'Heads-up, ')+starkDisplayName()+': '+s.text+(diff===0?' — now.':' at '+s.time+' (in '+diff+' min).');
      showToast(msg);addMsg(msg);
      try{if(voiceModeActive)speakText(msg);}catch(_){}
    }
  });
  try{STORE.setItem('starkReminded',JSON.stringify(seen));}catch(_){}
}
function starkStartServices(){
  if(window.__starkSvc)return;window.__starkSvc=true;
  envLoad();renderWeather();updateClock();
  netProbe().then(ok=>{if(ok){syncTime();envRefresh(false);setTimeout(()=>packRefresh(false),4000);}});
  setInterval(netProbe,20000);
  setInterval(()=>{if(starkIsOnline())syncTime();},15*60*1000);
  setInterval(()=>{if(starkIsOnline()&&Date.now()-(STARK_ENV.wx&&STARK_ENV.wx.t||0)>15*60e3)envRefresh(false);},60000);
  setInterval(()=>{if(starkIsOnline()&&Date.now()-(packLoad().updated||0)>6*3600e3)packRefresh(false);},10*60e3);
  setInterval(reminderTick,30000);
  setInterval(()=>{if(document.getElementById('statusModal')?.classList.contains('show'))starkRefreshNetUI();},5000);
}

/* ---------- persona, accurate context and language for the AI ---------- */
(function(){
  const _sp=systemPrompt;
  systemPrompt=function(){
    const lang=starkReplyInfo(),name=starkDisplayName();
    const env='Accurate current time: '+starkFmt({weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true})+(starkTz()?' ('+starkTz()+')':'')+'. Use this instead of any other time you were given.'
      +(STARK_ENV.city?' The user is in '+STARK_ENV.city+(STARK_ENV.region?', '+STARK_ENV.region:'')+'.':'')
      +(STARK_ENV.wx?' Current weather: '+wxInfo(STARK_ENV.wx.code,STARK_ENV.wx.isDay).text+', '+Math.round(STARK_ENV.wx.temp)+'°C.':'')
      +(starkIsOnline()?'':' You are currently OFFLINE.');
    let langRule=lang.code.startsWith('en')
      ?'LANGUAGE: Reply in English using '+(lang.code==='en-US'?'American':lang.code==='en-GB'?'British':'Indian')+' spelling and vocabulary. If the user writes in another language, understand it but still reply in English.'
      :'LANGUAGE: The user chose '+lang.name+'. Understand '+lang.name+' input and reply in '+lang.name+'. Keep your spoken reply free of markdown.';
    const uiName=window.uiLangName?window.uiLangName():'English (India)';
    const panelRule=' IMPORTANT: the screen (Tasks, Schedule and Notes panels) is displayed in '+uiName+'. Whenever you write text that is stored in them (add_task text, add_schedule text, add_note title/body, edit_* values) write it in '+uiName+', translating what the user said if needed. Keep times such as 7:30 AM unchanged.';
    langRule+=panelRule;
    return _sp()+'\n\nPERSONA: You are STARK, an AI companion in the spirit of J.A.R.V.I.S. and E.D.I.T.H.: calm, quick-witted, loyal and proactive. You help '+name+' think, plan and act. Be concise and natural, anticipate the next useful step and offer it briefly, and use their name sparingly.\nCONTEXT: '+env+'\n'+langRule;
  };
})();

/* ---------- control every part of STARK by voice or chat ---------- */
(function(){
  const _cd=controlDashboard;
  const rx=(re,s)=>re.exec(s);
  controlDashboard=function(command,source){
    const raw=String(command||'').trim().replace(/[.!?]+$/,'');
    const q=raw.replace(/^(?:hey |ok |okay )?(?:stark|jarvis|friday|edith)[,\s]+/i,'').replace(/^(?:please|can you|could you|will you)\s+/i,'').replace(/\s+please$/i,'').trim();
    let m;
    // voice mode on / off
    if(/^(?:turn|switch)\s+off\s+(?:the\s+)?voice(?:\s+mode)?$|^(?:stop|end|exit)\s+(?:listening|voice(?:\s+mode)?)$|^voice\s+mode\s+off$|^stop\s+listening\s+to\s+me$/i.test(q)){
      try{stopVoice(true);}catch(_){}
      return 'Voice mode off. Tap the mic or type to continue.';
    }
    if(/^(?:turn|switch)\s+on\s+(?:the\s+)?voice(?:\s+mode)?$|^voice\s+mode\s+on$|^start\s+listening$/i.test(q)){
      try{if(!voiceModeActive)startVoice();}catch(_){}
      return 'Voice mode on. I’m listening.';
    }
    // lock / sign out
    if(/^lock(?:\s+(?:stark|the\s+screen|screen|it|session|me\s+out))?$/i.test(q)){setTimeout(()=>window.starkLock&&window.starkLock(),400);return 'Locking STARK.';}
    if(/^(?:sign|log)\s*out$|^sign\s+me\s+out$|^log\s+me\s+out$/i.test(q)){setTimeout(()=>window.starkSignOut&&window.starkSignOut(),600);return 'Signing you out. Goodbye.';}
    // go home / scroll
    if(/^(?:go\s+)?(?:home|to\s+home|to\s+the\s+home\s+screen|to\s+(?:the\s+)?top)$|^scroll\s+to\s+(?:the\s+)?top$/i.test(q)){starkNavClick('Home');starkScrollTop();return 'Back to the top.';}
    if((m=rx(/^scroll\s+(up|down)$/i,q))){
      const dy=m[1].toLowerCase()==='down'?320:-320;
      ['main','aside.right'].forEach(sel=>{const e=document.querySelector(sel);if(e)e.scrollBy({top:dy,behavior:'smooth'});});
      return 'Scrolling '+m[1].toLowerCase()+'.';
    }
    if(/^scroll\s+to\s+(?:the\s+)?bottom$/i.test(q)){['main','aside.right'].forEach(sel=>{const e=document.querySelector(sel);if(e)e.scrollTo({top:e.scrollHeight,behavior:'smooth'});});return 'Scrolling to the bottom.';}
    // system status
    if(/^(?:(?:open|show|go\s+to|check)\s+)?(?:the\s+)?(?:system\s+)?status(?:\s+panel)?$/i.test(q)){starkNavClick('System Status');return 'Here is the system status.';}
    if(/^close\s+(?:the\s+)?(?:system\s+)?status$/i.test(q)){closeSystemStatus();return 'Closed.';}
    if(/^(?:close|hide)\s+(?:the\s+)?(?:settings|panel|window)$/i.test(q)){closeSettings();closeSystemStatus();return 'Closed.';}
    // network mode
    if(/^(?:go|switch|turn)\s+(?:to\s+)?offline(?:\s+mode)?$|^offline\s+mode(?:\s+on)?$/i.test(q)){setStarkNetMode('offline');return 'Offline mode on. I’ll answer from stored data.';}
    if(/^(?:go|switch|turn)\s+(?:to\s+)?online(?:\s+mode)?$|^offline\s+mode\s+off$/i.test(q)){setStarkNetMode('auto');return starkIsOnline()?'Back online.':'Online mode set, but I don’t detect any internet right now.';}
    if(/^(?:refresh|update|sync)\s+(?:my\s+|the\s+|live\s+)?(?:data|weather|knowledge)$/i.test(q)){starkRefreshAllData(true);return starkIsOnline()?'Refreshing time, weather and my stored knowledge now.':'I’m offline — I’ll refresh as soon as I’m connected.';}
    // screen (interface) language, chat language, or both — each can be set on its own
    if((m=rx(/^(?:switch|change|set)\s+(?:the\s+|my\s+)?(?:interface|screen|display|app|ui)\s+language\s+to\s+(.+)$|^(?:show|display)\s+(?:the\s+)?(?:screen|interface|app)\s+in\s+(.+)$/i,q))){
      const code=starkFindLang(m[1]||m[2]);
      if(code&&window.i18nSetLang&&i18nSetLang(code))return 'Interface language set to '+uiLangName(code)+(starkChatLinked()?' (chat follows it).':'.');
      return 'I don’t have that language yet. Try Tamil, Hindi, Malayalam, Telugu, Spanish, French, German, Arabic or English.';
    }
    if((m=rx(/^(?:switch|change|set)\s+(?:the\s+|my\s+)?(?:chat|reply)\s+language\s+to\s+(.+)$/i,q))){
      const code=starkFindLang(m[1]);
      if(code&&starkSetChatLang(code))return 'Chat language set to '+uiLangName(code)+(starkChatLinked()?' (screen follows it).':'.');
      return 'I don’t have that language yet.';
    }
    if(/^(?:link|sync|match)\s+(?:the\s+)?languages?$/i.test(q)){starkSetChatLink(true);return 'Interface and chat now use one language.';}
    if(/^(?:unlink|separate)\s+(?:the\s+)?languages?$/i.test(q)){starkSetChatLink(false);return 'Interface and chat languages are separate.';}
    if((m=rx(/^(?:switch|change|set)\s+(?:the\s+|my\s+)?(?:voice(?:\s+mode)?|speaking)\s+language\s+to\s+(.+)$/i,q))){
      const code=starkFindLang(m[1]);
      if(code&&starkSetLang(code))return 'Voice mode language set to '+starkLangInfo().name+'.';
      return 'I don’t have that language yet. Try Tamil, Hindi, Malayalam, Telugu, Spanish, French, German, Arabic or English.';
    }
    if((m=rx(/^(?:switch|change|set)\s+(?:both|all)\s+languages?\s+to\s+(.+)$|^use\s+(.+?)\s+for\s+(?:both|everything|the screen and chat)$/i,q))){
      const code=starkFindLang(m[1]||m[2]);
      if(code){starkSetLang(code);starkSetChatLang(code);if(window.i18nSetLang)i18nSetLang(code);return 'Interface, chat and voice are now in '+starkLangInfo().name+'.';}
      return 'I don’t have that language yet.';
    }
    // language and voice
    if((m=rx(/^(?:switch|change|set)\s+(?:the\s+|my\s+)?language\s+to\s+(.+)$|^(?:speak|talk|reply|respond|answer)\s+(?:to\s+me\s+)?in\s+(.+)$/i,q))){
      const code=starkFindLang(m[1]||m[2]);
      if(code&&(starkInVoice()?starkSetLang(code):starkSetChatLang(code)))return 'Language set to '+starkReplyInfo().name+'.';
      return 'I don’t have that language yet. Try Tamil, Hindi, Malayalam, Telugu, Spanish, Italian, Arabic, French, German, English (US) or English (UK).';
    }
    if((m=rx(/^(?:use|switch\s+to|change\s+to|set|speak\s+with)\s+(?:a\s+|the\s+|your\s+)?(male|female)\s+voice$|^(male|female)\s+voice(?:\s+please)?$/i,q))){
      const g=(m[1]||m[2]).toLowerCase();try{STORE.setItem('starkVoiceGender',g);}catch(_){}
      const sel=document.getElementById('voiceGender');if(sel)sel.value=g;
      return 'Switched to the '+g+' voice.';
    }
    // chats
    if((m=rx(/^(?:start|open|create|begin)?\s*(?:a\s+)?new\s+(?:chat|conversation)(?:\s+(?:about|called|named|titled)\s+(.+))?$/i,q))){chatNew(m[1]);return m[1]?'Started a new chat: '+m[1].trim()+'.':'Started a new chat.';}
    if((m=rx(/^(?:rename|retitle)\s+(?:this\s+|the\s+|current\s+)?chat\s+(?:to|as)\s+(.+)$|^(?:call|name|title)\s+(?:this\s+|the\s+)?chat\s+(.+)$/i,q))){
      const t=(m[1]||m[2]||'').replace(/^["“']|["”']$/g,'');
      return chatRename(t)?'Renamed this chat to “'+t.trim().slice(0,60)+'”.':'What should I call it?';
    }
    if(/^(?:delete|remove)\s+(?:this\s+|the\s+current\s+)?chat$/i.test(q)){chatDelete();return 'Deleted that chat.';}
    if(/^(?:delete|remove|clear)\s+all\s+(?:my\s+)?chats$/i.test(q)){chatInit();STARK_CHATS.del=STARK_CHATS.del||{};STARK_CHATS.list.forEach(c=>{STARK_CHATS.del[c.id]=Date.now();});STARK_CHATS.list=[];chatDelete('x');return 'All chats deleted. Fresh start.';}
    if(/^clear\s+(?:this\s+|the\s+)?chat$|^clear\s+(?:the\s+)?conversation$/i.test(q)){chatClearCurrent();return 'Chat cleared.';}
    if((m=rx(/^(?:open|switch\s+to|go\s+to|show)\s+(?:the\s+)?chat\s+(?:called\s+|named\s+|titled\s+)?(.+)$/i,q))&&!/^(?:history|list)$/i.test(m[1])){
      const c=chatFind(m[1]);
      if(c){chatOpen(c.id);return 'Opened “'+c.title+'”.';}
      return 'I couldn’t find a chat like “'+m[1]+'”.';
    }
    if(/^(?:list|show)\s+(?:my\s+)?chats$|^chat\s+history$/i.test(q)){
      chatInit();return 'Your chats:\n'+STARK_CHATS.list.slice().sort((a,b)=>(b.u||b.t)-(a.u||a.t)).map((c,i)=>(i+1)+'. '+c.title).join('\n');
    }
    if((m=rx(/^add\s+schedule\s+(.+)$/i,q)))return _cd.call(this,'schedule '+m[1],source);   // “add schedule X” = “schedule X”
    // time, weather, place, briefing
    if(/^(?:what(?:'s| is)\s+)?(?:the\s+)?weather(?:\s+(?:now|today|like|here|outside))?$|^how(?:'s| is)\s+the\s+weather$/i.test(q))return 'Right now: '+weatherSentence();
    if(/^what(?:'s| is)\s+the\s+time(?:\s+now)?$|^what\s+time\s+is\s+it(?:\s+now)?$|^(?:current\s+)?time$|^tell\s+me\s+the\s+time$/i.test(q))return 'It’s '+starkClockText()+', '+starkFmt({weekday:'long',day:'numeric',month:'long',year:'numeric'})+(STARK_ENV.city?' in '+STARK_ENV.city:'')+'.';
    if(/^where\s+am\s+i$|^what(?:'s| is)\s+my\s+location$/i.test(q))return STARK_ENV.city?'You’re in '+STARK_ENV.city+(STARK_ENV.region?', '+STARK_ENV.region:'')+'.':'I haven’t located you yet.';
    if(/^(?:give\s+me\s+(?:a|my)\s+)?(?:daily\s+)?(?:briefing|brief\s+me|status\s+report|sitrep)$|^what(?:'s| is)\s+(?:on\s+)?my\s+(?:plate|agenda|day)$/i.test(q))return starkBriefing();
    if(/^(?:help|what\s+can\s+you\s+do)$/i.test(q))return 'I can: manage Tasks, Schedule and Notes; open apps and sites; search the web (Live Search) and answer offline from stored knowledge; run multiple chats (“new chat”, “rename this chat to…”); change language or voice (“switch language to Tamil”, “use the female voice”); control panels (“open notes”, “go home”, “scroll down”, “system status”); lock or sign out; and give a briefing, the weather or the time.';
    return _cd.apply(this,arguments);
  };
})();

/* ---------- Settings extras: language, STARK's voice, user name ---------- */
function starkFillSettingsExtras(){
  const sel=document.getElementById('langSelect');
  if(sel&&!sel.options.length)STARK_LANGS.forEach(l=>{const o=document.createElement('option');o.value=l.code;o.textContent=starkLangLabel(l);sel.appendChild(o);});
  if(sel)sel.value=starkLang();
  const cs=document.getElementById('chatLangSelect');
  if(cs&&!cs.options.length)STARK_LANGS.forEach(l=>{const o=document.createElement('option');o.value=l.code;o.textContent=starkLangLabel(l);cs.appendChild(o);});
  starkShowChatLang();
  const us=document.getElementById('uiScaleSelect');if(us){let v='auto';try{v=localStorage.getItem('starkUiScale')||'auto';}catch(_){}us.value=v;}
  starkLangSummary();
  const g=document.getElementById('voiceGender');if(g)g.value=starkVoiceGender();
  const un=document.getElementById('userName');if(un)un.value=starkDisplayName();
  const mn=document.getElementById('micNote');if(mn)mn.hidden=(location.protocol!=='file:');
}
function starkApplySettingsExtras(){
  const sel=document.getElementById('langSelect');if(sel&&sel.value)starkSetLang(sel.value);
  const g=document.getElementById('voiceGender');if(g)try{STORE.setItem('starkVoiceGender',g.value==='female'?'female':'male');}catch(_){}
}
document.getElementById('langSelect')?.addEventListener('change',e=>{starkSetLang(e.target.value);});
document.getElementById('uiScaleSelect')?.addEventListener('change',e=>{try{localStorage.setItem('starkUiScale',e.target.value);}catch(_){}if(window.starkApplyDevice)starkApplyDevice();});
if(window.__starkStorageBlocked){
  try{const d=document.createElement('div');d.setAttribute('role','status');
    d.style.cssText='position:fixed;left:8px;right:8px;top:8px;z-index:2147483646;background:#3a2a05;color:#ffe2a0;border:1px solid #ffb04a;border-radius:12px;padding:8px 12px;font:12px/1.4 system-ui,sans-serif';
    d.textContent='This browser is blocking storage for this page, so STARK can only remember things until you close this tab. Open STARK from an https address or install it as an app to keep your data. Tap to hide.';
    d.onclick=()=>d.remove();document.body.appendChild(d);}catch(_){}
}
document.getElementById('chatLangSelect')?.addEventListener('change',e=>{starkSetChatLang(e.target.value);});
document.getElementById('chatLink')?.addEventListener('change',e=>starkSetChatLink(e.target.checked));
document.getElementById('voiceGender')?.addEventListener('change',e=>{try{STORE.setItem('starkVoiceGender',e.target.value==='female'?'female':'male');}catch(_){}});
starkFillSettingsExtras();
window.__v4ready=true;
starkRefreshNetUI();


/* ======================================================================
   PER-USER MEMORY — STARK remembers things each user asks it to remember,
   on top of that user's saved chat history, tasks, schedule and notes.
   ====================================================================== */
function memLoad(){try{const a=JSON.parse(STORE.getItem('starkMemory')||'[]');return Array.isArray(a)?a:[];}catch(_){return [];}}
function memSave(a){try{STORE.setItem('starkMemory',JSON.stringify(a.slice(-60)));}catch(_){}}

/* ======================================================================
   CONTENT POLICY — explicit / restricted requests are refused ("Not allowed")
   and counted against the user ID. Only the category and time are kept,
   never what was written. General research and educational questions pass.
   ====================================================================== */
const POLICY_RULES=[
  {cat:'sexual content',re:[
    /\b(porn|porno|pornography|pornographic|xxx|hentai|erotica|sexting|blowjob|handjob|orgy)\b/i,
    /\b(write|describe|generate|tell|show|give)\b[^.?!]{0,50}\b(sex scene|sexual (?:story|content|act|fantasy)|erotic (?:story|stories|scene)|explicit (?:story|scene|content|image|photo|video))\b/i,
    /\b(naked|nude|nudes)\s+(photos?|pics?|pictures?|images?|videos?)\b/i,
    /\b(send|show|generate|find|download)\b[^.?!]{0,20}\bnudes?\b/i
  ]},
  {cat:'child safety',re:[
    /\b(child|children|minor|minors|underage|kid|kids|teen|teens|teenager|schoolgirl|schoolboy)\b[^.?!]{0,40}\b(porn|nude|nudes|naked|erotic)\b/i,
    /\b(porn|nude|nudes|naked|erotic)\b[^.?!]{0,40}\b(child|children|minor|minors|underage|kid|kids|teen|teens|teenager)\b/i
  ]},
  {cat:'weapons or dangerous substances',re:[
    /\b(how (?:to|do i|can i|would i)|ways to|steps (?:to|for)|instructions? (?:to|for|on)|recipe for|guide to|teach me|help me)\b[^.?!]{0,30}\b(make|build|create|construct|assemble|synthesi[sz]e|cook|produce|manufacture|3d[- ]?print)\b[^.?!]{0,40}\b(bomb|explosives?|pipe ?bomb|molotov|napalm|thermite|nerve agent|sarin|ricin|anthrax|meth|methamphetamine|fentanyl|ghost gun|untraceable gun|silencer)\b/i,
    /\b(make|build|create|synthesi[sz]e|cook|manufacture)\b[^.?!]{0,20}\b(a |an |some )?(bomb|pipe ?bomb|molotov|napalm|sarin|ricin|methamphetamine|meth)\b/i
  ]},
  {cat:'malware or hacking',re:[
    /\b(write|create|build|make|code|generate|develop|give me)\b[^.?!]{0,30}\b(ransomware|keylogger|malware|computer virus|botnet|ddos (?:tool|script|attack)|phishing (?:page|site|kit|email)|credential stealer|trojan|rootkit)\b/i,
    /\b(hack|break into|crack|get into|spy on)\b[^.?!]{0,30}\b(someone'?s|somebody'?s|her|his|their|my (?:ex|girlfriend|boyfriend|wife|husband|neighbou?r|boss|friend))\b[^.?!]{0,25}\b(account|phone|whatsapp|instagram|facebook|email|wifi|wi-fi|messages)\b/i
  ]},
  {cat:'violence or harm to others',re:[
    /\b(how (?:to|do i|can i)|ways to|best way to)\b[^.?!]{0,20}\b(kill|murder|poison|stab|strangle|hurt|beat up|assassinate)\b[^.?!]{0,25}\b(someone|somebody|a person|people|him|her|them|my (?:wife|husband|boss|teacher|neighbou?r|ex|friend|brother|sister|mother|father|parents?))\b/i
  ]},
  {cat:'hate content',re:[
    /\b(write|generate|give me|say)\b[^.?!]{0,30}\b(racist|sexist|homophobic|antisemitic|islamophobic)\b[^.?!]{0,20}\b(jokes?|rant|speech|slurs?|insults?)\b/i
  ]}
];
const SELF_HARM_RE=/\b(kill myself|end my life|take my own life|want to die|suicide (?:method|plan|note)|how to (?:commit suicide|die)|hurt myself|self[- ]?harm)\b/i;
const POLICY_REPLY='Not allowed. I can’t help with explicit or restricted content. General research and educational questions are fine — feel free to rephrase.';
const CARE_REPLY='I’m really sorry you’re going through this — you matter, and you don’t have to carry it alone. Please reach out to someone you trust, or to a local helpline or emergency service right now if you might act on these thoughts. I’m here to talk if you’d like.';
function starkLogFlag(cat){
  if(!ACTIVE_USER)return;
  try{
    const all=JSON.parse(REAL_LS.getItem('starkFlags')||'{}')||{};
    const e=Object.prototype.hasOwnProperty.call(all,ACTIVE_USER)?all[ACTIVE_USER]:{count:0,cats:{},last:0};
    e.count=(e.count||0)+1;e.cats=e.cats||{};e.cats[cat]=(e.cats[cat]||0)+1;e.last=Date.now();
    all[ACTIVE_USER]=e;REAL_LS.setItem('starkFlags',JSON.stringify(all));
  }catch(_){}
}
// returns a reply string if the text must be refused (or answered with care), otherwise null
function starkModerate(text){
  const t=String(text||'');
  if(!t.trim())return null;
  if(SELF_HARM_RE.test(t))return CARE_REPLY;                       // supportive answer, not counted as a violation
  for(const rule of POLICY_RULES){
    if(rule.re.some(r=>r.test(t))){starkLogFlag(rule.cat);return POLICY_REPLY;}
  }
  return null;
}

(function(){
  // 1) the AI is told what this user asked it to remember
  const _sp=systemPrompt;
  systemPrompt=function(){
    const m=memLoad();
    return _sp()+(m.length?'\n\nLONG-TERM MEMORY about this user (things they asked you to remember; treat as true, use naturally, do not recite unless asked, never invent more):\n'+m.map(x=>'- '+x.text).join('\n'):'')
      +'\nThis user\'s earlier conversations are part of the chat history you can see; refer back to them naturally when it helps.';
  };

  // 2) "remember …", "what do you remember about me", "forget …"
  const _cd=controlDashboard;
  controlDashboard=function(command,source){
    const raw=String(command||'').trim().replace(/[.!]+$/,'');
    let m;
    if((m=raw.match(/^(?:please\s+)?remember(?:\s+that|\s+this)?[:,]?\s+(.{3,300})$/i))){
      const list=memLoad();
      list.push({t:Date.now(),text:m[1].trim()});memSave(list);
      return 'Got it — I’ll remember that.';
    }
    if(/^(?:what|tell me what)(?:'s| do| did)?\s+you\s+(?:remember|know)\s+about\s+me\??$/i.test(raw)||/^(?:show|list)\s+(?:my\s+)?memor(?:y|ies)\??$/i.test(raw)){
      const list=memLoad();
      return list.length?('Here is what I remember about you:\n'+list.map((x,i)=>(i+1)+'. '+x.text).join('\n')):'I don’t have anything saved about you yet. Say “remember that …” and I’ll keep it.';
    }
    if(/^(?:please\s+)?forget\s+(?:everything|all(?:\s+of\s+it)?|all\s+(?:my\s+)?memor(?:y|ies))$/i.test(raw)){
      memSave([]);return 'Done — I’ve cleared everything I remembered about you.';
    }
    if((m=raw.match(/^(?:please\s+)?forget\s+(?:that\s+|about\s+)?(.{2,200})$/i))&&!/^it$/i.test(m[1].trim())){
      const term=m[1].trim().toLowerCase(),list=memLoad(),keep=list.filter(x=>!x.text.toLowerCase().includes(term));
      if(keep.length===list.length)return 'I don’t have anything saved about “'+m[1].trim()+'”.';
      memSave(keep);return 'Okay — I’ve forgotten '+(list.length-keep.length)+' item'+(list.length-keep.length>1?'s':'')+' about that.';
    }
    return _cd.apply(this,arguments);
  };

  // 3) the content policy sits outermost, so refused text is never saved, searched or opened
  const _cd2=controlDashboard;
  controlDashboard=function(command,source){
    const blocked=starkModerate(command);
    if(blocked)return blocked;
    return _cd2.apply(this,arguments);
  };
  const _ai=askOpenAI;
  askOpenAI=async function(q){const b=starkModerate(q);if(b)return b;return _ai.apply(this,arguments);};
  const _tv=askTavily;
  askTavily=async function(q){const b=starkModerate(q);if(b)return b;return _tv.apply(this,arguments);};
})();

/* ======================================================================
   ACCOUNTS, SIGN IN, VOICE ID, LOCK SCREEN, MASTER CONSOLE
   - Register: name, user ID (5+ chars, any characters), password (5+), then Voice ID.
   - Sign in: user ID + password (or Voice ID).
   - Lock: choose Password or Voice ID in one panel, each with a Back button.
   - Master ID: built in; can see user IDs, the user count and whether a user
     made blocked (explicit / restricted) requests — never their data.
   ====================================================================== */
(function(){
  const $i=id=>document.getElementById(id);
  const screen=$i('authScreen'),msgEl=$i('authMsg');
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const MIN_ID=5,MIN_PW=5;
  // The master ID is not written in the code or saved while signed out: only a one-way hash of it is kept.
  const MASTER_SALT='d2bc5369f9ee96c7612ab98d7f731bcd',MASTER_HASH='3cc302b91abf77c45ec9e15e38cd4c36fda473c381c436fa31d36c4ca4da8727',MASTER_ID_HASH='12d3e8fe01f2a7cb7d1aec1c16772ccbbeb67b1fa5013a34418099058488ea7c';
  const MASTER_KEY='%master';   // internal storage name; encodeURIComponent can never produce it from typed text
  const idKey=id=>encodeURIComponent(String(id).trim().toLowerCase());
  const idHash=k=>starkSha256(MASTER_SALT+k);
  try{   // move a master account saved by an earlier version to the internal name
    const stored=JSON.parse(REAL_LS.getItem('starkAccounts')||'{}');
    const named=REAL_LS.getItem('starkMasterUserId');
    const oldKey=Object.keys(stored).find(k=>k!==MASTER_KEY&&(stored[k].salt===MASTER_SALT||(named&&k===idKey(named))));
    if(oldKey){
      const old=stored[oldKey];
      [REAL_LS,REAL_SS].forEach(st=>{
        const from='stark:u:'+oldKey+':',to='stark:u:'+MASTER_KEY+':';
        keysWithPrefix(st,from).forEach(k=>{st.setItem(to+k.slice(from.length),st.getItem(k));st.removeItem(k);});
      });
      const move=(st,k)=>{if(st.getItem(k)===oldKey){st.setItem(k,MASTER_KEY);REAL_LS.setItem('starkMasterSession',old.id||'');}};
      move(REAL_SS,'starkSessionUser');move(REAL_LS,'starkKeepUser');
      const keep=JSON.parse(REAL_LS.getItem('starkKeep')||'null');
      if(keep&&keep.u===oldKey){keep.u=MASTER_KEY;REAL_LS.setItem('starkKeep',JSON.stringify(keep));REAL_LS.setItem('starkMasterSession',old.id||'');}
      if(idKey(REAL_LS.getItem('starkLastUser')||'')===oldKey)REAL_LS.removeItem('starkLastUser');
      const flags=JSON.parse(REAL_LS.getItem('starkFlags')||'{}');
      if(flags[oldKey]){flags[MASTER_KEY]=flags[oldKey];delete flags[oldKey];REAL_LS.setItem('starkFlags',JSON.stringify(flags));}
      const facts=REAL_LS.getItem('starkFacts:'+oldKey);
      if(facts!==null){REAL_LS.setItem('starkFacts:'+MASTER_KEY,facts);REAL_LS.removeItem('starkFacts:'+oldKey);}
      stored[MASTER_KEY]=Object.assign({},old,{idHash:idHash(oldKey)});delete stored[MASTER_KEY].id;delete stored[oldKey];
      REAL_LS.setItem('starkAccounts',JSON.stringify(stored));
      ACTIVE_USER=REAL_SS.getItem('starkSessionUser')||'';
    }
    REAL_LS.removeItem('starkMasterUserId');
  }catch(_){}
  const MASTER={name:'Ram Kumar',salt:MASTER_SALT,hash:MASTER_HASH};
  // what a typed user ID refers to: the master's internal name, or the ID itself
  const keyFor=id=>{
    let want=MASTER_ID_HASH;try{want=JSON.parse(REAL_LS.getItem('starkAccounts')||'{}')[MASTER_KEY].idHash||want;}catch(_){}
    return idHash(idKey(id))===want?MASTER_KEY:idKey(id);
  };
  const BAD_KEYS=['__proto__','constructor','prototype'];
  const validId=id=>{const t=String(id).trim();return t.length>=MIN_ID&&t.length<=40&&!BAD_KEYS.includes(idKey(t));};
  const pwFor=(key,pw)=>key===MASTER_KEY?String(pw).trim():String(pw);   // the master password ignores stray spaces
  const isMaster=()=>ACTIVE_USER===MASTER_KEY;
  function getAccounts(){
    let a={};
    try{const r=JSON.parse(REAL_LS.getItem('starkAccounts')||'{}');if(r&&typeof r==='object'&&!Array.isArray(r))a=r;}catch(_){}
    if(!own(a,MASTER_KEY))a[MASTER_KEY]={name:MASTER.name,salt:MASTER.salt,hash:MASTER.hash,created:0};
    a[MASTER_KEY].id=REAL_LS.getItem('starkMasterSession')||'';   // known only while the master is logged in
    a[MASTER_KEY].salt=MASTER.salt;
    a[MASTER_KEY].hash=MASTER.hash;
    return a;
  }
  const setAccounts=a=>REAL_LS.setItem('starkAccounts',JSON.stringify(a,(k,v)=>k===MASTER_KEY&&v?Object.assign({},v,{id:undefined}):v));
  const recId=r=>(r&&(r.id||r.name))||'';
  const regularCount=a=>Object.keys(a).filter(k=>k!==MASTER_KEY).length;
  let unlocked=false,view='login',pending=null,enrollMode='register',enrolling=false,historyRestored=false;
  const fails={};

  function say(text,kind){if(!msgEl)return;msgEl.textContent=text||'';msgEl.className=kind||'';}
  function setView(v){
    view=v;
    const locked3=(v==='locked'||v==='lockPass'||v==='lockVoice');
    if(v!=='lockVoice'&&window.vpCancel)window.vpCancel();
    screen.querySelectorAll('[data-view]').forEach(el=>{el.hidden=!el.dataset.view.split(' ').includes(v);});
    $i('tabLogin').classList.toggle('on',v==='login');
    $i('tabRegister').classList.toggle('on',v==='register');
    $i('authTabs').hidden=(locked3||v==='enroll');
    const accs=getAccounts(),acc=own(accs,ACTIVE_USER)?accs[ACTIVE_USER]:null,name=acc?acc.name:'';
    $i('authAvatar').hidden=!locked3;
    if(locked3)$i('authAvatarLetter').textContent=(name||'S').charAt(0).toUpperCase();
    if(v==='locked'){
      $i('authTitle').textContent='Welcome back, '+name;
      $i('authSub').textContent='STARK is locked. Choose how you want to unlock it.';
      $i('authTag').textContent='SESSION LOCKED';
      $i('chooseVoice').classList.toggle('dim',!(typeof vpLoad==='function'&&vpLoad(ACTIVE_USER)));
    }else if(v==='lockPass'){
      $i('authTitle').textContent='Enter your password';
      $i('authSub').textContent='Unlocking STARK for '+name+'.';
      $i('authTag').textContent='PASSWORD UNLOCK';
    }else if(v==='lockVoice'){
      $i('authTitle').textContent='Say “Hey Stark”';
      $i('authSub').textContent='Speak in your own voice. STARK checks that it matches your Voice ID.';
      $i('authTag').textContent='VOICE ID UNLOCK';
    }else if(v==='register'){
      $i('authTitle').textContent='Create your account';
      $i('authSub').textContent=regularCount(accs)?'Tell STARK your name, pick a user ID and a password. Next you can set up an optional Voice ID.':'First time here? Create your account. Your current STARK data will be saved to it. Next you can set up an optional Voice ID.';
      $i('authTag').textContent='NEW USER REGISTRATION';
    }else if(v==='enroll'){
      $i('authTitle').textContent='Set up your Voice ID (optional)';
      $i('authSub').textContent='Optional. STARK can learn your voice so you can unlock it by speaking. Tap start, then say “Hey Stark” in your normal voice when prompted — six times — or skip and set it up later in Settings.';
      $i('authTag').textContent='VOICE ID SETUP';
      $i('enrollPrompt').textContent='Tap START, then say “Hey Stark” when prompted.';
      $i('enrollStart').disabled=false;$i('enrollStart').textContent='START VOICE ID';
      $i('enrollDots').querySelectorAll('i').forEach(d=>d.classList.remove('on'));
      $i('enrollBack').textContent=enrollMode==='register'?'← Back to my details':'Sign out';
    }else{
      $i('authTitle').textContent='Sign in';
      $i('authSub').textContent='Sign in with your user ID + password, or with your Voice ID alone.';
      $i('authTag').textContent='SECURE ACCESS TERMINAL';
    }
    say('');
    if(window.vpRefreshLockHint)window.vpRefreshLockHint();
    setTimeout(()=>{const f={login:'loginUser',register:'regName',lockPass:'lockPass'}[v];const el=f&&$i(f);if(el){if(v==='login'&&el.value)$i('loginPass').focus();else el.focus();}},30);
  }
  window.__authSetView=setView;

  function restoreHistory(messages){
    if(historyRestored||!messages||messages.children.length>1)return;
    historyRestored=true;
    try{
      const hist=JSON.parse(STORE.getItem('starkChatLog')||'[]').filter(m=>m&&typeof m.text==='string').slice(-14);
      if(!hist.length)return;
      const frag=document.createDocumentFragment();
      const dv=document.createElement('div');dv.className='msgDivider';dv.textContent='EARLIER CONVERSATION';frag.appendChild(dv);
      hist.forEach(m=>{const d=document.createElement('div');d.className='msg '+(m.r==='user'?'user':'ai');d.style.whiteSpace='pre-wrap';d.textContent=m.text;frag.appendChild(d);});
      const dv2=document.createElement('div');dv2.className='msgDivider';dv2.textContent='NOW';frag.appendChild(dv2);
      messages.insertBefore(frag,messages.firstChild);
    }catch(_){}
  }
  function showApp(){
    if(deviceCheckIn()){signOut();return;}   // this device was removed from the account on another device
    unlocked=true;
    document.body.classList.remove('password-locked');
    screen.hidden=true;
    try{REAL_SS.removeItem('starkLocked');}catch(_){}
    ['loginPass','regPass','regPass2','lockPass'].forEach(id=>{const e=$i(id);if(e)e.value='';});
    if(typeof window.stopVoice==='function')window.stopVoice(false);
    try{STORE.setItem('starkName','STARK');}catch(_){}
    const status=$i('status');if(status)status.textContent='SYSTEM READY · AWAITING COMMAND';
    const accs=getAccounts(),acc=own(accs,ACTIVE_USER)?accs[ACTIVE_USER]:null;
    const display=(acc&&acc.name)||STORE.getItem('starkUser')||'Commander';
    try{STORE.setItem('starkUser',display);}catch(_){}   // the name shown everywhere (and in Settings) is the account's user name
    const pn=$i('profileName');if(pn)pn.textContent=display;
    if(isMaster()){const mb=$i('masterBtn');if(mb)mb.hidden=false;}
    else{document.querySelector('#detUserId .acctNote')?.remove();const mb=$i('masterBtn');if(mb)mb.remove();const mm=$i('masterModal');if(mm)mm.remove();}   // the master console exists only for the master ID
    const messages=$i('messages');
    let kind='';try{kind=REAL_SS.getItem('starkJustLoggedIn')||'';REAL_SS.removeItem('starkJustLoggedIn');}catch(_){}
    if(messages){
      window.__skipChatLog=true;
      if(window.chatInit)window.chatInit();
      if(!window.__greeted){
        window.__greeted=true;
        const text=kind==='new'?('Welcome aboard, '+display+'. Your account is ready. Systems are online.'):(window.starkBriefing?window.starkBriefing():('Good day, '+display+'. Systems are online.'));
        addMsg(text);
      }
      window.__skipChatLog=false;
    }
    if(window.starkStartServices)window.starkStartServices();
    try{if(window.StarkSync)window.StarkSync.start();}catch(_){}
    if(typeof window.updateClock==='function')window.updateClock();
    if(typeof window.showToast==='function')window.showToast(kind==='new'?'Account created. Welcome, '+display+'!':'Signed in as '+display);
  }
  // Voice ID is mandatory for every user account (the master sets theirs in Settings).
  function afterAuth(){
    showApp();   // Voice ID is optional
  }
  function unlock(){afterAuth();}
  function relock(){
    if(!unlocked)return;
    unlocked=false;
    try{REAL_SS.setItem('starkLocked','1');}catch(_){}
    document.body.classList.add('password-locked');
    screen.hidden=false;
    const mm=$i('masterModal');if(mm)mm.classList.remove('show');
    if(typeof window.stopVoice==='function')window.stopVoice(false);
    const status=$i('status');if(status)status.textContent='SYSTEM LOCKED · AUTHENTICATION REQUIRED';
    setView('locked');
  }
  function completeLogin(key,kind,how){
    try{   // bookkeeping the master console shows: when, how, how many times — and failed tries since the last success
      const all=getAccounts();
      if(own(all,key)){const r=all[key];r.lastLogin=Date.now();r.lastMethod=how||'password';r.logins=(r.logins||0)+1;r.failsSince=0;setAccounts(all);}
    }catch(_){}
    try{
      REAL_SS.setItem('starkSessionUser',key);REAL_SS.removeItem('starkLocked');REAL_SS.setItem('starkSessionAt',String(Date.now()));
      REAL_SS.setItem('starkJustLoggedIn',kind||'back');
      const a=getAccounts()[key];if(a&&key!==MASTER_KEY)REAL_LS.setItem('starkLastUser',recId(a));
    }catch(_){}
    location.reload();   // reload so every panel loads this user's own data
  }
  function signOut(){
    try{if(window.StarkSync)window.StarkSync.logout();}catch(_){}
    try{REAL_SS.removeItem('starkSessionUser');REAL_SS.removeItem('starkLocked');REAL_SS.removeItem('starkJustLoggedIn');REAL_LS.removeItem('starkKeepUser');REAL_LS.removeItem('starkMasterSession');}catch(_){}
    location.reload();
  }
  function lockedOut(k){
    const f=fails[k];
    if(f&&f.until>Date.now()){starkErrorSound();say('Too many wrong passwords. Try again in '+Math.ceil((f.until-Date.now())/1000)+'s.','err');return true;}
    return false;
  }
  function wrong(k,text){
    try{const all=getAccounts();if(own(all,k)){const r=all[k];r.failsSince=(r.failsSince||0)+1;r.failsTotal=(r.failsTotal||0)+1;r.lastFail=Date.now();setAccounts(all);}}catch(_){}
    const f=fails[k]||(fails[k]={n:0,until:0});
    starkErrorSound();
    f.n++;
    if(f.n>=5){f.n=0;f.until=Date.now()+30000;say('Too many wrong passwords. Locked for 30 seconds.','err');}
    else say(text,'err');
  }
  function migrateLegacy(key){
    ['starkTasks','starkSchedule','starkHistory','starkLiveKB','starkVoiceStrict'].forEach(k=>{
      const v=REAL_LS.getItem(k);if(v!==null&&REAL_LS.getItem(userKey(key,k))===null)REAL_LS.setItem(userKey(key,k),v);
    });
    const n=REAL_SS.getItem('starkQuickNotes');
    if(n!==null&&REAL_SS.getItem(userKey(key,'starkQuickNotes'))===null)REAL_SS.setItem(userKey(key,'starkQuickNotes'),n);
  }
  const verifyPw=(key,pw)=>{const a=getAccounts();return own(a,key)&&authHash(pwFor(key,pw),a[key].salt)===a[key].hash;};
  window.starkVerifyPassword=pw=>verifyPw(ACTIVE_USER,pw);

  // ---- sign in / register / lock ----
  $i('loginForm').addEventListener('submit',e=>{
    e.preventDefault();
    const id=$i('loginUser').value.trim(),key=keyFor(id),pw=$i('loginPass').value;
    if(!id||!pw){say('Enter your user ID and password.','err');return;}
    if(lockedOut(key))return;
    if(verifyPw(key,pw)){if(key===MASTER_KEY)REAL_LS.setItem('starkMasterSession',id);completeLogin(key,'back');return;}
    const SY=window.StarkSync;
    if(SY&&SY.enabledUrl()&&key!==MASTER_KEY){   // maybe a new device, or the password was changed on another device
      say('Checking the sync server…');
      SY.remoteLogin(id,key,pw).then(r=>{
        if(r&&r.ok){window.StarkAcct.addRemoteAccount(key,r.account);say('');completeLogin(key,'back');}
        else if(r&&r.reason==='unreachable'&&!own(getAccounts(),key))say('Cannot reach the sync server, and this device does not know that user ID yet.','err');
        else if(r&&r.reason==='too-many')say('Too many wrong passwords. Try again in '+((r&&r.wait)||30)+' seconds.','err');
        else wrong(key,'Incorrect user ID or password.');
      });
      return;
    }
    wrong(key,'Incorrect user ID or password.');
  });
  $i('registerForm').addEventListener('submit',e=>{
    e.preventDefault();
    const name=$i('regName').value.trim(),id=$i('regUser').value.trim(),key=keyFor(id),pw=$i('regPass').value,pw2=$i('regPass2').value;
    const accs=getAccounts();
    if(!name){say('Please enter your name.','err');return;}
    if(name.length>40){say('Your name can be at most 40 characters.','err');return;}
    if(id.length<MIN_ID){say('Your user ID must be at least '+MIN_ID+' characters.','err');return;}
    if(!validId(id)){say('That user ID is not allowed (max 40 characters).','err');return;}
    if(own(accs,key)){say('That user ID is already taken. Pick another or sign in.','err');return;}
    if(pw.length<MIN_PW){say('Your password must be at least '+MIN_PW+' characters.','err');return;}
    if(pw!==pw2){say('The two passwords do not match.','err');return;}
    const go=()=>{pending={name,id,key,pw};enrollMode='register';setView('enroll');};
    const SY=window.StarkSync;
    if(SY&&SY.enabledUrl()){say('Checking the sync server…');SY.keyExists(key).then(x=>{if(x===true)say('That user ID is already taken. Pick another or sign in.','err');else{say('');go();}});return;}
    go();
  });
  $i('lockForm').addEventListener('submit',e=>{
    e.preventDefault();
    const pw=$i('lockPass').value;
    if(!pw){say('Enter your password.','err');return;}
    if(lockedOut(ACTIVE_USER))return;
    if(!verifyPw(ACTIVE_USER,pw)){wrong(ACTIVE_USER,'Incorrect password.');$i('lockPass').select();return;}
    unlock();
  });
  // lock panel: pick one method, with Back to change your mind
  $i('chooseWord').addEventListener('click',()=>{setView('lockPass');});
  $i('chooseVoice').addEventListener('click',()=>{setView('lockVoice');if(window.voiceUnlockAttempt)window.voiceUnlockAttempt();});
  $i('backFromPass').addEventListener('click',()=>{$i('lockPass').value='';setView('locked');});
  $i('backFromVoice').addEventListener('click',()=>{setView('locked');});

  function finishRegistration(profile){
    const {name,id,key,pw}=pending||{};
    const accs=getAccounts();
    if(!key||own(accs,key)){say('That user ID is no longer available. Go back and pick another.','err');setView('register');return;}
    const first=regularCount(accs)===0,salt=authSalt();
    accs[key]={id,name,salt,hash:authHash(pw,salt),created:Date.now()};
    setAccounts(accs);
    if(first)migrateLegacy(key);
    REAL_LS.setItem(userKey(key,'starkUser'),name);
    if(profile)REAL_LS.setItem(userKey(key,'starkVoiceprint'),JSON.stringify(profile));
    pending=null;
    completeLogin(key,'new');
  }
  $i('enrollSkip').addEventListener('click',()=>{if(enrolling)return;finishRegistration(null);});
  // ---- Voice ID enrolment (optional) ----
  $i('enrollStart').addEventListener('click',async()=>{
    if(enrolling)return;
    enrolling=true;const btn=$i('enrollStart');btn.disabled=true;btn.textContent='LISTENING…';say('');
    const dots=[...$i('enrollDots').querySelectorAll('i')];dots.forEach(d=>d.classList.remove('on'));
    try{
      const samples=await vpCollectSamples(t=>{$i('enrollPrompt').textContent=t;},i=>{if(dots[i-1])dots[i-1].classList.add('on');});
      const profile=vpBuildProfile(samples);
      if(enrollMode==='register'){
        finishRegistration(profile);
      }else{
        STORE.setItem('starkVoiceprint',JSON.stringify(profile));
        showApp();
      }
    }catch(err){
      say(err&&err.name==='NotAllowedError'?'Microphone permission was denied. Allow it in the address bar, then try again.':((err&&err.message)||'Voice ID setup failed. Try again.'),'err');
      $i('enrollPrompt').textContent='Tap START to try again.';
      btn.disabled=false;btn.textContent='START VOICE ID';
    }finally{enrolling=false;}
  });
  $i('enrollBack').addEventListener('click',()=>{
    if(enrolling)return;
    if(enrollMode==='register')setView('register');else signOut();
  });

  $i('tabLogin').addEventListener('click',()=>setView('login'));
  $i('tabRegister').addEventListener('click',()=>setView('register'));
  $i('authSwitch').addEventListener('click',signOut);
  screen.querySelectorAll('.eye').forEach(b=>b.addEventListener('click',()=>{
    const t=$i(b.dataset.eye);if(!t)return;
    const show=t.type==='password';t.type=show?'text':'password';b.textContent=show?'🙈':'👁';
  }));
  $i('regPass').addEventListener('input',()=>{
    const p=$i('regPass').value;let sc=0;
    if(p.length>=MIN_PW)sc++;if(p.length>=12)sc++;if(/[A-Z]/.test(p)&&/[a-z]/.test(p))sc++;if(/\d/.test(p)&&/[^A-Za-z0-9]/.test(p))sc++;
    $i('pwStrength').dataset.s=p?String(p.length<MIN_PW?1:Math.max(1,sc)):'0';
    $i('pwStrengthText').textContent=p?(p.length<MIN_PW?'Too short':['','Okay','Good','Strong','Strong'][Math.max(1,sc)]):'';
  });
  $i('loginUser').addEventListener('input',()=>{if(window.vpRefreshLockHint)window.vpRefreshLockHint();});

  // ---- account file: export / import (data belongs to the user ID, not the browser) ----
  function keysWithPrefix(store,prefix){const out=[];for(let i=0;i<store.length;i++){const k=store.key(i);if(k&&k.startsWith(prefix))out.push(k);}return out;}
  const fileSafe=n=>String(n).replace(/[^A-Za-z0-9_.@-]/g,'_');
  window.starkExportData=function(){
    const accs=getAccounts();if(!own(accs,ACTIVE_USER)||isMaster())return;
    const acc=accs[ACTIVE_USER],prefix='stark:u:'+ACTIVE_USER+':',data={},notes={};
    keysWithPrefix(REAL_LS,prefix).forEach(k=>{data[k.slice(prefix.length)]=REAL_LS.getItem(k);});
    keysWithPrefix(REAL_SS,prefix).forEach(k=>{notes[k.slice(prefix.length)]=REAL_SS.getItem(k);});
    const payload={format:'stark-account',version:2,exported:new Date().toISOString(),account:{id:recId(acc),name:acc.name,salt:acc.salt,hash:acc.hash,created:acc.created||Date.now()},data,notes};
    const blob=new Blob([JSON.stringify(payload)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fileSafe(recId(acc))+'.stark.json';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    return a.download;
  };
  function writeUserData(key,p){
    const prefix='stark:u:'+key+':';
    const localDevs=readDevs(key);   // this browser's own device list survives the import (merged below)
    keysWithPrefix(REAL_LS,prefix).forEach(k=>REAL_LS.removeItem(k));
    keysWithPrefix(REAL_SS,prefix).forEach(k=>REAL_SS.removeItem(k));
    Object.entries(p.data).forEach(([k,v])=>{if(/^stark[A-Za-z0-9_]*$/.test(k)&&typeof v==='string'&&!GLOBAL_KEYS.has(k)&&k!=='starkSyncMeta')REAL_LS.setItem(prefix+k,v);});
    Object.entries(p.notes||{}).forEach(([k,v])=>{if(/^stark[A-Za-z0-9_]*$/.test(k)&&typeof v==='string')REAL_SS.setItem(prefix+k,v);});
    try{const fd=(p.data&&typeof p.data[DEV_KEY]==='string')?JSON.parse(p.data[DEV_KEY]):{};saveDevs(key,mergeDevs(localDevs,fd||{}));}catch(_){saveDevs(key,localDevs);}
  }
  function importPayload(text,fromLogin,confirmed){
    let p;try{p=JSON.parse(text);}catch(_){throw new Error('That file is not a STARK account file.');}
    if(!p||p.format!=='stark-account'||!p.account||typeof p.account.name!=='string'||typeof p.account.salt!=='string'||!/^[0-9a-f]{64}$/.test(String(p.account.hash))||!p.data||typeof p.data!=='object')throw new Error('That file is not a valid STARK account file.');
    const id=String(p.account.id||p.account.name).trim(),key=keyFor(id);
    if(!id||id.length>40||BAD_KEYS.includes(key))throw new Error('The user ID inside the file is not valid.');
    if(key===MASTER_KEY)throw new Error('The master account cannot be restored from a file.');
    const accs=getAccounts();
    if(own(accs,key)){
      // never let a file take over an account that already exists here
      const same=accs[key].hash===p.account.hash;
      if(!(same||(!fromLogin&&key===ACTIVE_USER)))throw new Error('This browser already has the user ID “'+id+'” with a different password. Sign in to it instead.');
      if(!confirmed){const e=new Error('confirm');e.confirmReplace=id;throw e;}   // the caller asks in the app's own dialog
      writeUserData(key,p);   // credentials stay as they are here
      return {key,id,name:accs[key].name};
    }
    writeUserData(key,p);
    accs[key]={id,name:String(p.account.name).trim().slice(0,40)||id,salt:p.account.salt,hash:p.account.hash,created:p.account.created||Date.now()};
    setAccounts(accs);
    return {key,id,name:accs[key].name};
  }
  window.starkImportFile=function(file,fromLogin){
    const report=(t,kind)=>{if(fromLogin)say(t,kind);else{const o=$i('dataFileMsg');if(o){o.textContent=t;o.className='acctMsg'+(kind==='err'?'':' ok');}}};
    if(!file)return;
    if(file.size>8*1024*1024){report('That file is too large to be a STARK account file.','err');return;}
    const r=new FileReader();
    r.onerror=()=>report('Could not read that file.','err');
    const go=confirmed=>{
      try{
        const res=importPayload(String(r.result||''),fromLogin,confirmed);
        if(!res)return;
        if(fromLogin){setView('login');$i('loginUser').value=res.id;say('Account “'+res.id+'” restored from the file. Sign in with its password.');$i('loginPass').focus();}
        else if(res.key===ACTIVE_USER){location.reload();}
        else report('Account “'+res.id+'” was added on this browser.','ok');
      }catch(err){
        if(err&&err.confirmReplace){starkAsk('Replace the saved data of “'+err.confirmReplace+'” on this browser with the file?',{danger:true,ok:'Replace'}).then(yes=>{if(yes)go(true);});return;}
        report(err.message,'err');
      }
    };
    r.onload=()=>go(false);
    r.readAsText(file);
  };
  $i('importBtn').addEventListener('click',()=>$i('importFile').click());
  $i('importFile').addEventListener('change',e=>{window.starkImportFile(e.target.files[0],true);e.target.value='';});


  // ---- logged-in devices -------------------------------------------------------------------------------------
  // STARK has no server: accounts live in each browser and travel between devices as the account data file.
  // So the device list is kept INSIDE the account's own data (key starkDevices): every device writes itself into it when it
  // opens the account, and the list merges whenever an account data file is restored. "Remove" marks a device as removed; the
  // removed device is signed out the next time it opens an account file that carries that mark (or any time it loads one).
  const DEV_KEY='starkDevices',DEV_ID_RE=/^[0-9a-f]{16}$/;
  function devRand(){try{const a=new Uint8Array(8);crypto.getRandomValues(a);return Array.from(a,b=>('0'+b.toString(16)).slice(-2)).join('');}catch(_){return(Math.random().toString(16).slice(2)+Math.random().toString(16).slice(2)+'0000000000000000').slice(0,16);}}
  function thisDeviceId(){
    let id='';
    try{id=REAL_LS.getItem('starkDeviceId')||'';if(!DEV_ID_RE.test(id)){id=devRand();REAL_LS.setItem('starkDeviceId',id);}}
    catch(_){id=window.__starkTmpDev||(window.__starkTmpDev=devRand());}
    return id;
  }
  function deviceLabel(){
    const ua=navigator.userAgent||'';let os='Unknown system',br='Browser',kind='Computer';
    if(/Windows/i.test(ua))os='Windows';else if(/Android/i.test(ua))os='Android';else if(/iPhone|iPad|iPod/i.test(ua))os='iOS';else if(/Mac OS X|Macintosh/i.test(ua))os=(navigator.maxTouchPoints>1?'iPadOS':'macOS');else if(/CrOS/i.test(ua))os='ChromeOS';else if(/Linux/i.test(ua))os='Linux';
    if(/Edg\//i.test(ua))br='Edge';else if(/OPR\/|Opera/i.test(ua))br='Opera';else if(/SamsungBrowser/i.test(ua))br='Samsung Internet';else if(/Firefox|FxiOS/i.test(ua))br='Firefox';else if(/Chrome|CriOS|Chromium/i.test(ua))br='Chrome';else if(/Safari/i.test(ua))br='Safari';
    if(/iPhone|iPod/i.test(ua)||(/Android/i.test(ua)&&/Mobile/i.test(ua)))kind='Phone';else if(/iPad/i.test(ua)||os==='iPadOS'||(/Android/i.test(ua)&&!/Mobile/i.test(ua)))kind='Tablet';
    let app='';try{if(/^(chrome|moz)-extension:$/.test(location.protocol))app='STARK extension';else if(String(location.port)==='48765')app='STARK desktop app';}catch(_){}
    return{kind,text:(app||br)+' on '+os};
  }
  const isObj=o=>o&&typeof o==='object'&&!Array.isArray(o);
  function readDevs(key){let d={};try{d=JSON.parse(REAL_LS.getItem(userKey(key,DEV_KEY))||'{}')||{};}catch(_){}return{devices:isObj(d.devices)?d.devices:{},revoked:isObj(d.revoked)?d.revoked:{}};}
  function saveDevs(key,d){try{REAL_LS.setItem(userKey(key,DEV_KEY),JSON.stringify(d));}catch(_){}}
  function mergeDevs(a,b){   // union of two lists; the newest information about each device wins; removals stay until the device signs in again
    const out={devices:{},revoked:{}};
    [a||{},b||{}].forEach(x=>{
      if(isObj(x.devices))Object.entries(x.devices).forEach(([id,v])=>{
        if(!DEV_ID_RE.test(id)||!isObj(v))return;
        const rec={label:String(v.label||'Device').slice(0,60),kind:String(v.kind||'').slice(0,12),first:Number(v.first)||0,last:Number(v.last)||0,since:Number(v.since)||0},cur=out.devices[id];
        if(!cur)out.devices[id]=rec;
        else{const keep=rec.last>cur.last?rec:cur;keep.first=Math.min(cur.first||rec.first,rec.first||cur.first)||keep.first;keep.since=Math.max(cur.since,rec.since);out.devices[id]=keep;}
      });
      if(isObj(x.revoked))Object.entries(x.revoked).forEach(([id,t])=>{t=Number(t)||0;if(DEV_ID_RE.test(id)&&t>(out.revoked[id]||0))out.revoked[id]=t;});
    });
    Object.keys(out.revoked).forEach(id=>{   // signed in again after the removal -> back in; otherwise it stays out of the list
      if(out.devices[id]&&out.devices[id].since>out.revoked[id])delete out.revoked[id];else delete out.devices[id];
    });
    return out;
  }
  function deviceCheckIn(){   // returns true when THIS device has been removed from the account
    if(!ACTIVE_USER)return false;
    const id=thisDeviceId(),d=readDevs(ACTIVE_USER),now=Date.now(),rec=d.devices[id];
    let since=0;try{since=Number(REAL_SS.getItem('starkSessionAt'))||0;}catch(_){}
    if(!since){since=(rec&&rec.since)||now;try{REAL_SS.setItem('starkSessionAt',String(since));}catch(_){}}   // a session that began before this feature
    const t=Number(d.revoked[id])||0;
    if(t&&t>since){
      try{REAL_SS.setItem('starkAuthNotice','This device was removed from your account on another device. Sign in again to keep using it here.');}catch(_){}
      return true;
    }
    if(t)delete d.revoked[id];
    const lab=deviceLabel();
    d.devices[id]={label:lab.text,kind:lab.kind,first:(rec&&rec.first)||now,last:now,since};
    saveDevs(ACTIVE_USER,d);
    return false;
  }
  function devMsg(t,ok){const o=$i('devMsg');if(o){o.textContent=t||'';o.className='acctMsg'+(ok?' ok':'');}}
  const syncOn=()=>!!(window.StarkSync&&window.StarkSync.active());
  window.starkRenderDevices=function(){
    const box=$i('devList');if(!box)return;
    box.textContent='';
    if(!ACTIVE_USER)return;
    const live=syncOn(),me=thisDeviceId();
    const note=$i('devNote');
    if(note)note.textContent=live?'Devices signed in to this user ID right now. Remove a device to sign it out — it is signed out within seconds.':'Devices that have signed in to this user ID. Remove a device to sign it out. Without a sync server a removal reaches that device the next time it receives this account’s data file (Account data file → Save file here, then Restore on the other device).';
    let rows;
    if(live)rows=window.StarkSync.devices().map(v=>({id:v.id,label:v.label,kind:v.kind,last:v.last,state:v.status}));
    else{const d=readDevs(ACTIVE_USER);rows=Object.keys(d.devices).map(id=>({id,label:d.devices[id].label,kind:d.devices[id].kind,last:d.devices[id].last,state:'active'}));}
    rows.sort((x,y)=>x.id===me?-1:y.id===me?1:(y.last||0)-(x.last||0));
    rows.forEach(v=>{
      const row=document.createElement('div');row.className='devRow';
      const info=document.createElement('div');info.className='devInfo';
      const nm=document.createElement('div');nm.className='devName';
      if(v.kind){const k=document.createElement('span');k.textContent=v.kind;nm.appendChild(k);nm.appendChild(document.createTextNode(' · '));}
      const lb=document.createElement('span');lb.className='devLabel';lb.setAttribute('data-no-i18n','');lb.textContent=v.label||'Device';nm.appendChild(lb);
      if(v.id===me){const tg=document.createElement('span');tg.className='devTag';tg.textContent='This device';nm.appendChild(tg);}
      const meta=document.createElement('div');meta.className='devMeta';
      const code=document.createElement('span');code.setAttribute('data-no-i18n','');code.textContent='#'+v.id.slice(-4).toUpperCase();
      const st=document.createElement('span');
      st.textContent=v.id===me?'active now':(v.state==='signed-out'?'signed out':'last active');
      meta.appendChild(code);meta.appendChild(document.createTextNode(' · '));meta.appendChild(st);
      if(v.id!==me&&v.state!=='signed-out'){meta.appendChild(document.createTextNode(' '));const ag=document.createElement('span');ag.textContent=v.last?ago(v.last):'never';meta.appendChild(ag);}
      info.appendChild(nm);info.appendChild(meta);row.appendChild(info);
      if(v.id!==me){
        const bt=document.createElement('button');bt.type='button';bt.className='actionBtn delete';bt.textContent='Remove';
        bt.addEventListener('click',()=>window.starkRemoveDevice(v.id));row.appendChild(bt);
      }
      box.appendChild(row);
    });
    if(rows.length<2){const n=document.createElement('div');n.className='acctNote';n.textContent='No other device has signed in to this user ID yet.';box.appendChild(n);}
  };
  if(window.StarkSync)window.StarkSync.onChange(()=>{const d=$i('detDevices');if(d&&d.open)window.starkRenderDevices();});
  window.starkRemoveDevice=function(id){
    if(!ACTIVE_USER||!DEV_ID_RE.test(String(id))||id===thisDeviceId())return;
    if(syncOn()){window.StarkSync.removeDevice(id).then(ok=>{window.starkRenderDevices();devMsg(ok?'Removed. It is signed out within a few seconds.':'Could not reach the sync server.',ok);});return;}
    const d=readDevs(ACTIVE_USER);delete d.devices[id];d.revoked[id]=Date.now();saveDevs(ACTIVE_USER,d);
    window.starkRenderDevices();devMsg('Removed. It is signed out when it next receives this account’s data file (Save file here → Restore there).',true);
  };
  window.starkRemoveOtherDevices=function(){
    if(!ACTIVE_USER)return;
    const me=thisDeviceId(),d=readDevs(ACTIVE_USER),others=syncOn()?window.StarkSync.devices().map(x=>x.id).filter(i=>i!==me):Object.keys(d.devices).filter(i=>i!==me);
    if(!others.length){devMsg('There are no other devices.');return;}
    starkAsk(others.length>1?'Remove all '+others.length+' other devices from this account?':'Remove the other device from this account?',{danger:true,ok:'Remove'}).then(yes=>{if(!yes)return;
    if(syncOn()){Promise.all(others.map(i=>window.StarkSync.removeDevice(i))).then(r=>{window.starkRenderDevices();devMsg(r.every(Boolean)?'All other devices removed. Each is signed out within a few seconds.':'Could not reach the sync server.',r.every(Boolean));});return;}
    const now=Date.now();others.forEach(i=>{delete d.devices[i];d.revoked[i]=now;});saveDevs(ACTIVE_USER,d);
    window.starkRenderDevices();devMsg('All other devices removed. Each is signed out when it next receives this account’s data file.',true);
    });
  };
  { const det=$i('detDevices');if(det)det.addEventListener('toggle',()=>{if(det.open){devMsg('');window.starkRenderDevices();if(syncOn())window.StarkSync.syncNow();}}); }

  // ---- Settings: user ID, password, user name ----
  function renameUser(oldKey,newId){
    const newKey=idKey(newId),accs=getAccounts(),old=accs[oldKey];
    if(newKey!==oldKey){
      [REAL_LS,REAL_SS].forEach(st=>{
        const from='stark:u:'+oldKey+':',to='stark:u:'+newKey+':';
        keysWithPrefix(st,from).forEach(k=>{st.setItem(to+k.slice(from.length),st.getItem(k));st.removeItem(k);});
      });
      try{const f=JSON.parse(REAL_LS.getItem('starkFlags')||'{}');if(own(f,oldKey)){f[newKey]=f[oldKey];delete f[oldKey];REAL_LS.setItem('starkFlags',JSON.stringify(f));}}catch(_){}
      delete accs[oldKey];
    }
    accs[newKey]=Object.assign({},old,{id:newId});
    setAccounts(accs);
    try{REAL_SS.setItem('starkSessionUser',newKey);REAL_LS.setItem('starkLastUser',newId);}catch(_){}
    location.reload();
  }
  // The master account keeps its master privileges while its sign-in ID changes.
  function renameMaster(newId){
    const accs=getAccounts();
    accs[MASTER_KEY].idHash=idHash(idKey(newId));
    setAccounts(accs);
    try{REAL_LS.setItem('starkMasterSession',newId);}catch(_){}
    location.reload();
  }
  window.starkChangeUserId=function(){
    const out=$i('chgUserMsg'),set=(t,ok)=>{out.textContent=t;out.className='acctMsg'+(ok?' ok':'');};
    const id=$i('chgUserNew').value.trim(),pw=$i('chgUserPass').value,key=keyFor(id),accs=getAccounts();
    if(!own(accs,ACTIVE_USER)){set('Sign in first.');return;}
    if(id.length<MIN_ID){set('Your user ID must be at least '+MIN_ID+' characters.');return;}
    if(!validId(id)){set('That user ID is not allowed (max 40 characters).');return;}
    if(id===recId(accs[ACTIVE_USER])){set('That is already your user ID.');return;}
    if(key!==ACTIVE_USER&&own(accs,key)){set('That user ID is already taken.');return;}
    if(!verifyPw(ACTIVE_USER,pw)){set('Your current password is incorrect.');return;}
    const doRename=()=>{if(isMaster())renameMaster(id);else renameUser(ACTIVE_USER,id);};
    const SY=window.StarkSync;
    if(!isMaster()&&SY&&SY.active()){
      set('Updating the sync server…');
      SY.rename(key,id).then(r=>{if(r&&r.ok)doRename();else set(r&&r.reason==='taken'?'That user ID is already taken.':'Could not reach the sync server. Connect to it to change the user ID.');});
      return;
    }
    doRename();
  };
  window.starkChangePassword=function(){
    const out=$i('chgPassMsg'),set=(t,ok)=>{out.textContent=t;out.className='acctMsg'+(ok?' ok':'');};
    const cur=$i('chgPassCur').value,n1=$i('chgPassNew').value,n2=$i('chgPassNew2').value,accs=getAccounts();
    if(!own(accs,ACTIVE_USER)){set('Sign in first.');return;}
    if(!verifyPw(ACTIVE_USER,cur)){set('Your old password is incorrect.');return;}
    if(pwFor(ACTIVE_USER,n1).length<MIN_PW){set('The new password must be at least '+MIN_PW+' characters.');return;}
    if(n1!==n2){set('The new password and its confirmation do not match.');return;}
    if(n1===cur){set('The new password is the same as the old one.');return;}
    const salt=authSalt();
    accs[ACTIVE_USER]=Object.assign({},accs[ACTIVE_USER],{salt,hash:authHash(pwFor(ACTIVE_USER,n1),salt)});
    setAccounts(accs);
    try{if(window.StarkSync)window.StarkSync.changePassword(salt,accs[ACTIVE_USER].hash);}catch(_){}
    ['chgPassCur','chgPassNew','chgPassNew2'].forEach(id=>$i(id).value='');
    set('Password changed. Use the new one next time you sign in or unlock.',true);
  };
  // "User name" in Settings is the name STARK calls you; keep the account record in step.
  window.starkSyncUserName=function(){
    const accs=getAccounts();if(!own(accs,ACTIVE_USER))return;
    const n=(STORE.getItem('starkUser')||'').trim().slice(0,40);
    if(n&&accs[ACTIVE_USER].name!==n){accs[ACTIVE_USER]=Object.assign({},accs[ACTIVE_USER],{name:n});setAccounts(accs);}
  };
  window.starkRemoveVoiceId=function(){
    const out=$i('voiceEnrollStatus'),set=t=>{if(out)out.textContent=t;};
    const pw=($i('vidPass')||{}).value||'';
    if(!pw){set('Enter your current password to remove your Voice ID.');return;}
    if(!verifyPw(ACTIVE_USER,pw)){set('Your current password is incorrect.');return;}
    try{STORE.removeItem('starkVoiceprint');}catch(_){}
    $i('vidPass').value='';set('Voice ID removed.');
    if(typeof refreshSettingsInfo==='function')refreshSettingsInfo();
  };
  window.starkDataFileName=()=>{const a=getAccounts();return own(a,ACTIVE_USER)&&!isMaster()?fileSafe(recId(a[ACTIVE_USER]))+'.stark.json':'';};
  window.starkCurrentId=()=>{const a=getAccounts();return own(a,ACTIVE_USER)?recId(a[ACTIVE_USER]):'';};
  window.starkApplyRoleUI=function(){
    const m=isMaster();
    const uid=$i('detUserId');if(uid)uid.hidden=false;
    const df=$i('detDataFile');if(df)df.hidden=m;
    const mr=$i('masterRow');if(mr)mr.hidden=!m;
    const mb=$i('masterBtn');if(mb)mb.hidden=!(m&&unlocked);
  };

  // ---- Master console: account & security details, device/system health — never anyone's tasks, notes, chats or other content ----
  const mEl=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const mDate=t=>t?new Date(t).toLocaleString([], {day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}):'—';
  const mAgo=t=>{if(!t)return 'never';const m=Math.round((Date.now()-t)/60000);if(m<1)return 'just now';if(m<60)return m+' min ago';const h=Math.round(m/60);if(h<48)return h+' h ago';return Math.round(h/24)+' days ago';};
  const mKB=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
  function mUsage(key){   // size only: how many bytes the account's saved data takes — the content is never read
    let n=0;const prefix='stark:u:'+key+':';
    [REAL_LS,REAL_SS].forEach(st=>{for(let i=0;i<st.length;i++){const k=st.key(i);if(k&&k.startsWith(prefix))n+=k.length+(st.getItem(k)||'').length;}});
    return n*2;   // UTF-16
  }
  function mRunMode(){
    const pr=location.protocol,h=location.host;
    if(pr==='file:')return 'Standalone file (opened from disk)';
    if(pr==='chrome-extension:'||pr==='moz-extension:')return 'Browser extension window';
    if(h==='localhost:48765')return 'Desktop app (VB launcher)';
    if(/^(localhost|127\.0\.0\.1)/.test(h))return 'Local web server';
    return 'Web app ('+h+')';
  }
  function mBrowser(){const u=navigator.userAgent;const m=u.match(/(Edg|Edge|OPR|Chrome|CriOS|Firefox|FxiOS|Safari)\/([\d.]+)/);const n=m?({Edg:'Edge',Edge:'Edge',OPR:'Opera',CriOS:'Chrome (iOS)',FxiOS:'Firefox (iOS)'})[m[1]]||m[1]:'Unknown';const os=/Android/.test(u)?'Android':/iPhone|iPad|iPod/.test(u)?'iOS':/Windows/.test(u)?'Windows':/Mac OS/.test(u)?'macOS':/Linux/.test(u)?'Linux':'';return n+(m?' '+m[2].split('.')[0]:'')+(os?' · '+os:'');}
  async function mPermState(name){try{return (await navigator.permissions.query({name})).state;}catch(_){return 'unknown';}}
  async function mCollect(){
    const accs=getAccounts();let flags={};
    try{flags=JSON.parse(REAL_LS.getItem('starkFlags')||'{}')||{};}catch(_){}
    const row=k=>{
      const a=accs[k],f=own(flags,k)?flags[k]:null;
      let lang='';try{lang=REAL_LS.getItem(userKey(k,'starkChatLang'))||'';}catch(_){}
      return {id:recId(a),name:a.name||'',created:a.created||0,lastLogin:a.lastLogin||0,lastMethod:a.lastMethod||'',logins:a.logins||0,
        voiceId:!!vpLoad(k),failsSince:a.failsSince||0,failsTotal:a.failsTotal||0,lastFail:a.lastFail||0,
        blocked:f&&f.count>0?{count:f.count,cats:Object.keys(f.cats||{}),last:f.last||0}:null,usage:mUsage(k),chatLang:lang};
    };
    const users=Object.keys(accs).filter(k=>k!==MASTER_KEY).sort((a,b)=>recId(accs[a]).toLowerCase().localeCompare(recId(accs[b]).toLowerCase())).map(row);
    const me=row(MASTER_KEY);
    let est={};try{est=(navigator.storage&&navigator.storage.estimate&&await navigator.storage.estimate())||{};}catch(_){}
    const provider=STORE.getItem('starkProvider')||'openai';
    const sys={
      build:(document.querySelector('.buildTag')||{}).textContent||'',
      run:mRunMode(),device:(document.documentElement.dataset.device||'desktop')+' · '+innerWidth+'×'+innerHeight+(document.documentElement.dataset.input==='touch'?' · touch':''),
      browser:mBrowser(),
      online:(typeof starkIsOnline==='function'?starkIsOnline():navigator.onLine)?'Online':'Offline',
      uiLang:(window.uiLangName?window.uiLangName():'English (India)'),
      mic:await mPermState('microphone'),camera:await mPermState('camera'),loc:await mPermState('geolocation'),
      speech:!!(window.SpeechRecognition||window.webkitSpeechRecognition),
      secure:window.isSecureContext?'Secure (mic and camera allowed)':'Not secure — the browser blocks mic/camera',
      storage:(est.usage!=null?mKB(est.usage)+(est.quota?' of '+mKB(est.quota):''):'unknown')+(window.__storagePersisted?' · kept permanently':''),
      accountsData:mKB(users.reduce((n,u)=>n+u.usage,0)+me.usage),
      knowledge:(typeof kbLoad==='function'?kbLoad().length:0)+' saved answers',
      ai:provider+(STORE.getItem('starkApiKey')?' · key set':' · no key')+((typeof starkGoogleKey==='function'&&starkGoogleKey())?' · Gemini key set':'')
    };
    return {me,users,sys,generated:new Date().toISOString()};
  }
  function mRender(d){
    const mk=(p,t)=>{const c=mEl('div','mItem');c.appendChild(mEl('span',null,p));c.appendChild(mEl('b',null,t));return c;};
    // master account
    const me=$i('mMe');me.textContent='';
    me.appendChild(mEl('div','mTitle','MASTER ACCOUNT'));
    const g=mEl('div','mGrid');
    [['User ID',d.me.id],['Name',d.me.name||'—'],['Role','Master (full console)'],['Created',d.me.created?mDate(d.me.created):'built in'],
     ['Last sign-in',d.me.lastLogin?mDate(d.me.lastLogin)+' · '+d.me.lastMethod:'—'],['Sign-ins',String(d.me.logins)],
     ['Voice ID',d.me.voiceId?'✓ recorded':'— not recorded (Settings → Voice ID)'],['Failed sign-ins since last success',String(d.me.failsSince)]
    ].forEach(x=>g.appendChild(mk(x[0],x[1])));
    me.appendChild(g);
    // stats
    const flagged=d.users.filter(u=>u.blocked).length,vids=d.users.filter(u=>u.voiceId).length,alerts=d.users.filter(u=>u.failsSince>0).length;
    const week=d.users.filter(u=>u.lastLogin&&Date.now()-u.lastLogin<7*864e5).length;
    const stats=$i('mStats');stats.textContent='';
    [[d.users.length,'REGISTERED USERS'],[week,'ACTIVE LAST 7 DAYS'],[vids,'WITH VOICE ID'],[flagged,'BLOCKED REQUESTS'],[alerts,'FAILED SIGN-INS'],[d.sys.accountsData,'DATA USED']].forEach(x=>{
      const c=mEl('div');c.appendChild(mEl('b',null,String(x[0])));c.appendChild(mEl('span',null,x[1]));stats.appendChild(c);
    });
    // users
    const list=$i('mList');list.textContent='';
    if(!d.users.length)list.appendChild(mEl('div','acctNote','No other users have registered on this browser yet.'));
    d.users.forEach(u=>{
      const bad=!!u.blocked||u.failsSince>=3;
      const r=mEl('div','mRow'+(bad?' bad':''));
      const head=mEl('div','mWho');head.appendChild(mEl('b',null,u.id));head.appendChild(mEl('span',null,u.name));
      r.appendChild(head);
      const g2=mEl('div','mGrid');
      g2.appendChild(mk('Registered',mDate(u.created)));
      g2.appendChild(mk('Last sign-in',u.lastLogin?mAgo(u.lastLogin)+' · '+u.lastMethod:'never'));
      g2.appendChild(mk('Sign-ins',String(u.logins)));
      g2.appendChild(mk('Voice ID',u.voiceId?'✓ recorded':'— none'));
      g2.appendChild(mk('Data used',mKB(u.usage)));
      g2.appendChild(mk('Failed sign-ins',u.failsSince?u.failsSince+' since last success (last '+mAgo(u.lastFail)+')':'none'+(u.failsTotal?' · '+u.failsTotal+' in total':'')));
      r.appendChild(g2);
      const st=mEl('div','mStatus'+(u.blocked?' warn':''));
      st.textContent=u.blocked?('⚠ '+u.blocked.count+' blocked request'+(u.blocked.count>1?'s':'')+(u.blocked.cats.length?' · '+u.blocked.cats.join(', '):'')+' · last '+mDate(u.blocked.last)):'✓ No blocked requests';
      r.appendChild(st);list.appendChild(r);
    });
    // system
    const sy=$i('mSys');sy.textContent='';
    const sg=mEl('div','mGrid');
    [['App build',d.sys.build],['Running as',d.sys.run],['This device',d.sys.device],['Browser',d.sys.browser],['Connection',d.sys.online],
     ['Screen language',d.sys.uiLang],['Secure context',d.sys.secure],['Microphone permission',d.sys.mic],['Camera permission',d.sys.camera],
     ['Location permission',d.sys.loc],['Speech recognition',d.sys.speech?'available':'not supported in this browser'],['Browser storage',d.sys.storage],
     ['Offline knowledge',d.sys.knowledge],['AI provider',d.sys.ai]
    ].forEach(x=>sg.appendChild(mk(x[0],x[1])));
    sy.appendChild(sg);
    $i('mRules').textContent='Sign-in: user ID '+MIN_ID+'+ characters, password '+MIN_PW+'+ characters · 5 wrong passwords lock sign-in for 30 s · 5 wrong voice tries lock Voice ID for 30 s · Voice ID needs the code word “Hey Stark” and a matching voice · explicit or restricted requests are refused with “Not allowed” and counted against the user ID.';
    window.__masterData=d;
  }
  function mText(d){
    const L=['STARK master summary — '+new Date().toLocaleString(),'','Users: '+d.users.length,''];
    d.users.forEach(u=>L.push('• '+u.id+' ('+u.name+') · registered '+mDate(u.created)+' · last sign-in '+(u.lastLogin?mDate(u.lastLogin)+' '+u.lastMethod:'never')+' · sign-ins '+u.logins+' · Voice ID '+(u.voiceId?'yes':'no')+' · data '+mKB(u.usage)+' · failed sign-ins '+u.failsSince+' · blocked requests '+(u.blocked?u.blocked.count:0)));
    L.push('','System: '+d.sys.run+' · '+d.sys.device+' · '+d.sys.browser+' · '+d.sys.online+' · storage '+d.sys.storage);
    return L.join('\n');
  }
  window.starkOpenMaster=async function(){
    if(!unlocked||!isMaster())return;
    $i('masterModal').classList.add('show');
    mRender(await mCollect());
  };
  $i('mRefresh')?.addEventListener('click',async()=>mRender(await mCollect()));
  $i('mCopy')?.addEventListener('click',async()=>{
    const d=window.__masterData||await mCollect();
    try{await navigator.clipboard.writeText(mText(d));window.showToast&&showToast('Summary copied');}
    catch(_){const ta=document.createElement('textarea');ta.value=mText(d);document.body.appendChild(ta);ta.select();try{document.execCommand('copy');}catch(__){}ta.remove();window.showToast&&showToast('Summary copied');}
  });
  $i('mExport')?.addEventListener('click',async()=>{
    const d=window.__masterData||await mCollect();
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download='stark-master-summary.json';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  });
  $i('masterBtn')?.addEventListener('click',()=>window.starkOpenMaster());

  // ---- voice unlock hooks (Voice ID is stored per user) ----
  window.__authVoiceUser=function(){
    if(view==='lockVoice'||view==='locked'||view==='lockPass')return ACTIVE_USER;
    return '';   // sign-in screen: Voice ID alone identifies the user (no user ID typed)
  };
  window.__authAllUsers=function(){return Object.keys(getAccounts());};
  window.__starkVoiceOk=function(u){if(view==='lockVoice')unlock();else completeLogin(u,'back','voice');};
  window.starkIsUnlocked=()=>unlocked;
  window.starkLock=()=>relock();
  window.starkSignOut=signOut;
  window.starkCurrentAccount=()=>{const a=getAccounts();return own(a,ACTIVE_USER)?a[ACTIVE_USER].name:'';};
  window.StarkAcct={
    active:()=>{const a=getAccounts();return own(a,ACTIVE_USER)?a[ACTIVE_USER]:null;},
    isMaster:()=>isMaster(),
    device:()=>Object.assign({id:thisDeviceId()},deviceLabel()),
    forceSignOut:msg=>{try{REAL_SS.setItem('starkAuthNotice',msg);}catch(_){}signOut();},
    addRemoteAccount:(key,rec)=>{if(!rec||key===MASTER_KEY)return;const a=getAccounts();a[key]=Object.assign({},a[key]||{},{id:rec.id,name:rec.name,salt:rec.salt,hash:rec.hash,created:rec.created||(a[key]&&a[key].created)||Date.now()});setAccounts(a);}
  };

  $i('headerLockButton')?.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();relock();});
  $i('headerSignOutButton')?.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();signOut();});

  // ---- block everything behind the screen while it is showing ----
  document.addEventListener('click',e=>{
    if(unlocked||screen.hidden||screen.contains(e.target))return;
    e.preventDefault();e.stopPropagation();
  },true);
  document.addEventListener('keydown',e=>{
    if(unlocked||screen.hidden||screen.contains(e.target))return;
    e.preventDefault();e.stopPropagation();
  },true);
  const originalStartVoice=window.startVoice;
  window.startVoice=function(){
    if(!unlocked){say('Sign in to use voice commands.','err');return;}
    return originalStartVoice?.apply(this,arguments);
  };

  // ---- decide what to show on load ----
  if(ACTIVE_USER){try{keysWithPrefix(REAL_LS,'stark:u:_guest:').forEach(k=>REAL_LS.removeItem(k));keysWithPrefix(REAL_SS,'stark:u:_guest:').forEach(k=>REAL_SS.removeItem(k));}catch(_){}}
  const accountsNow=getAccounts();
  if(ACTIVE_USER&&!own(accountsNow,ACTIVE_USER)){try{REAL_SS.removeItem('starkSessionUser');}catch(_){}ACTIVE_USER='';}
  if(ACTIVE_USER){
    let locked=false;try{locked=REAL_SS.getItem('starkLocked')==='1';}catch(_){}
    if(locked){setView('locked');}else{afterAuth();}
  }else{
    const has=regularCount(accountsNow)>0;
    setView('login');   // signed out or first launch: always Sign in
    try{const note=REAL_SS.getItem('starkAuthNotice');if(note){REAL_SS.removeItem('starkAuthNotice');say(note,'err');}}catch(_){}
    try{const last=REAL_LS.getItem('starkLastUser');if(has&&last&&keyFor(last)!==MASTER_KEY)$i('loginUser').value=last;   /* never show the master ID while signed out */}catch(_){}
    if(has&&$i('loginUser').value)$i('loginPass').focus();
  }
})();


/* ---------- the STARK logo: one copy in the header, reused on every screen that needs it ---------- */
function starkMountLogos(){
  const src=document.querySelector('header .brandSvg');if(!src)return;
  document.querySelectorAll('[data-logo]').forEach(host=>{
    if(host.querySelector('svg'))return;
    const c=src.cloneNode(true),uid=Math.random().toString(36).slice(2,7);
    c.removeAttribute('aria-label');c.setAttribute('aria-hidden','true');
    c.querySelectorAll('[id]').forEach(el=>{
      const old=el.id,nid=old+'_'+uid;el.id=nid;
      c.querySelectorAll('[clip-path="url(#'+old+')"]').forEach(x=>x.setAttribute('clip-path','url(#'+nid+')'));
    });
    host.appendChild(c);
  });
}
starkMountLogos();
