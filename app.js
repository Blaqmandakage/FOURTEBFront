/* FOURTEB Model Nursery and Primary School — Vanilla JavaScript frontend
   API routes are relative to /fourteb/school. Configure API_BASE if your host changes. */
const API_BASE = "https://fourteb.onrender.com/fourteb/school";
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const state = { token: localStorage.getItem("fourteb_token") || "", user: null, view: "overview", cache: {}, apiSelected: null };

const endpointGroups = [
  ["Main", [{m:"GET",p:"/",d:"API health check",auth:false}]],
  ["Authentication", [{m:"POST",p:"/auth/login",d:"Staff login",auth:false}]],
  ["Staff", [
    {m:"POST",p:"/staff",d:"Create staff",role:"Admin"},{m:"GET",p:"/staff",d:"List staff",role:"Admin"},
    {m:"GET",p:"/staff/:id",d:"Get staff by ID",role:"Admin"},{m:"PUT",p:"/staff/:id",d:"Update staff",role:"Admin"},
    {m:"DELETE",p:"/staff/:id",d:"Deactivate staff",role:"Admin"},{m:"PATCH",p:"/staff/:id/reactivate",d:"Reactivate staff",role:"Admin"}]],
  ["Students", [
    {m:"POST",p:"/students",d:"Register student (multipart studentPhoto)",role:"Admin, Registrar",upload:true},
    {m:"GET",p:"/students",d:"List students",role:"Admin, Registrar"},{m:"GET",p:"/students/:id",d:"Get student",role:"Admin, Registrar"},
    {m:"PUT",p:"/students/:id",d:"Update student",role:"Admin, Registrar"},
    {m:"PATCH",p:"/students/:id/deactivate",d:"Deactivate student",role:"Admin, Registrar"},
    {m:"PATCH",p:"/students/:id/reactivate",d:"Reactivate student",role:"Admin, Registrar"},
    {m:"PATCH",p:"/students/:id/promote",d:"Promote student",role:"Admin, Registrar"},
    {m:"PATCH",p:"/students/:id/photo",d:"Replace student photo (multipart)",role:"Admin, Registrar",upload:true}]],
  ["Classes", [{m:"GET",p:"/classes",d:"List classes",role:"Admin, Registrar"},{m:"GET",p:"/classes/summary",d:"Class summary",role:"Admin, Registrar"},{m:"GET",p:"/classes/:className/students",d:"Students by class",role:"Admin, Registrar"}]],
  ["Guardians", [
    {m:"POST",p:"/guardians",d:"Create guardian",role:"Admin, Registrar"},{m:"GET",p:"/guardians",d:"List guardians",role:"Admin, Registrar"},
    {m:"GET",p:"/guardians/:id",d:"Get guardian",role:"Admin, Registrar"},{m:"GET",p:"/guardians/:id/students",d:"Students linked to guardian",role:"Admin, Registrar"},
    {m:"PUT",p:"/guardians/:id",d:"Update guardian",role:"Admin, Registrar"},{m:"PATCH",p:"/guardians/:id/deactivate",d:"Deactivate guardian",role:"Admin, Registrar"},
    {m:"PATCH",p:"/guardians/:id/reactivate",d:"Reactivate guardian",role:"Admin, Registrar"},
    {m:"POST",p:"/guardians/link-student",d:"Link guardian to student",role:"Admin, Registrar"},
    {m:"DELETE",p:"/guardians/unlink-student",d:"Unlink guardian from student",role:"Admin, Registrar"}]],
  ["Attendance", [
    {m:"POST",p:"/attendance",d:"Mark attendance",role:"Admin, Registrar, Teacher"},
    {m:"GET",p:"/attendance/class",d:"Class attendance",role:"Admin, Registrar, Teacher"},
    {m:"GET",p:"/attendance/student/:studentId",d:"Student attendance",role:"Admin, Registrar, Teacher"},
    {m:"GET",p:"/attendance/student/:studentId/summary",d:"Student attendance summary",role:"Admin, Registrar, Teacher"},
    {m:"PUT",p:"/attendance/:attendanceId",d:"Update attendance",role:"Admin, Registrar, Teacher"},
    {m:"DELETE",p:"/attendance/:attendanceId",d:"Soft-delete attendance",role:"Admin, Registrar"}]],
  ["Dashboard", [
    {m:"GET",p:"/dashboard/overview",d:"Overview totals",role:"Admin"},{m:"GET",p:"/dashboard/class-distribution",d:"Class distribution",role:"Admin"},
    {m:"GET",p:"/dashboard/recent-students",d:"Recent students",role:"Admin"},{m:"GET",p:"/dashboard/recent-staff",d:"Recent staff",role:"Admin"},
    {m:"GET",p:"/dashboard/attendance-today",d:"Today's attendance",role:"Admin"}]],
  ["Academic sessions", [
    {m:"POST",p:"/academic-sessions",d:"Create academic session",role:"Admin"},{m:"GET",p:"/academic-sessions",d:"List academic sessions",role:"Admin"},
    {m:"GET",p:"/academic-sessions/:id",d:"Get academic session",role:"Admin"},{m:"PUT",p:"/academic-sessions/:id",d:"Update academic session",role:"Admin"},
    {m:"PATCH",p:"/academic-sessions/:id/set-current",d:"Set current session",role:"Admin"},
    {m:"PATCH",p:"/academic-sessions/:id/deactivate",d:"Deactivate session",role:"Admin"},
    {m:"PATCH",p:"/academic-sessions/:id/reactivate",d:"Reactivate session",role:"Admin"}]],
  ["Development test routes", [
    {m:"GET",p:"/test/protected",d:"Test authentication"},{m:"GET",p:"/test/admin",d:"Test admin role"},
    {m:"GET",p:"/test/registration",d:"Test registrar role"},{m:"POST",p:"/upload-test",d:"Test photo upload",upload:true}]]
];

