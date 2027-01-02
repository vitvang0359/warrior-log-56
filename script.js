const STORAGE_KEY = "warriorLog56_v1";
const SUPABASE_URL = "https://ygroekhnureotcfizpol.supabase.co";
const SUPABASE_KEY = "sb_publishable_Oct9a3lDVhzb2xeNM9UOdw_W-5VHS8z";
const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY);
let cloudReady = false;
let cloudApplying = false;
let cloudSaveTimer = null;
let cloudChannel = null;
const DAYS = [
  {name:"Sức mạnh nền tảng",desc:"Hít đất, kéo xà và gập bụng.",items:["push","pull","sit"]},
  {name:"Sức bền",desc:"Nhảy dây và đạp xe ở nhịp độ vừa phải.",items:["rope","cycle15"]},
  {name:"Sức mạnh & bật nhảy",desc:"Hít đất, kéo xà và bật xa.",items:["push","pull","jump"]},
  {name:"Phục hồi chủ động",desc:"Đạp xe nhẹ và giãn cơ.",items:["cycle10","stretch15"]},
  {name:"Sức mạnh nền tảng",desc:"Hít đất, kéo xà và gập bụng.",items:["push","pull","sit"]},
  {name:"Sức bền & bật nhảy",desc:"Nhảy dây, đạp xe và bật xa.",items:["rope","cycle12","jump"]},
  {name:"Phục hồi",desc:"Một ngày phục hồi nhẹ nhàng, chia thành 3 phần.",items:["recovery1","recovery2","recovery3"]}
];
const PROGRESSION = [
  {push:[3,12],pull:[3,2],sit:[2,14],jump:[3,3]},
  {push:[3,13],pull:[3,2],sit:[2,15],jump:[3,4]},
  {push:[4,11],pull:[3,2.5],sit:[3,12],jump:[4,3]},
  {push:[4,12],pull:[4,2.5],sit:[3,14],jump:[4,4]}
];
const LABELS = {
  push:{name:"Hít đất",unit:"lần",tag:"THÂN TRÊN"},
  pull:{name:"Kéo xà",unit:"lần",tag:"THÂN TRÊN"},
  sit:{name:"Gập bụng",unit:"lần",tag:"CORE"},
  jump:{name:"Bật xa tại chỗ",unit:"lần",tag:"SỨC BẬT"}
};
const SIMPLE = {
  rope:{name:"Nhảy dây",detail:"5 phút",tag:"CARDIO",sets:1,unit:"5 phút",minutes:5},
  cycle15:{name:"Đạp xe",detail:"15 phút",tag:"CARDIO",sets:1,unit:"15 phút",minutes:15},
  cycle10:{name:"Đạp xe nhẹ",detail:"10 phút",tag:"PHỤC HỒI",sets:1,unit:"10 phút",minutes:10},
  stretch15:{name:"Giãn cơ",detail:"15 phút",tag:"PHỤC HỒI",sets:1,unit:"15 phút"},
  cycle12:{name:"Đạp xe",detail:"12 phút",tag:"CARDIO",sets:1,unit:"12 phút",minutes:12},
  recovery1:{name:"Phục hồi — phần 1",detail:"10 phút",tag:"PHỤC HỒI",sets:1,unit:"10 phút"},
  recovery2:{name:"Phục hồi — phần 2",detail:"10 phút",tag:"PHỤC HỒI",sets:1,unit:"10 phút"},
  recovery3:{name:"Phục hồi — phần 3",detail:"10 phút",tag:"PHỤC HỒI",sets:1,unit:"10 phút"}
};
const PROGRAM_START = new Date(2027,0,1);
const weekdayNames = ["Thứ Hai","Thứ Ba","Thứ Tư","Thứ Năm","Thứ Sáu","Thứ Bảy","Chủ Nhật"];
function calendarDate(day){const date=new Date(PROGRAM_START);date.setDate(date.getDate()+day-1);return date;}
function weekdayIndex(day){return (calendarDate(day).getDay()+6)%7;}
function dateLabel(day){return new Intl.DateTimeFormat("vi-VN",{day:"2-digit",month:"2-digit"}).format(calendarDate(day));}
function calendarKey(day){return localDateKey(calendarDate(day));}
let selectedProfile = "person1";
let selectedDay = 1;
let state = loadState();

