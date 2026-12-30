import {packetEditor} from "./onboarding-paperwork.js?v=6.0";

export const MAX_BULK_INVITES=25;
const columns=["name","email","legal_name","appointment","director_seat","activation_pin"];
const aliases={"display_name":"name","display name":"name","email_address":"email","email address":"email","legal name":"legal_name","director seat":"director_seat","activation pin":"activation_pin","pin":"activation_pin"};
const normalizeHeader=v=>aliases[v.trim().toLowerCase()]||v.trim().toLowerCase();
export function parseBulkRecipients(input){
 const source=String(input).replace(/^\uFEFF/,"");if(!source.trim())throw Error("Paste or choose a recipient list first.");
 if(source.length>50000)throw Error("Recipient file is too large. Use up to 25 entries.");
 const first=source.split(/\r?\n/)[0],delimiter=first.includes("\t")?"\t":",";
 let table=[],row=[],cell="",quoted=false,closed=false;
 const pushCell=()=>{row.push(cell.trim());cell="";closed=false};
 const pushRow=()=>{pushCell();if(row.some(Boolean))table.push(row);row=[]};
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){if(ch==='"'){if(source[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=ch;continue}
  if(ch===delimiter){pushCell();continue}
  if(ch==="\r"||ch==="\n"){if(ch==="\r"&&source[i+1]==="\n")i++;pushRow();continue}
  if(closed){if(!/\s/.test(ch))throw Error("Unexpected characters after a quoted cell.");continue}
  if(ch==='"'){if(cell.trim())throw Error("Invalid quote in recipient list.");cell="";quoted=true;continue}
  cell+=ch;
 }
 if(quoted)throw Error("Unclosed quoted CSV cell.");pushRow();
 const firstRow=table[0]?.map(normalizeHeader)||[],header=firstRow.includes("name")&&firstRow.includes("email");
 const keys=header?firstRow:columns;
 if(header){if(new Set(keys).size!==keys.length||keys.some(k=>!columns.includes(k)))throw Error("Use the supported CSV headers: "+columns.join(", "));table.shift()}
 if(!table.length||table.length>MAX_BULK_INVITES)throw Error("Use 1–25 recipient rows per batch.");
 return table.map((values,i)=>{if(values.length>keys.length||values.length<2)throw Error("Check the number of columns on recipient row "+(i+1)+".");return Object.fromEntries(columns.map(k=>[k,values[keys.indexOf(k)]||""]))});
}
export function buildBulkInvites(rows,packet,positions,permissions){
 if(!rows.length||rows.length>MAX_BULK_INVITES)throw Error("Enter 1–25 recipients.");
 return rows.map(row=>{
  const name=row.name.trim(),email=row.email.trim().toLowerCase(),legalName=row.legal_name.trim()||name,appointment=row.appointment.trim(),seat=row.director_seat.trim(),activationPin=String(row.activation_pin||"").trim();
  if(!/^\d{4}$/.test(activationPin))throw Error("Enter exactly four PIN digits for "+(name||"every recipient")+".");
  const individual=packet.digitalMaster?{...packet,particulars:{...packet.particulars,legalName,...(packet.type==="director"&&seat?{seat}:{})}}:{type:"none"};
  return {name,email,activationPin,positions:[...new Set([...positions,...(appointment?[appointment]:[])])],permissions:[...permissions],packet:individual};
 });
}
// Create one account at a time; never email or recreate an unconfirmed login.
export async function runBulkInvites(invites,preview,{create,lookup,onUpdate=()=>{},shouldStop=()=>false}){
 const results=preview.map((p,index)=>({...p,index,name:invites[index].name,email:invites[index].email,account:p.status==="ready"?"Queued":"Skipped",pinStatus:"Not issued",uid:"",activationKey:""}));
 for(const result of results){
  if(result.status!=="ready"){result.account="Skipped";continue}
  if(shouldStop()){result.status="stopped";result.account="Not attempted";result.message="Not attempted.";continue}
  result.status="working";result.message="Creating account…";onUpdate(results);
  try{
   const created=await create(invites[result.index]);if(!created?.uid||(!created.pinIssued&&!created.expiresAt))throw Error("No confirmed PIN activation.");
   result.uid=created.uid;result.account="Created";result.pinStatus="PIN assigned";result.activationKey=created.activationKey||"";result.expiresAt=created.expiresAt||null;result.status="complete";result.message="Account ready for PIN activation. No email sent.";
  }catch{
   result.status="attention";result.account="Creation unconfirmed";result.pinStatus="Not confirmed";
   try{const existing=await lookup(result.email);result.message=existing.found?"A login exists now; creation by this batch is unconfirmed. Inspect the existing account before assigning a new PIN.":"No login found after the failed request. Verify before retrying."}catch{result.message="Could not reconcile the login. Inspect Authentication before retrying."}
  }
  onUpdate(results);
 }
 onUpdate(results);return results;
}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const button=(title,fn,cls="secondary")=>{const b=el("button",title,cls);b.type="button";b.onclick=fn;return b};
const field=(title,control)=>{const l=el("label",title);l.append(control);return l};
function downloadCsv(name,rows){
 const escape=v=>{let s=String(v??"");if(/^[\s]*[=+\-@]|^[\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(escape).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"})),a=el("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function openBulkInvite(root,{call,groups,descriptions,refresh}){
 const d=el("dialog",undefined,"ops-dialog bulk-invite-dialog"),header=el("header"),title=el("h2","Bulk create staff"),step=el("p","1 of 3 · Prepare recipients"),body=el("div",undefined,"ops-form bulk-invite-body"),foot=el("footer"),notice=el("p",undefined,"ops-status"),actions=el("div",undefined,"bulk-actions");notice.setAttribute("role","status");header.append(title,step);foot.append(notice,actions);d.append(header,body,foot);
 const prepare=el("section",undefined,"bulk-prepare"),review=el("section",undefined,"bulk-review"),resultsPane=el("section",undefined,"bulk-review");review.hidden=resultsPane.hidden=true;body.append(prepare,review,resultsPane);
 let busy=false,running=false,stop=false,plan=[],preview=[],results=[],stage="prepare",rows=[],reviewButton,packet;
 const count=el("p",undefined,"bulk-count"),table=el("div",undefined,"bulk-recipient-table"),fields=["Display name","Email address","Legal name (optional)","Appointment (optional)","Director seat (optional)","Activation PIN (four digits)"];
 function renderRows(){table.replaceChildren();rows.forEach((row,i)=>{
  const card=el("section",undefined,"bulk-recipient"),top=el("div",undefined,"bulk-recipient-head");top.append(el("strong","Recipient "+(i+1)),button("Remove",()=>{rows.splice(i,1);renderRows()}));card.append(top);
  const grid=el("div",undefined,"bulk-recipient-grid");columns.forEach((key,j)=>{const input=el("input");input.type=key==="email"?"email":key==="activation_pin"?"password":"text";input.maxLength=key==="activation_pin"?4:key==="email"?254:key==="director_seat"?200:150;if(key==="activation_pin"){input.inputMode="numeric";input.pattern="[0-9]{4}";input.autocomplete="off";}input.value=row[key]||"";input.oninput=()=>row[key]=input.value;grid.append(field(fields[j],input))});card.append(grid);table.append(card);
 });count.textContent=rows.length+" / "+MAX_BULK_INVITES+" recipients";add.disabled=rows.length>=MAX_BULK_INVITES;}
 const add=button("+ Add recipient",()=>{rows.push({name:"",email:"",legal_name:"",appointment:"",director_seat:"",activation_pin:""});renderRows()});
 const paste=el("textarea");paste.rows=4;paste.placeholder="name,email,legal_name,appointment,director_seat,activation_pin";const file=el("input");file.type="file";file.accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";
 function loadText(text){if(rows.some(r=>r.name.trim()||r.email.trim())&&!confirm("Replace the current recipient list with this import?"))return;try{rows=parseBulkRecipients(text);renderRows();notice.textContent="Recipients imported. Review their details below."}catch(e){notice.textContent=e.message}}
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;if(f.size>50000){notice.textContent="File too large. Limit the batch to 25 recipients.";return}try{loadText(await f.text())}catch{notice.textContent="Unable to read the selected file."}finally{file.value=""}};
 const imports=el("details",undefined,"bulk-import");imports.append(el("summary","Import a spreadsheet or CSV"),el("p","Import name, email and activation_pin columns, with optional personal details. Use four digits (including leading zeros). You can also assign PINs manually after import."),field("Paste recipients",paste),button("Load pasted recipients",()=>loadText(paste.value)),field("Or upload CSV / TSV",file),button("Download CSV template",()=>downloadCsv("Lumen-bulk-invite-template.csv",[columns])));
 const recipientHeader=el("div",undefined,"bulk-recipient-head");recipientHeader.append(el("h3","Recipients"),count);prepare.append(el("p","Create several volunteer accounts with a single setup. Assign each person their own activation PIN. Directors and staff with permissions also receive a security key shown once after creation. No email links are sent."),imports,recipientHeader,table,add);
 rows=[{name:"",email:"",legal_name:"",appointment:"",director_seat:"",activation_pin:""}];renderRows();
 const shared=el("section",undefined,"bulk-shared"),appointments=el("textarea");appointments.rows=2;appointments.placeholder="One appointment label per line";packet=packetEditor({bulkMode:true,digitalOnly:true,initialType:"director",onStateChange:()=>{if(stage==="prepare"&&!busy&&reviewButton)reviewButton.disabled=!!packet.blockingReason()}});
 shared.append(el("h3","Shared onboarding settings"),el("p","These appointment details apply to every recipient, except for individual names and director seats. Use separate batches for different authorizing actions, terms or permission sets."),packet.box,field("Common appointment labels (optional)",appointments));
 const permissionBox=el("details",undefined,"bulk-import"),checks=[];permissionBox.append(el("summary","Shared explicit permissions (optional)"),el("p","No explicit permissions are granted by default. Select only authority genuinely shared by all recipients."));
 for(const [group,ps] of Object.entries(groups)){const section=el("fieldset",undefined,"permission-group");section.append(el("legend",group));for(const key of ps){const l=el("label"),n=el("input");n.type="checkbox";checks.push([key,n]);l.append(n,el("span",descriptions[key]||key));section.append(l)}permissionBox.append(section)}shared.append(permissionBox);prepare.append(shared);
 function switchStage(next){stage=next;prepare.hidden=next!=="prepare";review.hidden=next!=="review";resultsPane.hidden=next!=="results";step.textContent=next==="prepare"?"1 of 3 · Prepare recipients":next==="review"?"2 of 3 · Review and confirm":"3 of 3 · Provisioning results";body.scrollTop=0;notice.textContent="";renderActions()}
 function renderReview(){const ready=preview.filter(v=>v.status==="ready").length;review.replaceChildren(el("h3",ready+" ready to create · "+(preview.length-ready)+" excluded"),el("p","Only ready recipients will be created. Existing logins, duplicate entries and failed checks will not be invited. Nothing has been created yet."));const summary=el("div",undefined,"bulk-settings");const p=plan[0]?.packet;summary.append(el("strong",p?.digitalMaster?"Digital "+p.type+" packet · Revision "+p.revision:"No online packet"),el("p","Shared permissions: "+(plan[0]?.permissions.map(k=>descriptions[k]||k).join(", ")||"None")));if(p?.digitalMaster){const details=el("details");details.append(el("summary","Review shared paperwork particulars"));for(const [k,v] of Object.entries(p.particulars))if(k!=="legalName"&&k!=="seat")details.append(el("p",k.replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase())+": "+v));summary.append(details)}review.append(summary);
  for(const v of preview){const p=plan[v.index],card=el("article",undefined,"bulk-result-row "+v.status);card.append(el("strong",p.name||"(Missing name)"),el("p",p.email||"(Missing email)"),el("span",v.status.toUpperCase(),"bulk-state"),el("p",v.message));if(p.packet.digitalMaster)card.append(el("small","Legal name: "+p.packet.particulars.legalName+(p.packet.type==="director"?" · Seat: "+p.packet.particulars.seat:"")));card.append(el("small","Appointments: "+(p.positions.join("; ")||"None")));review.append(card)}
 }
 function renderResults(){const created=results.filter(v=>v.account==="Created").length;resultsPane.replaceChildren(el("h3",created+" accounts created"),el("p","Share each assigned PIN and any additional security key privately. Security keys are shown here only once and are not included in the results CSV. Use Account & paperwork to reset an unclaimed PIN."));
  for(const v of results){const card=el("article",undefined,"bulk-result-row "+v.status);card.append(el("strong",v.name||"(Missing name)"),el("p",v.email),el("span",v.status.toUpperCase(),"bulk-state"),el("p",v.account+" · "+v.pinStatus),el("p",v.message));if(v.account==="Created")card.append(el("small",v.expiresAt?"PIN expires: "+new Date(v.expiresAt).toLocaleString():"PIN does not expire"));if(v.activationKey)card.append(el("p","Additional security key: "+v.activationKey,"paper-note"));if(v.uid)card.append(el("small","Account ID: "+v.uid));resultsPane.append(card)}
 }
 async function preflight(){if(busy)return;let packetValue;try{const reason=packet.blockingReason();if(reason)throw Error(reason);packetValue=packet.value();if(rows.some(r=>!r.name.trim()||!r.email.trim()))throw Error("Enter a name and email for every row, or remove blank rows.");plan=buildBulkInvites(rows,packetValue,appointments.value.split("\n").map(v=>v.trim()).filter(Boolean),checks.filter(x=>x[1].checked).map(x=>x[0]));}catch(e){notice.textContent=e.message;return}busy=true;renderActions();notice.textContent="Checking each email and packet against Firebase…";try{const r=await call("previewStaffInvites",{invites:plan});if(!d.isConnected)return;if(!Array.isArray(r.results)||r.results.length!==plan.length||r.results.some((v,i)=>v.index!==i||!["ready","existing","invalid","unknown"].includes(v.status)))throw Error("Incomplete preview; no invitations were created.");preview=r.results;renderReview();switchStage("review")}catch(e){notice.textContent=e.message||"Unable to check recipients. No accounts created."}finally{busy=false;renderActions()}}
 async function execute(){const n=preview.filter(v=>v.status==="ready").length;if(!n||busy||!confirm("Create "+n+" new accounts with their assigned PINs? All excluded rows will be skipped."))return;busy=running=true;stop=false;results=preview.map((v,i)=>({...v,name:plan[i].name,email:plan[i].email,account:v.status==="ready"?"Queued":"Skipped",pinStatus:"Not issued"}));switchStage("results");renderResults();notice.textContent="Processing invitations one at a time. Keep this window open.";
  try{results=await runBulkInvites(plan,preview,{create:data=>call("createStaffWithPin",data),lookup:email=>call("lookupStaffLogin",{email}),shouldStop:()=>stop||!d.isConnected,onUpdate:v=>{results=v;renderResults()}})}finally{running=busy=false;renderResults();renderActions();notice.textContent="Batch finished. Review individual results before retrying.";await refresh()}
 }
 reviewButton=button("Review accounts",preflight,"primary");
 function renderActions(){actions.replaceChildren();if(stage==="prepare"){reviewButton.disabled=busy||!!packet.blockingReason();actions.append(button("Cancel",()=>d.close()),reviewButton)}else if(stage==="review"){const n=preview.filter(v=>v.status==="ready").length,b=button("Create "+n+" accounts",execute,"primary");b.disabled=busy||!n;actions.append(button("Back to edit",()=>switchStage("prepare")),b)}else if(running){const b=button(stop?"Stopping after current recipient…":"Stop after current recipient",()=>{stop=true;renderActions()});b.disabled=stop;actions.append(b)}else{actions.append(button("Download results CSV",()=>downloadCsv("Lumen-bulk-invite-results.csv",[["Name","Email","Account","PIN status","Result","Account ID"],...results.map(v=>[v.name,v.email,v.account,v.pinStatus,v.message,v.uid])])),button("Close",()=>d.close(),"primary"))}}
 d.addEventListener("cancel",e=>{if(running)e.preventDefault()});
 d.addEventListener("close",()=>{stop=true;d.remove()});
 root.append(d);d.showModal();renderActions();
}