const endpointCount = endpointGroups.reduce((n,g)=>n+g[1].length,0);
const titles = {overview:["SCHOOL OVERVIEW","Good day","Here is what is happening across your school today."],students:["STUDENT RECORDS","Students","Manage admissions, student details and class placement."],staff:["STAFF DIRECTORY","Staff","Manage authorised members of the school team."],classes:["CLASS MANAGEMENT","Classes","View class groups and their student lists."],guardians:["GUARDIAN DIRECTORY","Guardians","Maintain guardian records and student relationships."],attendance:["ATTENDANCE","Attendance","Record and review student attendance."],sessions:["ACADEMIC CALENDAR","Academic sessions","Manage school sessions and the current academic year."],api:["DEVELOPER TOOLS","API explorer","Run the configured FOURTEB API endpoints directly."]};

function escapeHtml(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function toast(msg,error=false){const el=document.createElement("div");el.className="toast"+(error?" error":"");el.textContent=msg;$("#toastRegion").append(el);setTimeout(()=>el.remove(),3600);}
function setConnection(ok,label){const el=$("#connectionStatus");el.className="connection-pill "+(ok?"online":"offline");el.innerHTML=`<i></i>${label}`;}
async function api(path, options={}) {
  const headers={...(options.headers||{})};
  if(state.token) headers.Authorization=`Bearer ${state.token}`;
  if(options.body && !(options.body instanceof FormData)) headers["Content-Type"]="application/json";
  const res=await fetch(API_BASE+path,{...options,headers});
  const raw=await res.text(); let data; try{data=raw?JSON.parse(raw):{};}catch{data=raw;}
  if(!res.ok){const msg=(data&&data.message)||`Request failed (${res.status})`;throw new Error(msg);}
  return data;
}
function cleanUserNamePart(value){
  return String(value||"").replace(/node\s+server\.js/gi, "").replace(/\s+/g, " ").trim();
}
function displayUserName(user){
  const first=cleanUserNamePart(user?.firstName);
  const last=cleanUserNamePart(user?.lastName);
  const combined=[first,last].filter(Boolean).join(" ").trim();
  return combined || cleanUserNamePart(user?.name) || user?.email || "Staff";
}
function setSignedIn(user){
  state.user=user||{};
  const isAdmin=state.user.role==="admin";
  $("#publicGate").hidden=true;$("#loginOverlay").hidden=true;$("#appShell").hidden=false;$("#workspace").hidden=false;$("#logoutBtn").hidden=false;
  const shownName=displayUserName(state.user);
  $("#userLabel").textContent=shownName;
  $("#userChip .avatar").textContent=shownName.charAt(0).toUpperCase() || "S";
  // Staff accounts can access operational areas; only admins manage staff and academic sessions.
  $$('.nav-link[data-view="staff"], .nav-link[data-view="sessions"], .nav-link[data-view="overview"], .nav-link[data-view="api"]').forEach(el=>el.hidden=!isAdmin);
  if(!isAdmin && ["overview","staff","sessions","api"].includes(state.view)) state.view="students";
  renderView(state.view);checkHealth();
}
function signOut(){state.token="";state.user=null;$$(".nav-link").forEach(el=>el.hidden=false);localStorage.removeItem("fourteb_token");localStorage.removeItem("fourteb_user");$("#appShell").hidden=true;$("#workspace").hidden=true;$("#loginOverlay").hidden=true;$("#publicGate").hidden=false;$("#logoutBtn").hidden=true;$("#loginForm").reset();$("#loginMessage").textContent="";setConnection(false,"Sign in required");}
async function checkHealth(){try{await api("/");setConnection(true,"API connected");}catch(e){setConnection(false,"API unavailable");}}
function setView(view){if(["overview","staff","sessions","api"].includes(view)&&state.user?.role!=="admin"){toast("This section is available to administrators only.",true);return;}state.view=view;$$(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===view));$("#crumb").textContent=titles[view][1];renderView(view);$("#sidebar").classList.remove("open");}
function heading(view){const t=titles[view];$("#pageEyebrow").textContent=t[0];$("#pageTitle").innerHTML=`${t[1]} <span class="heading-leaf">✦</span>`;$("#pageDescription").textContent=t[2];$("#primaryAction").hidden=!["students","staff","guardians","attendance","sessions"].includes(view);$("#primaryAction").textContent=({students:"＋ New student",staff:"＋ Add staff",guardians:"＋ Add guardian",attendance:"＋ Mark attendance",sessions:"＋ New session"})[view]||"＋ New";}