function updateLiveClock(){
  const now=new Date();
  const time=document.getElementById("liveTime");
  const date=document.getElementById("liveDate");
  if(!time||!date)return;
  time.textContent=new Intl.DateTimeFormat("vi-VN",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(now);
  const dateText=new Intl.DateTimeFormat("vi-VN",{weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"}).format(now);
  date.textContent=dateText.charAt(0).toLocaleUpperCase("vi-VN")+dateText.slice(1);
}
function loadState(){
  try{return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {person1:{},person2:{}}}
  catch{return {person1:{},person2:{}}}
}
function saveState(){
  localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
  if(!cloudReady||cloudApplying||!supabaseClient)return;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer=setTimeout(async()=>{
    const {error}=await supabaseClient.from("workout_shared_state").upsert({
      id:"shared",data:state,updated_at:new Date().toISOString()
    },{onConflict:"id"});
    if(error){console.error("Cloud save failed:",error);setSyncStatus("Chưa đồng bộ — sẽ thử lại khi có thay đổi",true);}
    else setSyncStatus("Đã đồng bộ dữ liệu",false);
  },250);
}
function normalizeCloudState(data){
  if(!data||typeof data!=="object")return {person1:{},person2:{}};
  return {
    person1:data.person1&&typeof data.person1==="object"?data.person1:{},
    person2:data.person2&&typeof data.person2==="object"?data.person2:{}
  };
}
function setSyncStatus(message,error=false){
  const el=document.getElementById("syncStatus");
  if(!el)return;
  el.textContent=message;
  el.classList.toggle("sync-error",error);
}
async function initCloudSync(){
  if(!supabaseClient){setSyncStatus("Không tải được kết nối đồng bộ",true);return;}
  setSyncStatus("Đang tải dữ liệu chung...");
  const {data,error}=await supabaseClient.from("workout_shared_state").select("data").eq("id","shared").maybeSingle();
  if(error){console.error("Cloud load failed:",error);setSyncStatus("Không tải được dữ liệu — kiểm tra kết nối",true);return;}
  if(data?.data){
    state=normalizeCloudState(data.data);
    localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
  }else{
    state=normalizeCloudState(loadState());
    const {error:insertError}=await supabaseClient.from("workout_shared_state").upsert({
      id:"shared",data:state,updated_at:new Date().toISOString()
    },{onConflict:"id"});
    if(insertError){console.error("Initial cloud save failed:",insertError);setSyncStatus("Không thể khởi tạo dữ liệu chung",true);return;}
  }
  cloudReady=true;
  render();
  setSyncStatus("Đã kết nối — dữ liệu đang đồng bộ");
  cloudChannel=supabaseClient.channel("warrior-log-shared-state")
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"workout_shared_state",filter:"id=eq.shared"},payload=>{
      if(!payload.new?.data)return;
      cloudApplying=true;
      state=normalizeCloudState(payload.new.data);
      localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
      render();
      cloudApplying=false;
      setSyncStatus("Đã nhận cập nhật mới");
    })
    .subscribe(status=>{
      if(status==="SUBSCRIBED")setSyncStatus("Đã kết nối — dữ liệu đang đồng bộ");
      else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")setSyncStatus("Mất kết nối đồng bộ — đang chờ kết nối lại",true);
    });
}
function weekFor(day){return Math.floor((day-1)/7)+1}
function phaseFor(week){return Math.floor((week-1)/2)}
function intensityKey(day,key){
  const base=PROGRESSION[phaseFor(weekFor(day))][key];
  return key+"_"+base[0]+"x"+base[1];
}
function timeIntensityKey(key){return key+"_"+SIMPLE[key].minutes+"min";}
function getExercises(day){
  const profile=state[selectedProfile], snapshots=dayRecord(day).__snapshots||{};
  if(Array.isArray(profile.__plans?.[day]))return profile.__plans[day].map(ex=>snapshots[ex.key]||ex);
  const dayData=DAYS[weekdayIndex(day)],phase=PROGRESSION[phaseFor(weekFor(day))],custom=profile.__exerciseSettings||{};
  return dayData.items.map(key=>{
    if(LABELS[key]){
      const [baseSets,baseReps]=phase[key],settings=custom[intensityKey(day,key)]||custom[key]||{};
      const sets=settings.sets??baseSets,reps=settings.reps??baseReps,shownReps=Number.isInteger(reps)?reps:(reps===2.5?"2–3":reps);
      return snapshots[key]||{key,name:LABELS[key].name,tag:LABELS[key].tag,sets,unit:LABELS[key].unit,reps:shownReps,detail:sets+" hiệp × "+shownReps+" "+LABELS[key].unit};
    }
    const base=SIMPLE[key];
    if(base.minutes){const minutes=custom[timeIntensityKey(key)]?.minutes??base.minutes;return snapshots[key]||{...base,key,minutes,detail:minutes+" phút",unit:"phút"};}
    return snapshots[key]||{key,...base};
  });
}
function ensurePlan(day){
  const profile=state[selectedProfile];profile.__plans=profile.__plans||{};
  if(!Array.isArray(profile.__plans[day]))profile.__plans[day]=getExercises(day).map(ex=>({...ex}));
  return profile.__plans[day];
}
function editExercise(key){
  if(isDayDone(selectedDay))return;
  const plan=ensurePlan(selectedDay),ex=plan.find(x=>x.key===key);if(!ex)return;
  const name=prompt("Tên bài tập:",ex.name);if(name===null)return;
  const setsRaw=prompt("Số hiệp (1–12):",ex.sets||1);if(setsRaw===null)return;
  const sets=Math.max(1,Math.min(12,parseInt(setsRaw,10)||1));
  const wasTimed=ex.minutes!==undefined||ex.reps===undefined||ex.unit==="phút";
  const typeRaw=prompt("Loại bài tập: nhập 'phút' để tính thời gian hoặc 'rep' để tính số lần:",wasTimed?"phút":"rep");if(typeRaw===null)return;
  const timed=typeRaw.trim().toLowerCase().startsWith("p");
  const amountRaw=prompt(timed?"Thời lượng (phút):":"Số lần mỗi hiệp:",timed?(ex.minutes||1):(Number.isFinite(Number(ex.reps))?ex.reps:2));if(amountRaw===null)return;
  const amount=Math.max(1,Math.min(180,Number(amountRaw)||1));
  Object.assign(ex,{name:name.trim()||ex.name,sets,tag:ex.tag||"TÙY CHỈNH"});
  if(timed){ex.minutes=amount;ex.reps=amount;ex.unit="phút";ex.detail=amount+" phút";}
  else{ex.reps=amount;ex.unit="lần";ex.detail=sets+" hiệp × "+amount+" lần";delete ex.minutes;}
  saveState();render();
}
function addExercise(){
  if(isDayDone(selectedDay))return;
  const name=prompt("Tên bài tập mới:");if(!name?.trim())return;
  const type=prompt("Nhập 'lần' nếu tính số lần, hoặc 'phút' nếu tính thời gian:","lần");if(type===null)return;
  const sets=Math.max(1,Math.min(12,parseInt(prompt("Số hiệp:", "3"),10)||1));
  const amount=Math.max(1,Math.min(180,Number(prompt(type.toLowerCase().includes("phút")?"Số phút:":"Số lần mỗi hiệp:","10"))||1));
  const plan=ensurePlan(selectedDay),key="custom_"+Date.now();
  plan.push({key,name:name.trim(),tag:"TÙY CHỈNH",sets,unit:type.toLowerCase().includes("phút")?"phút":"lần",...(type.toLowerCase().includes("phút")?{minutes:amount,reps:amount,detail:amount+" phút"}:{reps:amount,detail:sets+" hiệp × "+amount+" lần"})});
  saveState();render();
}
function deleteExercise(key){
  if(isDayDone(selectedDay))return;
  const ex=getExercises(selectedDay).find(x=>x.key===key);if(!ex||!confirm("Xóa bài tập “"+ex.name+"” khỏi ngày này?"))return;
  const plan=ensurePlan(selectedDay);state[selectedProfile][selectedDay]&&delete state[selectedProfile][selectedDay][key];
  state[selectedProfile].__plans[selectedDay]=plan.filter(x=>x.key!==key);saveState();render();
}
function localDateKey(date=new Date()){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,"0"),d=String(date.getDate()).padStart(2,"0");return y+"-"+m+"-"+d;}
function toggleWakeCheckin(){
  const profile=state[selectedProfile],key=calendarKey(selectedDay);profile.__wakeups=profile.__wakeups||{};
  if(profile.__wakeups[key]){alert("Hôm nay đã điểm danh rồi nhé.");return;}
  profile.__wakeups[key]=new Date().toISOString();saveState();renderWake();
}
function renderWake(){
  const profile=state[selectedProfile],records=profile.__wakeups||{},today=calendarKey(selectedDay),stamp=records[today];
  const button=document.getElementById("wakeCheckin"),status=document.getElementById("wakeStatus"),count=document.getElementById("wakeCount");
  if(!button||!status||!count)return;
  button.disabled=!!stamp;button.textContent=stamp?"ĐÃ ĐIỂM DANH HÔM NAY":"ĐIỂM DANH – TÔI ĐÃ THỨC DẬY";
  status.textContent=stamp?"Ngày tập "+String(selectedDay).padStart(2,"0")+" · đã điểm danh lúc "+new Intl.DateTimeFormat("vi-VN",{hour:"2-digit",minute:"2-digit"}).format(new Date(stamp)):"Ngày tập "+String(selectedDay).padStart(2,"0")+" · chưa điểm danh";
  count.textContent=Object.keys(records).length+" / 56 ngày đã điểm danh";
  renderWakeCalendar(records);
}
function renderWakeCalendar(records){
  const grid=document.getElementById("wakeCalendar");if(!grid)return;grid.innerHTML="";
  for(let d=1;d<=56;d++){
    const date=calendarDate(d),stamp=records[calendarKey(d)],cell=document.createElement("button");
    cell.type="button";cell.className="wake-day"+(stamp?" checked":"")+(d===selectedDay?" selected":"");
    cell.innerHTML="<small>"+weekdayNames[weekdayIndex(d)].replace("Thứ ","T")+"</small><strong>"+date.getDate()+"</strong><em>Ngày "+String(d).padStart(2,"0")+"</em>"+(stamp?"<i>✓</i>":"");
    cell.title=weekdayNames[weekdayIndex(d)]+", "+dateLabel(d)+" · Ngày tập "+d+(stamp?" · Đã điểm danh":" · Chưa điểm danh");
    cell.addEventListener("click",()=>{selectedDay=d;render()});grid.appendChild(cell);
  }
}
function dayRecord(day){return state[selectedProfile][day] || {}}
function isExerciseDone(day,ex){
  const record=dayRecord(day),count=ex.sets||1;
  return Array.from({length:count},(_,i)=>!!record[ex.key]?.[i]).every(Boolean);
}
function isDayDone(day){return countForDay(day).complete}
function freezeCompletedExercises(){
  const profile=state[selectedProfile];
  let changed=false;
  for(let day=1;day<=56;day++){
    const record=profile[day];if(!record)continue;
    record.__snapshots=record.__snapshots||{};
    for(const ex of getExercises(day)){
      if(!record.__snapshots[ex.key]&&isExerciseDone(day,ex)){
        record.__snapshots[ex.key]={...ex};changed=true;
      }
    }
  }
  if(changed)saveState();
}
function changeTarget(key,field,value){
  const ex=getExercises(selectedDay).find(item=>item.key===key);
  if(isDayDone(selectedDay)||(ex&&isExerciseDone(selectedDay,ex)))return;
  freezeCompletedExercises();
  const profile=state[selectedProfile];
  // If this day already has a custom plan, update that plan directly.
  if(Array.isArray(profile.__plans?.[selectedDay])){
    const planned=profile.__plans[selectedDay].find(item=>item.key===key);
    if(planned){
      planned[field]=value;
      if(field==="minutes"){planned.unit="phút";planned.detail=value+" phút";planned.reps=value;}
      if(field==="reps"){planned.unit="lần";planned.detail=(planned.sets||1)+" hiệp × "+value+" lần";delete planned.minutes;}
      if(field==="sets"&&planned.reps!==undefined){planned.detail=value+" hiệp × "+planned.reps+" "+(planned.unit||"lần");}
      saveState();render();return;
    }
  }
  profile.__exerciseSettings=profile.__exerciseSettings||{};
  if(LABELS[key]){
    const groupKey=intensityKey(selectedDay,key);
    const current=profile.__exerciseSettings[groupKey]||profile.__exerciseSettings[key]||{};
    const phase=PROGRESSION[phaseFor(weekFor(selectedDay))][key];
    profile.__exerciseSettings[groupKey]={sets:current.sets??phase[0],reps:current.reps??phase[1],[field]:value};
  }else if(SIMPLE[key]?.minutes){
    const groupKey=timeIntensityKey(key),current=profile.__exerciseSettings[groupKey]||{};
    profile.__exerciseSettings[groupKey]={minutes:current.minutes??SIMPLE[key].minutes,[field]:value};
  }
  saveState();render();
}
function setChecked(day,key,index,checked){
  if(isDayDone(day))return;
  const ex=getExercises(day).find(item=>item.key===key);
  if(ex&&isExerciseDone(day,ex))return;
  const profile=state[selectedProfile];
  profile[day]=profile[day]||{};
  profile[day][key]=profile[day][key]||[];
  profile[day][key][index]=checked;
  const updated=getExercises(day).find(item=>item.key===key);
  if(updated&&isExerciseDone(day,updated)){
    profile[day].__snapshots=profile[day].__snapshots||{};
    profile[day].__snapshots[key]={...updated};
  }
  saveState();render();
}
function countForDay(day){
  const exercises=getExercises(day),record=dayRecord(day);
  let total=0,done=0;
  exercises.forEach(ex=>{for(let i=0;i<(ex.sets||1);i++){total++;if(record[ex.key]?.[i])done++}});
  return {total,done,complete:total>0&&done===total};
}
function render(){
  renderStats();renderWeek();renderWorkout();renderWake();
}
function renderStats(){
  let all=0,done=0,sets=0;
  for(let d=1;d<=56;d++){const c=countForDay(d);all+=c.total;done+=c.done;if(c.complete)sets++}
  const daysDone=Array.from({length:56},(_,i)=>countForDay(i+1).complete).filter(Boolean).length;
  const percent=Math.round(daysDone/56*100);
  document.getElementById("overallBar").style.width=percent+"%";
  document.getElementById("overallPercent").textContent=percent+"%";
  document.getElementById("completedDays").textContent=daysDone+" / 56 ngày";
  document.getElementById("currentDay").textContent=String(selectedDay).padStart(2,"0");
  document.getElementById("currentWeek").textContent="TUẦN "+String(weekFor(selectedDay)).padStart(2,"0")+" / 08";
  document.getElementById("completedSets").textContent=done;
}
function renderWeek(){
  const week=weekFor(selectedDay),start=(week-1)*7+1;
  document.getElementById("weekLabel").textContent="TUẦN "+String(week).padStart(2,"0");
  document.getElementById("prevWeek").disabled=week===1;
  document.getElementById("nextWeek").disabled=week===8;
  const strip=document.getElementById("dayStrip");
  strip.innerHTML="";
  for(let i=0;i<7;i++){
    const d=start+i,c=countForDay(d),button=document.createElement("button");
    button.className="day-chip"+(d===selectedDay?" active":"")+(c.complete?" done":"");
    button.innerHTML="<small>"+weekdayNames[weekdayIndex(d)]+"</small><strong>"+dateLabel(d)+"</strong><em>NGÀY TẬP "+String(d).padStart(2,"0")+"</em>";
    button.addEventListener("click",()=>{selectedDay=d;render()});
    strip.appendChild(button);
  }
}
function renderWorkout(){
  const week=weekFor(selectedDay),dayIndex=weekdayIndex(selectedDay),exercises=getExercises(selectedDay),record=dayRecord(selectedDay);
  document.getElementById("dayEyebrow").textContent=weekdayNames[dayIndex].toUpperCase()+" · "+dateLabel(selectedDay)+" · NGÀY "+String(selectedDay).padStart(2,"0")+" / 56";
  document.getElementById("dayTitle").textContent=DAYS[dayIndex].name;
  document.getElementById("dayDescription").textContent=DAYS[dayIndex].desc+"  ·  Tuần "+week;
  const list=document.getElementById("exerciseList");
  list.innerHTML="";
  exercises.forEach(ex=>{
    const card=document.createElement("article");card.className="exercise-card";
    const head=document.createElement("div");head.className="exercise-head";
    const left=document.createElement("div");
    const title=document.createElement("div");title.className="exercise-name";title.textContent=ex.name;
    const detail=document.createElement("div");detail.className="exercise-detail";detail.textContent=ex.detail||"";
    left.append(title,detail);
    const tag=document.createElement("span");tag.className="exercise-tag";tag.textContent=ex.tag;
    head.append(left,tag);
    const manage=document.createElement("div");manage.className="exercise-manage";
    const edit=document.createElement("button");edit.type="button";edit.textContent="Sửa";edit.addEventListener("click",()=>editExercise(ex.key));
    const remove=document.createElement("button");remove.type="button";remove.textContent="Xóa";remove.addEventListener("click",()=>deleteExercise(ex.key));
    manage.append(edit,remove);head.appendChild(manage);
    if(LABELS[ex.key]||SIMPLE[ex.key]?.minutes){
      const controls=document.createElement("div");controls.className="target-controls";
      const locked=isDayDone(selectedDay)||isExerciseDone(selectedDay,ex);
      const adjustable=LABELS[ex.key]?[["sets","SỐ HIỆP",ex.sets,1,8],["reps","SỐ LẦN",Number.isFinite(Number(ex.reps))?Number(ex.reps):2,1,50]]:[["minutes","SỐ PHÚT",ex.minutes,1,60]];
      adjustable.forEach(([field,label,value,min,max])=>{
        const group=document.createElement("div");group.className="target-control";
        const caption=document.createElement("small");caption.textContent=label;
        const adjust=document.createElement("div");adjust.className="target-adjust";
        const minus=document.createElement("button");minus.type="button";minus.textContent="−";minus.setAttribute("aria-label","Giảm "+label.toLowerCase());
        const amount=document.createElement("strong");amount.textContent=field==="reps"&&ex.reps==="2–3"?"2–3":value;
        const plus=document.createElement("button");plus.type="button";plus.textContent="+";plus.setAttribute("aria-label","Tăng "+label.toLowerCase());
        minus.disabled=locked||value<=min;plus.disabled=locked||value>=max;
        minus.addEventListener("click",()=>changeTarget(ex.key,field,Math.max(min,value-1)));
        plus.addEventListener("click",()=>changeTarget(ex.key,field,Math.min(max,value+1)));
        adjust.append(minus,amount,plus);group.append(caption,adjust);controls.appendChild(group);
      });
      card.append(head,controls);
    }else card.append(head);
    const sets=document.createElement("div");sets.className="set-list";
    for(let i=0;i<(ex.sets||1);i++){
      const label=document.createElement("label");label.className="set-item"+(record[ex.key]?.[i]?" checked":"");
      const input=document.createElement("input");input.type="checkbox";input.checked=!!record[ex.key]?.[i];
      input.disabled=isDayDone(selectedDay)||isExerciseDone(selectedDay,ex);
      input.setAttribute("aria-label",ex.name+" "+(ex.sets>1?"hiệp "+(i+1):"hoàn thành"));
      input.addEventListener("change",e=>setChecked(selectedDay,ex.key,i,e.target.checked));
      const text=document.createElement("span");
      text.textContent=ex.sets>1?("Hiệp "+(i+1)+" · "+ex.reps+" "+ex.unit):ex.unit;
      label.append(input,text);sets.appendChild(label);
    }
    card.append(sets);list.appendChild(card);
  });
  const add=document.getElementById("addExercise");if(add)add.disabled=isDayDone(selectedDay);
  if(!exercises.length)list.innerHTML='<div class="empty-day">Ngày này chưa có bài tập. Bấm “Thêm bài tập” để tạo lịch.</div>';
  const c=countForDay(selectedDay),status=document.getElementById("dayStatus");
  status.className="day-status"+(c.complete?" done":"");
  status.innerHTML="<span></span>"+(c.complete?"ĐÃ HOÀN THÀNH":"CHƯA HOÀN THÀNH");
  document.getElementById("dayProgressText").textContent=c.done+" / "+c.total+" mục hoàn thành";
  document.getElementById("resetDay").disabled=c.complete;
  document.getElementById("resetDay").title=c.complete?"Ngày đã hoàn thành nên không thể đặt lại.":"";
}
// GPS run tracker: precise route history stays on this device and is not synced to Supabase.
const RUN_LOCAL_KEY="warriorLog_run_history_v1";
let runWatchId=null,runMap=null,runLine=null,runPoints=[],runDistanceMeters=0,runElapsedMs=0,runStartedAt=0,runTimer=null,runActive=false,runPaused=false,lastRunPoint=null;
function runFormatTime(ms){const s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;return [h,m,r].map(v=>String(v).padStart(2,"0")).join(":");}
function runUpdateMetrics(){const elapsed=runElapsedMs+(runActive&&!runPaused?Date.now()-runStartedAt:0);document.getElementById("runDistance").innerHTML=(runDistanceMeters/1000).toFixed(2).replace(".",",")+" <span>km</span>";document.getElementById("runDuration").textContent=runFormatTime(elapsed);const pace=runDistanceMeters>0?elapsed/60000/(runDistanceMeters/1000):0;document.getElementById("runPace").textContent=pace>0&&Number.isFinite(pace)?Math.floor(pace)+":"+String(Math.round((pace%1)*60)).padStart(2,"0")+" /km":"—";}
function runInitMap(){if(!window.L||runMap)return;runMap=L.map("runMap").setView([10.03,105.08],13);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(runMap);runLine=L.polyline([],{color:"#ff7138",weight:5}).addTo(runMap);}
function runRenderHistory(){let history=[];try{history=JSON.parse(localStorage.getItem(RUN_LOCAL_KEY)||"[]")}catch{}const last=history[0],el=document.getElementById("runLast"),clear=document.getElementById("runClear");el.textContent=last?new Date(last.date).toLocaleString("vi-VN")+" · "+last.km.toFixed(2)+" km · "+runFormatTime(last.duration):"Chưa có dữ liệu chạy bộ";clear.disabled=!history.length;if(last&&last.points&&last.points.length&&window.L){runInitMap();runLine.setLatLngs(last.points.map(p=>[p.lat,p.lng]));runMap.fitBounds(runLine.getBounds(),{padding:[20,20]});}}
function runSetStatus(message){document.getElementById("runStatus").textContent=message;}
function runStopGPS(){if(runWatchId!==null&&navigator.geolocation){navigator.geolocation.clearWatch(runWatchId);runWatchId=null;}}
function runStartGPS(){if(!navigator.geolocation){runSetStatus("Trình duyệt này không hỗ trợ GPS.");runActive=false;runUpdateButtons();return;}runWatchId=navigator.geolocation.watchPosition(pos=>{if(!runActive||runPaused)return;const lat=pos.coords.latitude,lng=pos.coords.longitude,accuracy=pos.coords.accuracy;if(accuracy>35){runSetStatus("Tín hiệu GPS chưa chính xác ("+Math.round(accuracy)+" m). Đang chờ tín hiệu tốt hơn.");return;}const point={lat,lng,at:pos.timestamp};if(lastRunPoint){const R=6371000,rad=x=>x*Math.PI/180,dLat=rad(lat-lastRunPoint.lat),dLng=rad(lng-lastRunPoint.lng),a=Math.sin(dLat/2)**2+Math.cos(rad(lastRunPoint.lat))*Math.cos(rad(lat))*Math.sin(dLng/2)**2,delta=2*R*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));if(delta<3||delta>100)return;runDistanceMeters+=delta;}lastRunPoint=point;runPoints.push(point);runInitMap();runLine.addLatLng([lat,lng]);if(runPoints.length===1)runMap.setView([lat,lng],16);runUpdateMetrics();runSetStatus("Đang ghi nhận hành trình · độ chính xác GPS khoảng "+Math.round(accuracy)+" m.");},err=>{const messages={1:"Chưa được cấp quyền vị trí. Hãy cho phép GPS trong cài đặt trình duyệt.",2:"Chưa xác định được vị trí. Hãy thử ra khu vực thoáng hơn.",3:"GPS phản hồi quá lâu. Hãy thử lại."};runSetStatus(messages[err.code]||"Không thể lấy vị trí GPS.");if(err.code===1){runStopGPS();runActive=false;runUpdateButtons();}},{enableHighAccuracy:true,maximumAge:1000,timeout:15000});}
function runUpdateButtons(){document.getElementById("runStart").disabled=runActive&&!runPaused;document.getElementById("runStart").textContent=runPaused?"TIẾP TỤC CHẠY":"BẮT ĐẦU CHẠY";document.getElementById("runPause").disabled=!runActive||runPaused;document.getElementById("runFinish").disabled=!runActive;}
function runStart(){if(runActive&&runPaused){runPaused=false;runStartedAt=Date.now();runStartGPS();runSetStatus("Đã tiếp tục · đang ghi nhận GPS.");}else{runPoints=[];runDistanceMeters=0;runElapsedMs=0;lastRunPoint=null;runActive=true;runPaused=false;runStartedAt=Date.now();runInitMap();runLine.setLatLngs([]);runSetStatus("Đang xin quyền và chờ tín hiệu GPS…");runStartGPS();}clearInterval(runTimer);runTimer=setInterval(runUpdateMetrics,1000);runUpdateButtons();runUpdateMetrics();}
function runPause(){if(!runActive||runPaused)return;runElapsedMs+=Date.now()-runStartedAt;runPaused=true;runStopGPS();lastRunPoint=null;runSetStatus("Đã tạm dừng. Nhấn tiếp tục khi mày chạy lại.");runUpdateButtons();runUpdateMetrics();}
function runFinish(){if(!runActive)return;if(!confirm("Kết thúc và lưu kết quả chạy trên thiết bị này?"))return;if(!runPaused)runElapsedMs+=Date.now()-runStartedAt;runStopGPS();runActive=false;runPaused=false;clearInterval(runTimer);runTimer=null;const history=(()=>{try{return JSON.parse(localStorage.getItem(RUN_LOCAL_KEY)||"[]")}catch{return []}})();if(runPoints.length>1){history.unshift({date:new Date().toISOString(),km:runDistanceMeters/1000,duration:runElapsedMs,points:runPoints});localStorage.setItem(RUN_LOCAL_KEY,JSON.stringify(history.slice(0,20)));}runSetStatus("Đã kết thúc. Đường chạy được lưu riêng trên thiết bị này.");runUpdateButtons();runUpdateMetrics();runRenderHistory();}
document.getElementById("runStart").addEventListener("click",runStart);
document.getElementById("runPause").addEventListener("click",runPause);
document.getElementById("runFinish").addEventListener("click",runFinish);
document.getElementById("runClear").addEventListener("click",()=>{if(confirm("Xóa toàn bộ lịch sử và đường chạy đã lưu trên thiết bị này?")){localStorage.removeItem(RUN_LOCAL_KEY);runRenderHistory();}});
runRenderHistory();

document.getElementById("profileSelect").addEventListener("change",e=>{selectedProfile=e.target.value;render()});
document.getElementById("addExercise").addEventListener("click",addExercise);
document.getElementById("wakeCheckin").addEventListener("click",toggleWakeCheckin);
document.getElementById("prevWeek").addEventListener("click",()=>{selectedDay=Math.max(1,selectedDay-7);render()});
document.getElementById("nextWeek").addEventListener("click",()=>{selectedDay=Math.min(56,selectedDay+7);render()});
document.getElementById("resetDay").addEventListener("click",()=>{
  if(isDayDone(selectedDay))return;
  if(!confirm("Đặt lại toàn bộ checklist của ngày này?"))return;
  delete state[selectedProfile][selectedDay];saveState();render();
});
document.getElementById("finishDay").addEventListener("click",()=>{
  const c=countForDay(selectedDay);
  if(!c.complete){alert("Mày hãy tích hoàn thành tất cả các hiệp và mục trong ngày trước nhé.");return}
  alert("Hoàn thành ngày "+selectedDay+"/56. Tiếp tục giữ nhịp nhé!");
});
render();
updateLiveClock();
setInterval(updateLiveClock,1000);
initCloudSync();
