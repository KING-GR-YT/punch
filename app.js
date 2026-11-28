import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, setDoc, deleteDoc, getDocs, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Add your Firebase web app config below to enable cloud sync.
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const STORAGE_KEY = 'punchclock-records-v1';
const records = new Map();
let db = null;
let deferredInstallPrompt = null;
const $ = (id) => document.getElementById(id);

const pad = (n) => String(n).padStart(2,'0');
const todayKey = (d=new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const formatTime = (iso) => iso ? new Date(iso).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '--:--';
const formatDate = (key) => new Date(`${key}T12:00:00`).toLocaleDateString([], {weekday:'short',day:'2-digit',month:'short',year:'numeric'});
const durationMinutes = (rec) => rec.punchIn && rec.punchOut ? Math.max(0,Math.round((new Date(rec.punchOut)-new Date(rec.punchIn))/60000)) : 0;
const durationText = (mins) => `${Math.floor(mins/60)}h ${pad(mins%60)}m`;
function localIsoNow(){return new Date().toISOString()}
function loadLocal(){try{const data=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]');data.forEach(r=>records.set(r.date,r));}catch(e){console.warn('Local records load issue',e)}}
function saveLocal(){localStorage.setItem(STORAGE_KEY,JSON.stringify([...records.values()].sort((a,b)=>b.date.localeCompare(a.date))));}
function firebaseConfigured(){return firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_') && firebaseConfig.projectId && !firebaseConfig.projectId.startsWith('YOUR_')}
async function initFirebase(){if(!firebaseConfigured()){setSync('local',false);return;}try{const app=initializeApp(firebaseConfig);db=getFirestore(app);setSync('Firebase connected',true);const snap=await getDocs(collection(db,'punchRecords'));snap.forEach(s=>{const data=s.data();if(data?.date)records.set(data.date,data)});saveLocal();render();}catch(err){console.warn('Firebase unavailable, local mode',err);setSync('Local mode',false)}}
function setSync(label,online){const el=$('syncStatus');el.classList.toggle('online',!!online);el.querySelector('span:last-child').textContent=label;}
async function cloudSave(rec){if(!db)return;try{await setDoc(doc(db,'punchRecords',rec.date),rec);setSync('Firebase connected',true);}catch(err){console.error(err);setSync('Local save · sync error',false);toast('Saved on this device. Cloud sync failed.');}}
async function cloudDelete(date){if(!db)return;try{await deleteDoc(doc(db,'punchRecords',date));}catch(e){console.warn(e)}}
function toast(message){const t=$('toast');t.textContent=message;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2400)}
function clock(){const now=new Date();$('liveClock').innerHTML=`${now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}<span>${now.toLocaleTimeString([], {second:'2-digit'})}</span>`;$('liveDate').textContent=now.toLocaleDateString([], {weekday:'long',day:'numeric',month:'long',year:'numeric'});const active=records.get(todayKey());if(active?.punchIn&&!active.punchOut){const mins=Math.max(0,Math.floor((now-new Date(active.punchIn))/60000));$('todayDuration').textContent=durationText(mins);}}
function render(){const today=records.get(todayKey());const inBtn=$('punchInBtn'),outBtn=$('punchOutBtn');inBtn.disabled=!!today?.punchIn;outBtn.disabled=!today?.punchIn||!!today?.punchOut;
 $('todayIn').textContent=formatTime(today?.punchIn);$('todayOut').textContent=formatTime(today?.punchOut);$('todayDuration').textContent=durationText(today?durationMinutes(today):0);
 const chip=$('statusChip');chip.className='status-chip';if(today?.punchIn&&!today.punchOut){chip.classList.add('active');chip.innerHTML='<span class="status-dot"></span> IN PROGRESS';$('todayStatus').textContent='You’re on the clock.';}else if(today?.punchOut){chip.classList.add('complete');chip.innerHTML='<span class="status-dot"></span> COMPLETED';$('todayStatus').textContent='Day completed. Nice work!';}else{chip.innerHTML='<span class="status-dot"></span> NOT STARTED';$('todayStatus').textContent='Ready to start?';}
 const filter=$('monthFilter').value||todayKey().slice(0,7);const monthRows=[...records.values()].filter(r=>r.date.startsWith(filter)).sort((a,b)=>b.date.localeCompare(a.date));const completed=monthRows.filter(r=>r.punchOut);const total=completed.reduce((sum,r)=>sum+durationMinutes(r),0);$('monthDays').innerHTML=`${monthRows.length} <small>days</small>`;$('monthHours').innerHTML=`${Math.floor(total/60)}h <small>${total%60}m</small>`;const avg=completed.length?Math.round(total/completed.length):0;$('averageHours').innerHTML=`${Math.floor(avg/60)}h <small>${avg%60}m</small>`;
 const tbody=$('historyBody');tbody.innerHTML='';monthRows.forEach(r=>{const tr=document.createElement('tr');tr.innerHTML=`<td class="date-cell">${formatDate(r.date)}</td><td>${formatTime(r.punchIn)}</td><td>${formatTime(r.punchOut)}</td><td class="duration-cell">${r.punchOut?durationText(durationMinutes(r)):'—'}</td><td><span class="row-status ${r.punchOut?'':'pending'}">${r.punchOut?'COMPLETE':'IN PROGRESS'}</span></td><td><div class="row-actions"><button data-edit="${r.date}">Edit</button><button data-delete="${r.date}">Delete</button></div></td>`;tbody.appendChild(tr);});$('emptyState').classList.toggle('show',monthRows.length===0);$('recordCount').textContent=`${monthRows.length} record${monthRows.length===1?'':'s'}`;}
$('punchInBtn').addEventListener('click',async()=>{const date=todayKey();if(records.get(date)?.punchIn){toast('You have already punched in today.');return;}const rec={date,punchIn:localIsoNow(),punchOut:null,updatedAt:localIsoNow()};records.set(date,rec);saveLocal();render();await cloudSave(rec);toast('Punch in recorded. Have a productive day!');});
$('punchOutBtn').addEventListener('click',async()=>{const date=todayKey(),rec=records.get(date);if(!rec?.punchIn||rec.punchOut){toast('No active punch-in to finish.');return;}rec.punchOut=localIsoNow();rec.updatedAt=localIsoNow();records.set(date,rec);saveLocal();render();await cloudSave(rec);toast('Punch out recorded. Your day is complete!');});
$('monthFilter').value=todayKey().slice(0,7);$('monthFilter').addEventListener('change',render);
$('historyBody').addEventListener('click',async(e)=>{const edit=e.target.closest('[data-edit]');const del=e.target.closest('[data-delete]');if(edit){const rec=records.get(edit.dataset.edit);if(!rec)return;$('editDate').value=rec.date;$('editDateInput').value=rec.date;$('editIn').value=rec.punchIn?new Date(rec.punchIn).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';$('editOut').value=rec.punchOut?new Date(rec.punchOut).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';$('editDialog').showModal();}if(del){const date=del.dataset.delete;if(confirm(`Delete attendance record for ${formatDate(date)}?`)){records.delete(date);saveLocal();render();await cloudDelete(date);toast('Record deleted.');}}});
$('editDateInput').addEventListener('change',()=>{$('editDate').value=$('editDateInput').value});
function timeToIso(date,time){if(!time)return null;const [h,m]=time.split(':').map(Number);const d=new Date(`${date}T00:00:00`);d.setHours(h,m,0,0);return d.toISOString();}
$('editForm').addEventListener('submit',async(e)=>{e.preventDefault();const date=$('editDateInput').value,inTime=$('editIn').value,outTime=$('editOut').value;if(!date||!inTime){toast('Date and punch-in time are required.');return;}if(outTime&&outTime<=inTime){toast('Punch-out must be after punch-in. Overnight shifts are not supported in this version.');return;}const rec={date,punchIn:timeToIso(date,inTime),punchOut:outTime?timeToIso(date,outTime):null,updatedAt:localIsoNow()};records.delete($('editDate').value);records.set(date,rec);saveLocal();render();$('editDialog').close();await cloudSave(rec);toast('Attendance updated.');});
['closeEdit','cancelEdit'].forEach(id=>$(id).addEventListener('click',()=>$('editDialog').close()));
$('exportBtn').addEventListener('click',()=>{const month=$('monthFilter').value;const rows=[...records.values()].filter(r=>r.date.startsWith(month)).sort((a,b)=>a.date.localeCompare(b.date));if(!rows.length){toast('No records to export for this month.');return;}const data=rows.map(r=>({Date:r.date,'Punch In':r.punchIn?new Date(r.punchIn).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'', 'Punch Out':r.punchOut?new Date(r.punchOut).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'', 'Working Hours':r.punchOut?durationText(durationMinutes(r)):'Pending','Total Minutes':durationMinutes(r),Status:r.punchOut?'Complete':'In Progress'}));const worksheet=XLSX.utils.json_to_sheet(data);worksheet['!cols']=[{wch:15},{wch:14},{wch:14},{wch:16},{wch:14},{wch:14}];const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,worksheet,'Attendance');XLSX.writeFile(workbook,`PunchClock-${month}.xlsx`);toast('Excel file exported.');});
window.addEventListener('beforeinstallprompt',(e)=>{e.preventDefault();deferredInstallPrompt=e;$('installBtn').hidden=false;});$('installBtn').addEventListener('click',async()=>{if(!deferredInstallPrompt)return;deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;$('installBtn').hidden=true;});
if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.warn));}
loadLocal();render();clock();setInterval(clock,1000);initFirebase();