function stat(label,value,note,icon){return `<article class="stat-card"><div class="stat-top">${label}<span class="stat-icon">${icon}</span></div><div class="stat-value">${value??"—"}</div><div class="stat-note">${note}</div></article>`;}
function tableMarkup(headers,rows,empty="No records found."){return `<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.join(""):`<tr><td colspan="${headers.length}"><div class="empty-state"><b>${empty}</b>Records will appear here when available.</div></td></tr>`}</tbody></table></div>`;}
function fullName(x){return [x.firstName,x.otherNames,x.lastName].filter(Boolean).join(" ")||"—";}
function statusPill(active){return `<span class="status ${active===false?"inactive":""}">${active===false?"Inactive":"Active"}</span>`;}
async function renderView(view){heading(view);const root=$("#viewContent");root.innerHTML=`<div class="empty-state"><b>Loading ${view}…</b>Please wait while we contact the school API.</div>`;try{
  if(view==="overview") await renderOverview(root);
  if(view==="students") await renderStudents(root);
  if(view==="staff") await renderStaff(root);
  if(view==="classes") await renderClasses(root);
  if(view==="guardians") await renderGuardians(root);
  if(view==="attendance") await renderAttendance(root);
  if(view==="sessions") await renderSessions(root);
  if(view==="api") renderApiExplorer(root);
}catch(e){root.innerHTML=`<div class="panel"><div class="empty-state"><b>Could not load this section</b>${escapeHtml(e.message)}<br><br><button class="btn btn-light" onclick="location.reload()">Reload page</button></div></div>`;}}
async function getData(path){const d=await api(path);return d.data??d;}
async function renderOverview(root){
  const [ov,dist,recent,att]=await Promise.allSettled([getData("/dashboard/overview"),getData("/dashboard/class-distribution"),getData("/dashboard/recent-students"),getData("/dashboard/attendance-today")]);
  const o=ov.status==="fulfilled"?(ov.value||{}):{}, distribution=dist.status==="fulfilled"?(Array.isArray(dist.value)?dist.value:dist.value.data||[]):[], students=recent.status==="fulfilled"?(Array.isArray(recent.value)?recent.value:[]):[], attendance=att.status==="fulfilled"?(att.value||{}):{};
  const total=o.totalStudents??o.students?.total??"—",active=o.activeStudents??o.students?.active??"—",staff=o.activeStaff??o.totalStaff??"—";
  const counts=Array.isArray(distribution)?distribution:[];const max=Math.max(1,...counts.map(x=>x.totalStudents||x.count||0));
  root.innerHTML=`<div class="stats-grid">${stat("Total students",total,"All registered student records","♙")}${stat("Active students",active,"Currently enrolled students","✓")}${stat("Active staff",staff,"School team members","♧")}${stat("Attendance today",attendance.total??attendance.totalRecords??"—","Records for today","◷")}</div>
  <div class="dashboard-grid"><section class="panel"><div class="panel-head"><h3>Students by class</h3><span>Active enrolment</span></div><div class="class-bars">${counts.length?counts.map(x=>{let n=x.totalStudents??x.count??0;return `<div class="bar-row"><span>${escapeHtml(x._id||x.className||"Class")}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100,n/max*100)}%"></div></div><b>${n}</b></div>`}).join(""):`<div class="empty-state">Class distribution is not available yet.</div>`}</div></section>
  <section class="panel"><div class="panel-head"><h3>Today's attendance</h3><span>Daily summary</span></div><div class="activity-list">${Object.entries(attendance.statusCounts||attendance.summary||attendance).filter(([k,v])=>typeof v==="number"&&["Present","Absent","Late","Excused"].includes(k)).map(([k,v])=>`<div class="activity-item"><div class="activity-avatar">${k[0]}</div><div><b>${k}</b><small>${v} student records</small></div></div>`).join("")||`<div class="empty-state">Attendance summary will appear when records are available.</div>`}</div></section></div>
  <section class="table-panel" style="margin-top:17px"><div class="table-toolbar"><h3>Recently registered students</h3><button class="text-btn" data-goto="students">View students →</button></div>${tableMarkup(["Admission no.","Student","Class","Registered"],students.map(s=>`<tr><td><strong>${escapeHtml(s.admissionNumber||"—")}</strong></td><td>${escapeHtml(fullName(s))}</td><td>${escapeHtml(s.currentClass||"—")}</td><td>${s.createdAt?new Date(s.createdAt).toLocaleDateString():"—"}</td></tr>`))}</section>`;
  if([ov,dist,recent,att].some(x=>x.status==="rejected"))toast("Some dashboard cards could not load. Check dashboard endpoint response formats.",true);
}
async function renderStudents(root){const data=await getData("/students");const arr=Array.isArray(data)?data:data.students||[];state.cache.students=arr;root.innerHTML=`<section class="table-panel"><div class="table-toolbar"><h3>Student directory <span class="hint">(${arr.length} records)</span></h3><div class="toolbar-actions"><input class="search-input" id="tableSearch" placeholder="Search students…"><button class="btn btn-primary btn-small" data-action="new-student">＋ Add student</button></div></div><div id="tableHolder">${studentTable(arr)}</div></section>`;$("#tableSearch").addEventListener("input",e=>$("#tableHolder").innerHTML=studentTable(arr.filter(s=>JSON.stringify(s).toLowerCase().includes(e.target.value.toLowerCase()))));}
function studentTable(arr){return tableMarkup(["Photo","Admission no.","Student name","Class","Gender","Status","Actions"],arr.map(s=>{const photo=photoUrl(s),name=fullName(s);return `<tr><td><div class="student-directory-photo">${photo?`<img src="${escapeHtml(photo)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.style.display='none';this.parentElement.classList.add('photo-missing')">`:`<span>♙</span>`}</div></td><td><strong>${escapeHtml(s.admissionNumber||"—")}</strong></td><td><strong>${escapeHtml(name)}</strong></td><td>${escapeHtml(s.currentClass||"—")}</td><td>${escapeHtml(s.gender||"—")}</td><td>${statusPill(s.isActive)}</td><td><div class="row-actions"><button class="text-btn" data-action="view-student" data-id="${escapeHtml(s._id||"")}">View</button><button class="text-btn" data-action="edit-student" data-id="${escapeHtml(s._id||"")}">Edit</button><button class="text-btn ${s.isActive===false?"":"danger"}" data-action="${s.isActive===false?"reactivate-student":"deactivate-student"}" data-id="${escapeHtml(s._id||"")}">${s.isActive===false?"Reactivate":"Deactivate"}</button></div></td></tr>`;}));}
async function renderStaff(root){const data=await getData("/staff");const arr=Array.isArray(data)?data:data.staff||[];state.cache.staff=arr;root.innerHTML=`<section class="table-panel"><div class="table-toolbar"><h3>Staff directory (${arr.length})</h3><div class="toolbar-actions"><input class="search-input" id="tableSearch" placeholder="Search staff…"><button class="btn btn-primary btn-small" data-action="new-staff">＋ Add staff</button></div></div><div id="tableHolder">${staffTable(arr)}</div></section>`;$("#tableSearch").addEventListener("input",e=>$("#tableHolder").innerHTML=staffTable(arr.filter(s=>JSON.stringify(s).toLowerCase().includes(e.target.value.toLowerCase()))));}
function staffTable(arr){return tableMarkup(["Staff member","Email","Role","Status","Actions"],arr.map(s=>`<tr><td><strong>${escapeHtml(fullName(s))}</strong></td><td>${escapeHtml(s.email||"—")}</td><td>${escapeHtml(s.role||"—")}</td><td>${statusPill(s.isActive)}</td><td><div class="row-actions"><button class="text-btn" data-action="edit-staff" data-id="${s._id}">Edit</button><button class="text-btn danger" data-action="${s.isActive===false?"reactivate-staff":"deactivate-staff"}" data-id="${s._id}">${s.isActive===false?"Reactivate":"Deactivate"}</button></div></td></tr>`));}
async function renderClasses(root){
  const [classesResult,summaryResult]=await Promise.allSettled([
    getData("/classes"),
    getData("/classes/summary")
  ]);
  if(classesResult.status==="rejected") throw classesResult.reason;
  const raw=classesResult.value;
  const arr=Array.isArray(raw)?raw:(raw.classes||[]);
  const summary=summaryResult.status==="fulfilled"?summaryResult.value:{};
  const summaryRows=Array.isArray(summary)?summary:(summary.classes||summary.summary||[]);
  const counts={};
  summaryRows.forEach(row=>{
    const name=row.className||row._id||row.name;
    if(name) counts[name]=row.totalStudents??row.studentCount??row.count??0;
  });
  const classNames=arr.map(c=>typeof c==="string"?c:(c.className||c.name)).filter(Boolean);
  root.innerHTML=`<section class="classes-overview">
    <div class="classes-intro"><div><span class="eyebrow">CLASS DIRECTORY</span><h2>Explore each class</h2><p>Select a class to view its pupil register, photographs and student records.</p></div><div class="classes-total"><strong>${classNames.length}</strong><span>Class groups</span></div></div>
    <div class="class-card-grid">${classNames.map(name=>`<article class="class-register-card">
      <div class="class-card-top"><span class="class-card-icon">▤</span><span class="class-card-tag">CLASS GROUP</span></div>
      <h3>${escapeHtml(name)}</h3><p><strong>${counts[name]??"—"}</strong> ${counts[name]===1?"pupil":"pupils"} registered</p>
      <button class="btn btn-primary btn-small" data-action="class-students" data-class="${escapeHtml(name)}">Open class register <span>→</span></button>
    </article>`).join("")||`<div class="class-empty"><b>No class groups available</b><span>Class groups will appear here when the school API returns them.</span></div>`}</div>
  </section>`;
}
function photoUrl(student){
  return student.studentPhoto?.url||student.photoUrl||student.imageUrl||student.photo||"";
}
function studentPdfUrl(student){
  return student.studentPDF?.url||student.pdfUrl||student.recordPdfUrl||"";
}
function classStudentCard(student){
  const photo=photoUrl(student);
  const name=fullName(student);
  return `<article class="class-pupil-card">
    <div class="class-pupil-photo">${photo?`<img src="${escapeHtml(photo)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.parentElement.innerHTML='<span>♙</span>'">`:`<span>♙</span>`}</div>
    <div class="class-pupil-info"><div class="class-pupil-heading"><div><h3>${escapeHtml(name)}</h3><span>${escapeHtml(student.admissionNumber||"Admission number unavailable")}</span></div>${statusPill(student.isActive)}</div>
      <div class="class-pupil-meta"><span><small>Gender</small><b>${escapeHtml(student.gender||"—")}</b></span><span><small>Date of birth</small><b>${student.dateOfBirth?new Date(student.dateOfBirth).toLocaleDateString():"—"}</b></span></div>
      <div class="class-pupil-actions"><button class="btn btn-light btn-small" data-action="class-student-profile" data-id="${escapeHtml(student._id||"")}">View profile</button>${studentPdfUrl(student)?`<a class="btn btn-primary btn-small" href="${escapeHtml(studentPdfUrl(student))}" target="_blank" rel="noopener">Download PDF ↗</a>`:""}</div>
    </div>
  </article>`;
}
function showClassRegister(className,students){
  const rows=Array.isArray(students)?students:(students.students||students.data||[]);
  const html=`<div class="class-register">
    <div class="class-register-summary"><div><span class="eyebrow">PUPIL DIRECTORY</span><h3>${escapeHtml(className)}</h3><p>${rows.length} ${rows.length===1?"pupil":"pupils"} in this class</p></div><div class="class-register-count">${rows.length}</div></div>
    <div class="class-register-list">${rows.map(classStudentCard).join("")||`<div class="class-empty"><b>No pupils registered in ${escapeHtml(className)}</b><span>Students assigned to this class will appear here.</span></div>`}</div>
  </div>`;
  openModal(`${className} — Class Register`,html,async()=>{});
  $("#modalBody").closest(".modal").classList.add("class-register-dialog");
}
function showClassStudentProfile(student){
  const photo=photoUrl(student),pdf=studentPdfUrl(student);
  const details=[
    ["Admission number",student.admissionNumber],["Class",student.currentClass],
    ["Gender",student.gender],["Date of birth",student.dateOfBirth?new Date(student.dateOfBirth).toLocaleDateString():""],
    ["Guardian",student.guardianName],["Guardian phone",student.guardianPhone],
    ["Address",student.address]
  ].filter(([,v])=>v);
  openModal("Pupil profile",`<div class="class-profile">
    <div class="class-profile-photo">${photo?`<img src="${escapeHtml(photo)}" alt="${escapeHtml(fullName(student))}">`:"♙"}</div>
    <div class="class-profile-main"><span class="eyebrow">STUDENT RECORD</span><h3>${escapeHtml(fullName(student))}</h3>${statusPill(student.isActive)}
      <div class="class-profile-details">${details.map(([k,v])=>`<div><small>${escapeHtml(k)}</small><b>${escapeHtml(v)}</b></div>`).join("")}</div>
      ${pdf?`<a class="btn btn-primary" href="${escapeHtml(pdf)}" target="_blank" rel="noopener">Download student PDF ↗</a>`:""}
    </div>
  </div><div class="modal-actions"><button class="btn btn-light" id="profileClose">Close</button></div>`,async()=>{});
  $("#profileClose").onclick=()=>$("#modalBackdrop").hidden=true;
}

async function renderGuardians(root){const data=await getData("/guardians");const arr=Array.isArray(data)?data:data.guardians||[];state.cache.guardians=arr;root.innerHTML=`<section class="table-panel"><div class="table-toolbar"><h3>Guardian directory (${arr.length})</h3><div class="toolbar-actions"><input class="search-input" id="tableSearch" placeholder="Search guardians…"><button class="btn btn-primary btn-small" data-action="new-guardian">＋ Add guardian</button></div></div><div id="tableHolder">${guardianTable(arr)}</div></section>`;$("#tableSearch").addEventListener("input",e=>$("#tableHolder").innerHTML=guardianTable(arr.filter(s=>JSON.stringify(s).toLowerCase().includes(e.target.value.toLowerCase()))));}
function guardianTable(arr){return tableMarkup(["Guardian","Phone","Email","Relationship","Status","Actions"],arr.map(g=>`<tr><td><strong>${escapeHtml(fullName(g))}</strong></td><td>${escapeHtml(g.phone||"—")}</td><td>${escapeHtml(g.email||"—")}</td><td>${escapeHtml(g.relationship||"—")}</td><td>${statusPill(g.isActive)}</td><td><button class="text-btn" data-action="guardian-students" data-id="${g._id}">Linked students</button><button class="text-btn" data-action="edit-guardian" data-id="${g._id}">Edit</button></td></tr>`));}
async function renderAttendance(root){const data=await getData("/classes");const classes=Array.isArray(data)?data:data.classes||[];root.innerHTML=`<div class="content-grid"><article class="quick-card"><span class="eyebrow">ATTENDANCE ENTRY</span><h3>Mark attendance</h3><p>Record a student's attendance status for a selected date and class.</p><button class="btn btn-primary btn-small" data-action="new-attendance">＋ Mark attendance</button></article><article class="quick-card"><span class="eyebrow">STUDENT HISTORY</span><h3>Attendance records</h3><p>Look up an individual student's attendance history and summary.</p><button class="btn btn-light btn-small" data-action="attendance-lookup">Find records →</button></article><article class="quick-card"><span class="eyebrow">CLASS REGISTER</span><h3>Class attendance</h3><p>Retrieve attendance records for a class and date.</p><button class="btn btn-light btn-small" data-action="class-attendance">View class attendance →</button></article></div>`;}
async function renderSessions(root){const data=await getData("/academic-sessions");const arr=Array.isArray(data)?data:data.sessions||[];state.cache.sessions=arr;root.innerHTML=`<section class="table-panel"><div class="table-toolbar"><h3>Academic sessions (${arr.length})</h3><button class="btn btn-primary btn-small" data-action="new-session">＋ New session</button></div>${tableMarkup(["Session","Start date","End date","Current","Status","Actions"],arr.map(s=>`<tr><td><strong>${escapeHtml(s.name)}</strong></td><td>${s.startDate?new Date(s.startDate).toLocaleDateString():"—"}</td><td>${s.endDate?new Date(s.endDate).toLocaleDateString():"—"}</td><td>${s.isCurrent?'<span class="status">Current</span>':"—"}</td><td>${statusPill(s.isActive)}</td><td><div class="row-actions">${!s.isCurrent&&s.isActive?`<button class="text-btn" data-action="set-current" data-id="${s._id}">Set current</button>`:""}<button class="text-btn" data-action="edit-session" data-id="${s._id}">Edit</button><button class="text-btn" data-action="${s.isActive===false?"reactivate-session":"deactivate-session"}" data-id="${s._id}">${s.isActive===false?"Reactivate":"Deactivate"}</button></div></td></tr>`))}</section>`;}

function renderApiExplorer(root){root.innerHTML=`<div class="api-layout"><aside class="api-list"><h3>Endpoint catalogue <span class="hint">(${endpointCount})</span></h3><div id="apiEndpointList">${endpointGroups.map(([name,items])=>`<div class="api-section-label">${name.toUpperCase()}</div>${items.map((e,i)=>`<button class="api-item" data-api-index="${endpointGroups.flatMap(g=>g[1]).indexOf(e)}"><span class="method ${e.m.toLowerCase()}">${e.m}</span><span>${escapeHtml(e.p)}</span></button>`).join("")}`).join("")}</div></aside><section class="api-workbench"><span class="eyebrow">REQUEST BUILDER</span><h3 id="apiTitle">Select an endpoint</h3><p id="apiDesc">Choose an endpoint from the catalogue. Replace any :parameter in the path with its real value.</p><div class="api-url-row"><select id="apiMethod" class="api-select"><option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option></select><input id="apiPath" class="api-input" value="/" aria-label="Endpoint path"></div><label class="field">Request body (JSON) <textarea id="apiBody" placeholder='{&#10;  "example": "value"&#10;}'></textarea></label><div class="toolbar-actions" style="margin-top:12px"><button class="btn btn-primary" id="sendApi">Send request →</button><span class="hint">Token is attached automatically when signed in.</span></div><div class="panel-head" style="margin-top:22px"><h3>Response</h3><span id="responseStatus">Waiting for request</span></div><pre class="response-box" id="apiResponse">The API response will appear here.</pre></section></div>`;}
function openModal(title,html,onSubmit){$("#modalBackdrop .modal").classList.remove("class-register-dialog");$("#modalTitle").textContent=title;$("#modalBody").innerHTML=html;$("#modalBackdrop").hidden=false;$("#modalBody form")?.addEventListener("submit",async e=>{e.preventDefault();const fd=new FormData(e.currentTarget);try{await onSubmit(fd,e.currentTarget);$("#modalBackdrop").hidden=true;}catch(err){toast(err.message,true);}});}
function field(label,name,type="text",required=true,opts={}){return `<label class="field">${label}${type==="select"?`<select name="${name}" ${required?"required":""}>${opts.options.map(x=>`<option value="${x}">${x}</option>`).join("")}</select>`:type==="textarea"?`<textarea name="${name}" ${required?"required":""}></textarea>`:`<input name="${name}" type="${type}" ${required?"required":""} ${opts.accept?`accept="${opts.accept}"`:""} ${opts.placeholder?`placeholder="${opts.placeholder}"`:""}>`}</label>`;}
function formModal(title,fields,submitLabel,handler){openModal(title,`<form><div class="form-grid">${fields.join("")}</div><div class="modal-actions"><button type="button" class="btn btn-light" id="cancelModal">Cancel</button><button class="btn btn-primary">${submitLabel}</button></div></form>`,handler);$("#cancelModal").onclick=()=>$("#modalBackdrop").hidden=true;}
async function action(action,id,extra){try{
if(action==="new-student")return formModal("Register a student",[field("First name","firstName"),field("Last name","lastName"),field("Other names","otherNames", "text",false),field("Gender","gender","select",true,{options:["Male","Female"]}),field("Date of birth","dateOfBirth","date"),field("Class","currentClass","select",true,{options:["Creche","Nursery 1","Nursery 2","Primary 1","Primary 2","Primary 3","Primary 4","Primary 5"]}),field("Guardian name","guardianName"),field("Guardian phone","guardianPhone","tel"),field("Guardian email","guardianEmail","email",false),field("Student photo","studentPhoto","file",true,{accept:"image/png,image/jpeg"})],"Register student",async(fd)=>{const body=new FormData();for(const [k,v] of fd)body.append(k,v);await api("/students",{method:"POST",body});toast("Student registered");renderView("students");});
if(action==="new-staff"){if(state.user?.role!=="admin"){toast("Only an administrator can create staff accounts.",true);return;}return formModal("Create staff account",[field("First name","firstName"),field("Last name","lastName"),field("Email","email","email"),field("Phone","phone","tel"),field("Role","role","select",true,{options:["registrar","teacher","accountant"]}),field("Temporary password","password","password")],"Create staff",async fd=>{await api("/staff",{method:"POST",body:JSON.stringify(Object.fromEntries(fd))});toast("Staff account created. Share the login details securely with the staff member.");renderView("staff");});}
if(action==="new-guardian")return formModal("Create guardian",[field("First name","firstName"),field("Last name","lastName"),field("Phone","phone","tel"),field("Email","email","email",false),field("Relationship","relationship","select",true,{options:["Father","Mother","Uncle","Aunt","Grandfather","Grandmother","Other"]}),field("Address","address","textarea",false)],"Create guardian",async fd=>{await api("/guardians",{method:"POST",body:JSON.stringify(Object.fromEntries(fd))});toast("Guardian created");renderView("guardians");});
if(action==="new-session")return formModal("Create academic session",[field("Session name","name", "text",true,{placeholder:"2026/2027"}),field("Start date","startDate","date"),field("End date","endDate","date")],"Create session",async fd=>{await api("/academic-sessions",{method:"POST",body:JSON.stringify(Object.fromEntries(fd))});toast("Academic session created");renderView("sessions");});
if(action==="new-attendance")return formModal("Mark attendance",[field("Student ID","student"),field("Class","className","select",true,{options:["Creche","Nursery 1","Nursery 2","Primary 1","Primary 2","Primary 3","Primary 4","Primary 5"]}),field("Date","date","date"),field("Status","status","select",true,{options:["Present","Absent","Late","Excused"]}),field("Remarks","remarks","textarea",false)],"Save attendance",async fd=>{await api("/attendance",{method:"POST",body:JSON.stringify(Object.fromEntries(fd))});toast("Attendance recorded");});
if(action==="attendance-lookup")return formModal("Find student attendance",[field("Student ID","studentId")],"Get records",async fd=>{const id=encodeURIComponent(fd.get("studentId"));const d=await api(`/attendance/student/${id}`);showResultModal("Student attendance",d);});
if(action==="class-attendance")return formModal("Class attendance",[field("Class name","className","select",true,{options:["Creche","Nursery 1","Nursery 2","Primary 1","Primary 2","Primary 3","Primary 4","Primary 5"]}),field("Date","date","date",false)],"Get attendance",async fd=>{const q=new URLSearchParams(Object.fromEntries(fd));const d=await api(`/attendance/class?${q}`);showResultModal("Class attendance",d);});
if(action==="class-students"){const d=await api(`/classes/${encodeURIComponent(extra)}/students`);const payload=d.data??d;showClassRegister(extra,payload);return;}
if(action==="class-student-profile"){const d=await api(`/students/${id}`);showClassStudentProfile(d.data??d);return;}
if(action==="guardian-students"){await openGuardianStudents(id);return;}
if(action==="view-student"){const d=await api(`/students/${id}`);showClassStudentProfile(d.data??d);return;}
if(action==="edit-student"||action==="edit-staff"||action==="edit-guardian"||action==="edit-session"){const path=({ "edit-student":"/students/","edit-staff":"/staff/","edit-guardian":"/guardians/","edit-session":"/academic-sessions/"})[action];const d=await api(path+id);const item=d.data||d;const keys=action==="edit-student"?["firstName","lastName","otherNames","gender","dateOfBirth","currentClass","guardianName","guardianPhone","guardianEmail"]:action==="edit-staff"?["firstName","lastName","email","phone","role"]:action==="edit-guardian"?["firstName","lastName","phone","email","relationship","address"]:["name","startDate","endDate"];const f=keys.map(k=>field(k.replace(/[A-Z]/g,m=>" "+m.toLowerCase()).replace(/^./,m=>m.toUpperCase()),k,k.toLowerCase().includes("date")?"date":"text",false));return formModal("Update record",f,"Save changes",async fd=>{const body=Object.fromEntries([...fd].filter(([k,v])=>v!==""));await api(path+id,{method:"PUT",body:JSON.stringify(body)});toast("Record updated");renderView(state.view);});}
const routes={"deactivate-student":["/students/"+id+"/deactivate","PATCH"],"reactivate-student":["/students/"+id+"/reactivate","PATCH"],"deactivate-staff":["/staff/"+id,"DELETE"],"reactivate-staff":["/staff/"+id+"/reactivate","PATCH"],"deactivate-session":["/academic-sessions/"+id+"/deactivate","PATCH"],"reactivate-session":["/academic-sessions/"+id+"/reactivate","PATCH"],"set-current":["/academic-sessions/"+id+"/set-current","PATCH"]};
if(routes[action]){if(!confirm("Are you sure you want to perform this action?"))return;await api(routes[action][0],{method:routes[action][1]});toast("Action completed");renderView(state.view);}
}catch(e){toast(e.message,true);}}

function unwrapList(payload, keys=[]){
  if(Array.isArray(payload)) return payload;
  for(const key of keys){ if(Array.isArray(payload?.[key])) return payload[key]; }
  if(Array.isArray(payload?.data)) return payload.data;
  for(const key of keys){ if(Array.isArray(payload?.data?.[key])) return payload.data[key]; }
  return [];
}
function studentIdOf(student){return student?._id||student?.studentId?._id||student?.studentId||student?.id||"";}
function linkedStudentName(student){return fullName(student)||student?.name||"Student";}
function guardianLinkedMarkup(guardian,linked,allStudents){
  const linkedIds=new Set(linked.map(studentIdOf).filter(Boolean));
  const available=allStudents.filter(s=>{const sid=studentIdOf(s);return sid&&!linkedIds.has(sid);});
  return `<div class="guardian-link-content">
    <div class="guardian-linked-list">${linked.length?linked.map(s=>`<div class="guardian-linked-row"><div class="guardian-linked-student"><span class="guardian-student-avatar">${escapeHtml(linkedStudentName(s).charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(linkedStudentName(s))}</strong><small>${escapeHtml(s.currentClass||s.className||"Class not set")}${s.admissionNumber?` · ${escapeHtml(s.admissionNumber)}`:""}</small></div></div><button class="btn btn-unlink btn-small" data-unlink-student="${escapeHtml(studentIdOf(s))}">Unlink</button></div>`).join(""):`<div class="guardian-no-linked">No students are linked to this guardian yet.</div>`}</div>
    <form id="guardianLinkForm" class="guardian-link-form"><select name="studentId" aria-label="Select a student to link" required><option value="">Select a student to link...</option>${available.map(s=>`<option value="${escapeHtml(studentIdOf(s))}">${escapeHtml(linkedStudentName(s))} (${escapeHtml(s.currentClass||s.className||"No class")})</option>`).join("")}</select><button class="btn btn-primary" type="submit" ${available.length?"":"disabled"}>Link</button></form>
    ${!available.length?`<p class="guardian-link-note">${allStudents.length?"All registered students are already linked to this guardian.":"No students are available. Register a student first."}</p>`:""}
  </div>`;
}
async function openGuardianStudents(guardianId){
  const guardian=(state.cache.guardians||[]).find(g=>String(g._id)===String(guardianId));
  const guardianName=guardian?fullName(guardian):"this guardian";
  openModal(`Students of ${guardianName}`,`<div class="guardian-link-loading">Loading linked students…</div>`,async()=>{});
  async function refresh(){
    const [linkedResponse,studentResponse]=await Promise.all([api(`/guardians/${guardianId}/students`),api("/students")]);
    const linked=unwrapList(linkedResponse,["students","data"]);
    const allStudents=unwrapList(studentResponse,["students","data"]);
    const body=$("#modalBody");
    body.innerHTML=guardianLinkedMarkup(guardian||{},linked,allStudents);
    $("#guardianLinkForm")?.addEventListener("submit",async e=>{
      e.preventDefault();const studentId=new FormData(e.currentTarget).get("studentId");if(!studentId)return;
      const submit=e.currentTarget.querySelector("button[type=submit]");submit.disabled=true;submit.textContent="Linking…";
      try{await api("/guardians/link-student",{method:"POST",body:JSON.stringify({guardianId,studentId})});toast("Student linked successfully");await refresh();}
      catch(err){toast(err.message,true);submit.disabled=false;submit.textContent="Link";}
    });
    $$('[data-unlink-student]',body).forEach(button=>button.addEventListener("click",async()=>{
      const studentId=button.dataset.unlinkStudent;if(!studentId||!confirm("Unlink this student from the guardian?"))return;
      button.disabled=true;button.textContent="Unlinking…";
      try{await api("/guardians/unlink-student",{method:"DELETE",body:JSON.stringify({guardianId,studentId})});toast("Student unlinked");await refresh();}
      catch(err){toast(err.message,true);button.disabled=false;button.textContent="Unlink";}
    }));
  }
  try{await refresh();}catch(err){$("#modalBody").innerHTML=`<div class="guardian-no-linked">Could not load linked students: ${escapeHtml(err.message)}</div>`;}
}

function showResultModal(title,data){openModal(title,`<pre class="response-box">${escapeHtml(JSON.stringify(data,null,2))}</pre><div class="modal-actions"><button class="btn btn-primary" id="doneModal">Close</button></div>`,async()=>{});$("#doneModal").onclick=()=>$("#modalBackdrop").hidden=true;}

$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();const msg=$("#loginMessage");msg.textContent="Signing in…";try{const result=await api("/auth/login",{method:"POST",body:JSON.stringify({email:$("#loginEmail").value,password:$("#loginPassword").value})});const data=result.data||result;state.token=result.token||data.token||result.accessToken||data.accessToken||result.jwt||data.jwt;if(!state.token)throw new Error("Login response did not include a token. Check the backend login response format.");localStorage.setItem("fourteb_token",state.token);localStorage.setItem("fourteb_user",JSON.stringify(data.user||data.staff||data));setSignedIn(data.user||data.staff||data);toast("Welcome to FOURTEB");}catch(err){msg.textContent=err.message;setConnection(false,"Sign-in failed");}});
$("#togglePassword").onclick=()=>{const p=$("#loginPassword");p.type=p.type==="password"?"text":"password";$("#togglePassword").textContent=p.type==="password"?"Show":"Hide";};
$("#logoutBtn").onclick=signOut;$("#refreshBtn").onclick=()=>renderView(state.view);$("#primaryAction").onclick=()=>action(({students:"new-student",staff:"new-staff",guardians:"new-guardian",attendance:"new-attendance",sessions:"new-session"})[state.view]);
$("#menuBtn").onclick=()=>$("#sidebar").classList.toggle("open");$("#closeModal").onclick=()=>$("#modalBackdrop").hidden=true;$("#modalBackdrop").addEventListener("click",e=>{if(e.target.id==="modalBackdrop")e.currentTarget.hidden=true;});
document.addEventListener("click",e=>{const nav=e.target.closest("[data-view]");if(nav)setView(nav.dataset.view);const goto=e.target.closest("[data-goto]");if(goto)setView(goto.dataset.goto);const act=e.target.closest("[data-action]");if(act)action(act.dataset.action,act.dataset.id,act.dataset.class);const ep=e.target.closest("[data-api-index]");if(ep){const all=endpointGroups.flatMap(g=>g[1]),item=all[Number(ep.dataset.apiIndex)];state.apiSelected=item;$$(".api-item").forEach(x=>x.classList.toggle("selected",x===ep));$("#apiTitle").textContent=item.m+" "+item.p;$("#apiDesc").textContent=item.d+(item.role?` • Access: ${item.role}`:"");$("#apiMethod").value=item.m;$("#apiPath").value=item.p;$("#apiBody").value=item.m==="GET"||item.m==="DELETE"?"":'{\n  \n}';}});
$("#viewContent").addEventListener("click",e=>{if(e.target.id==="sendApi")sendApiRequest();});
async function sendApiRequest(){const method=$("#apiMethod").value,path=$("#apiPath").value.trim();let body;try{if($("#apiBody").value.trim()&&!["GET","DELETE"].includes(method))body=JSON.stringify(JSON.parse($("#apiBody").value));}catch{toast("Request body must be valid JSON",true);return;}$("#apiResponse").textContent="Sending request…";try{const result=await api(path,{method,body});$("#responseStatus").textContent="Success";$("#apiResponse").textContent=JSON.stringify(result,null,2);}catch(err){$("#responseStatus").textContent="Request failed";$("#apiResponse").textContent=err.message;}}
$("#year").textContent=new Date().getFullYear();$("#gateYear").textContent=new Date().getFullYear();
$("#openLoginBtn").onclick=()=>{$("#loginOverlay").hidden=false;setTimeout(()=>$("#loginEmail").focus(),50);};
$("#backToGate").onclick=()=>{$("#loginOverlay").hidden=true;$("#loginMessage").textContent="";};
if(state.token){try{setSignedIn(JSON.parse(localStorage.getItem("fourteb_user")||"{}"));}catch{signOut();}}else{$("#appShell").hidden=true;$("#publicGate").hidden=false;$("#loginOverlay").hidden=true;setConnection(false,"Sign in required");}

// Allow users to dismiss any open modal with the Escape key.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    const backdrop = document.querySelector("#modalBackdrop");
    if (backdrop && !backdrop.hidden) backdrop.hidden = true;
  }
});
