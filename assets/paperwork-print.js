// Lumen's native print document system. Every personnel-supplied value is inserted
// as text, never markup; the assigned form wording and execution records remain unchanged.
const BRAND="LUMEN FOUNDATION";
const PRINT_CSS=`
:root{color:#1f2630;background:#e9edf2;font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;line-height:1.48}
*{box-sizing:border-box}
body{margin:0}
.print-toolbar{position:sticky;top:0;z-index:5;background:#12243b;color:white;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px max(16px,calc((100vw - 8.5in)/2));box-shadow:0 2px 10px #12243b33}
.print-toolbar p{margin:0;font-size:12px;line-height:1.35}.print-toolbar strong{display:block;font-size:14px;letter-spacing:.03em}
.print-toolbar button{border:1px solid #d5b577;border-radius:5px;background:#faf7ed;color:#12243b;min-height:40px;padding:9px 18px;font:700 13px Arial,sans-serif;white-space:nowrap;cursor:pointer}
.print-document{max-width:8.5in;margin:24px auto 40px;padding:.75in;background:white;box-shadow:0 4px 20px #12243b24;overflow-wrap:anywhere}
.brandline{display:flex;align-items:center;gap:10px;border-bottom:1px solid #b69a64;padding-bottom:10px;margin-bottom:16px}
.brandline img{width:36px;height:36px;flex:none}.brand-name{font-size:12pt;font-weight:700;letter-spacing:.09em;color:#12243b}.brand-unit{font-size:8.5pt;letter-spacing:.06em;color:#526173;margin-top:1px}
.cover{border-top:5px solid #12243b;padding-top:14px}
.cover .brandline{margin-bottom:28px}
.kicker,.record-kicker{font-size:9pt;font-weight:700;color:#6c552a;text-transform:uppercase;letter-spacing:.11em;margin:0 0 7px}
h1,h2,h3,h4{color:#12243b;margin:0;line-height:1.2;break-after:avoid;page-break-after:avoid}
h1{font-size:27pt;font-weight:700;letter-spacing:-.028em;margin:0 0 8px}
.cover-subtitle{font-size:11pt;color:#526173;margin:0 0 16px}
.recipient{font-size:16pt;font-weight:700;color:#12243b;margin:0}
.status-line{border-left:3px solid #ae8c50;background:#f7f5ef;color:#12243b;padding:9px 12px;margin:15px 0;font-size:10pt;font-weight:700;white-space:pre-wrap;break-inside:avoid;page-break-inside:avoid}
.section-heading{font-size:15pt;border-bottom:1px solid #b69a64;padding-bottom:6px;margin:21px 0 8px}
.meta{width:100%;border-collapse:collapse;font-size:10pt;table-layout:fixed;margin:6px 0 12px}
.meta th,.meta td{text-align:left;vertical-align:top;padding:7px 8px;border-bottom:1px solid #d9dfe6;white-space:pre-wrap;overflow-wrap:anywhere}
.meta th{width:32%;font-size:9.2pt;color:#42546a;font-weight:700;background:#f3f5f8}
.meta tr{break-inside:avoid;page-break-inside:avoid}
.contents{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.5pt;margin-top:8px}
.contents th{color:#12243b;text-align:left;border-bottom:2px solid #12243b;font-size:8.5pt;text-transform:uppercase;letter-spacing:.05em;padding:6px 7px}
.contents td{vertical-align:top;border-bottom:1px solid #d9dfe6;padding:7px;white-space:pre-wrap}
.contents .num{width:7%}.contents .index-title{width:65%}.contents .index-status{width:28%}
.contents tr{break-inside:avoid;page-break-inside:avoid}.contents small{display:block;font-size:8.5pt;color:#526173;margin-top:2px}
.cover-foot{margin-top:17px;border-top:1px solid #d9dfe6;padding-top:9px;color:#526173;font-size:8.5pt;white-space:pre-wrap}
.record-section{margin-top:34px;padding-top:16px;border-top:1px solid #b69a64}
.record-section:first-child{margin-top:0;border-top:0;padding-top:0}.record-header{break-inside:avoid;page-break-inside:avoid;margin-bottom:12px}
.record-header h1{font-size:22pt;line-height:1.22;margin-bottom:8px;letter-spacing:-.018em}
.record-reference{color:#526173;font-size:9.2pt;margin:0;white-space:pre-wrap}
.block-label{font:700 8.5pt Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#526173;border-bottom:1px solid #d9dfe6;padding-bottom:5px;margin:18px 0 12px;break-after:avoid;page-break-after:avoid}
.wording{font-size:10.5pt;line-height:1.55;color:#1f2630}
.wording p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 8px;orphans:3;widows:3}
.wording h3{font:700 12.5pt/1.3 Arial,sans-serif;margin:14px 0 5px;white-space:pre-wrap;break-after:avoid;page-break-after:avoid}
.signature-box{border:1px solid #bac5d1;border-top:3px solid #12243b;padding:13px 14px;margin:18px 0 10px;break-inside:avoid;page-break-inside:avoid}
.signature-label{font-size:8.5pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#526173;margin:0 0 6px}
.signature-name{font:700 16pt/1.3 Georgia,'Times New Roman',serif;color:#12243b;border-bottom:1px solid #b69a64;padding:5px 0 8px;margin:0 0 7px;white-space:pre-wrap}
.signature-caption{font-size:9pt;color:#526173;margin:5px 0 0;white-space:pre-wrap}
.response-block{margin:12px 0;padding:9px 12px;border-left:2px solid #b69a64;background:#f5f7f9;orphans:3;widows:3}
.response-block h3{font:700 11pt/1.3 Arial,sans-serif;margin-bottom:5px}
.response-block p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;orphans:3;widows:3}
.notice{border-left:3px solid #ae8c50;background:#f7f5ef;color:#12243b;padding:10px 12px;margin:10px 0;white-space:pre-wrap}
.record-footer{font-size:8.5pt;color:#526173;border-top:1px solid #d9dfe6;padding-top:7px;margin-top:15px;white-space:pre-wrap}
@media(max-width:780px){.print-document{margin:0;padding:22px 18px;box-shadow:none}.print-toolbar{padding:10px 12px}.print-toolbar p{display:none}.print-toolbar strong{font-size:12px}h1{font-size:22pt}.cover .brandline{margin-bottom:18px}.meta th{width:35%}.record-header h1{font-size:19pt}.contents td,.contents th{padding:6px 4px}}
@page{
 size:letter;
 margin:0.95in 0.75in 0.80in;
 @top-left{content:"LUMEN FOUNDATION";font:700 9pt Arial,sans-serif;letter-spacing:.08em;color:#12243b;border-bottom:.7pt solid #b69a64;padding-bottom:8pt;vertical-align:bottom}
 @top-right{content:"OFFICIAL DIGITAL RECORD";font:8pt Arial,sans-serif;color:#526173;border-bottom:.7pt solid #b69a64;padding-bottom:8pt;vertical-align:bottom}
 @bottom-left{content:"RESTRICTED PERSONNEL RECORD  |  LUMEN CONNECT";font:7.5pt Arial,sans-serif;color:#526173;border-top:.5pt solid #c6cdd5;padding-top:6pt;vertical-align:top}
 @bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt Arial,sans-serif;color:#526173;border-top:.5pt solid #c6cdd5;padding-top:6pt;vertical-align:top}
}
@media print{
 :root,body{background:white;color:#1f2630}
 *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .print-toolbar{display:none!important}
 .print-document{max-width:none;margin:0;padding:0;box-shadow:none}
 .record-section{margin:0;padding:0;border-top:0}
 .print-document.packet .record-section{break-before:page;page-break-before:always}
 .brandline{margin-bottom:11px}.brandline img{width:32px;height:32px}
 .cover .brandline{margin-bottom:22px}
 .cover h1{font-size:25pt}
 .contents thead,.meta thead{display:table-header-group}
 .section-heading{margin-top:15px}
 .signature-box{margin-top:13px}
}
`;
const make=(doc,tag,cls,content)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=String(content);return n};
const present=v=>v!==undefined&&v!==null&&v!=="";
const value=v=>present(v)?String(v):"Not recorded";
const bool=v=>v===true?"Yes":v===false?"No":"Not recorded";
export function recordTimestamp(timestamp){try{const d=timestamp?.toDate?.()??(timestamp instanceof Date?timestamp:typeof timestamp==="number"||typeof timestamp==="string"?new Date(timestamp):null);if(d&&Number.isFinite(d.getTime()))return d.toISOString().replace("T"," ").replace("Z"," UTC");}catch{}return "Not recorded"}
function isSelf(review,packet){return review?.reviewMode==="owner-self-certified"||review?.decision==="self-certified"||packet?.reviewMode==="owner-self-certified"}
export function packetStatus(packet,records,review){if(isSelf(review,packet))return review?"Self-certified — not independently reviewed":"Self-certified — execution record unavailable";if(packet?.status==="approved"&&review)return "Approved — administrative review recorded";if(packet?.status==="approved")return "Completed — execution record unavailable";if(records.length&&records.length===(packet?.forms?.length||0))return "Signed — awaiting review";return "Incomplete — not a completed packet"}
function addRow(doc,table,label,val){const tr=make(doc,"tr"),th=make(doc,"th",null,label),td=make(doc,"td",null,value(val));th.setAttribute("scope","row");tr.append(th,td);table.append(tr)}
function meta(doc,rows){const table=make(doc,"table","meta");for(const [label,val] of rows)if(present(val))addRow(doc,table,label,val);return table}
function brand(doc,logoUrl){const bar=make(doc,"div","brandline");if(logoUrl){const logo=make(doc,"img");logo.src=logoUrl;logo.alt="";logo.width=36;logo.height=36;bar.append(logo)}const mark=make(doc,"div");mark.append(make(doc,"div","brand-name",BRAND),make(doc,"div","brand-unit","DIGITAL RECORDS  |  LUMEN CONNECT"));bar.append(mark);return bar}
function heading(doc,title,kicker,reference){const h=make(doc,"div","record-header");h.append(make(doc,"p","record-kicker",kicker),make(doc,"h1",null,title));if(reference)h.append(make(doc,"p","record-reference",reference));return h}
function textBlock(doc,label,text){const node=make(doc,"div","response-block");node.append(make(doc,"h3",null,label),make(doc,"p",null,value(text)));return node}
// Preserve every signed character, including original paragraph breaks. Only typographic
// presentation changes: standalone all-caps/numbered headings receive heading styles.
export function exactWording(doc,wording){const container=make(doc,"div","wording");for(const chunk of String(wording??"").split(/(\r?\n(?:\r?\n)+)/)){if(!chunk)continue;if(/^\s+$/.test(chunk)){container.append(doc.createTextNode(chunk));continue}const m=chunk.match(/^([^\r\n]+)(\r?\n)([\s\S]*)$/),first=m?.[1]??chunk,isTitle=first.length<=100&&(/^[A-Z0-9][A-Z0-9 &/(),.:'–—-]+$/.test(first)&&/[A-Z]/.test(first)||/^\d+\.\s+[A-Z][^.!?]{2,95}$/.test(first));if(isTitle){container.append(make(doc,"h3",null,first));if(m){container.append(doc.createTextNode(m[2]),make(doc,"p",null,m[3]))}}else container.append(make(doc,"p",null,chunk))}return container}
function formType(kind){return kind==="agreement"?"Agreement and signature":kind==="conflict"?"Conflict of interest disclosure":"Acknowledgment and signature"}
function signatureBox(doc,name,caption,role){const s=make(doc,"div","signature-box");s.append(make(doc,"p","signature-label",role),make(doc,"p","signature-name",value(name)),make(doc,"p","signature-caption",caption));return s}
function conflictText(s){return s.conflict==="none"?"No known material conflicts":s.conflict==="disclosed"?"Disclosed":value(s.conflict)}
function signatureFields(s){return [["Signer",value(s.signature)],["Verified account",value(s.email)],["Signer account ID",value(s.uid)],["Signed at (UTC)",recordTimestamp(s.signedAt)],["Electronic signature consent",bool(s.consent)],["Packet attempt",value(s.attempt)],["Form record reference",s.formId?String(s.attempt)+"-"+s.formId:"Not recorded"]]}
export function formReceiptText(s){const f=s.form;const lines=[BRAND,"RESTRICTED PERSONNEL RECORD",f.title,f.reference,"","EXACT SIGNED WORDING",f.body,"","ELECTRONIC SIGNATURE RECORD",...signatureFields(s).map(([k,v])=>k+": "+v)];if(s.conflict)lines.push("","Conflict declaration: "+conflictText(s));if(s.details)lines.push("Disclosure details:",s.details);if(s.notes)lines.push("Signer notes or conditions:",s.notes);return lines.join("\n")}
function reviewFields(r){return [["Determination",value(r.decision)],["Execution mode",isSelf(r)?"Owner self-certified in both capacities; no independent review represented":"Administrative review"],["Recorded at (UTC)",recordTimestamp(r.reviewedAt)],["Reviewer account ID",value(r.reviewedBy)],["Packet attempt",value(r.attempt)],["Digital master revision",r.digitalMasterRevision],["Authorized representative",r.countersignature],["Representative capacity / office",r.representativeCapacity],["Authority / approval reference",r.authorityReference],["Effective confirmation date",r.confirmationDate],["Representative electronic signature consent",r.representativeConsent===undefined?undefined:bool(r.representativeConsent)],["Dual-capacity acknowledgment",r.selfAcknowledged===undefined?undefined:bool(r.selfAcknowledged)],["Actual authority attestation",r.authorized===undefined?undefined:bool(r.authorized)],["Material conflict disclosed",r.conflictDisclosed===undefined?undefined:bool(r.conflictDisclosed)]]}
export function reviewReceiptText(r){if(!r)return "";return ["EXECUTION RECORD AND COUNTERSIGNATURE",...reviewFields(r).filter(([,v])=>present(v)).map(([k,v])=>k+": "+v),r.note?"Review rationale / conditions:\n"+r.note:"",r.conflictReference?"Documented conflict handling / determination reference:\n"+r.conflictReference:""].filter(Boolean).join("\n")}
function orderedRecords(packet,records){return packet?.forms?.map(f=>records.find(s=>s.formId===f.id&&s.attempt===packet.attempt)).filter(Boolean)??records}
function packetTitle(packet){return packet?.type==="director"?"Board of Directors onboarding packet":packet?.type==="volunteer"?"Volunteer onboarding packet":"Personnel onboarding packet"}
function recipient(packet,records){return packet?.particulars?.legalName||records[0]?.signature||"Not recorded"}
function packetFields(packet,records){return [["Recipient",recipient(packet,records)],["Legal entity",packet?.particulars?.legalEntity],["Recipient account",records[0]?.email],["Recipient account ID",records[0]?.uid],["Packet attempt",value(packet?.attempt)],["Digital master revision",packet?.digitalMasterRevision],["Master authorization reference",packet?.masterApprovalReference],["Assigned at (UTC)",recordTimestamp(packet?.assignedAt)],["Assigned by account ID",packet?.assignedBy]]}
export function packetReceiptText(packet,records,review){const signed=orderedRecords(packet,records);return [BRAND,packetTitle(packet),"RESTRICTED PERSONNEL RECORD",packetStatus(packet,signed,review),...packetFields(packet,signed).filter(([,v])=>present(v)).map(([k,v])=>k+": "+v),"","DOCUMENT INDEX",...packet.forms.map((f,i)=>String(i+1).padStart(2,"0")+". "+f.title+" — "+f.reference+" — "+(signed.some(s=>s.formId===f.id)?"Signed":"Not signed")),"",...signed.map(formReceiptText),review?reviewReceiptText(review):packet.status==="approved"?"EXECUTION RECORD: Review record unavailable in this export.":"EXECUTION RECORD: Awaiting administrative completion."].join("\n\n")}
function coverPage(doc,packet,records,review,logoUrl,exported){const cover=make(doc,"section","cover");cover.append(brand(doc,logoUrl),make(doc,"p","kicker","Digital personnel record"),make(doc,"h1",null,packetTitle(packet)),make(doc,"p","cover-subtitle","Consolidated signed forms and execution record"),make(doc,"p","recipient",recipient(packet,records)),make(doc,"div","status-line",packetStatus(packet,records,review)));
 const rows=packetFields(packet,records).filter(([k])=>k!=="Recipient");if(packet.particulars?.seat)rows.splice(1,0,["Director seat / reference",packet.particulars.seat]);if(packet.particulars?.termStart&&packet.particulars?.termEnd)rows.splice(2,0,["Nominal term",packet.particulars.termStart+" to "+packet.particulars.termEnd]);
 cover.append(meta(doc,rows),make(doc,"h2","section-heading","Document index"));
 const table=make(doc,"table","contents"),thead=make(doc,"thead"),tr=make(doc,"tr");for(const [title,cls] of [["No.","num"],["Document / version","index-title"],["Record status","index-status"]])tr.append(make(doc,"th",cls,title));thead.append(tr);table.append(thead);const tbody=make(doc,"tbody");
 packet.forms.forEach((f,i)=>{const s=records.find(s=>s.formId===f.id),row=make(doc,"tr"),title=make(doc,"td",null,f.title);title.append(make(doc,"small",null,f.reference));row.append(make(doc,"td",null,String(i+1).padStart(2,"0")),title,make(doc,"td",null,s?"Signed":"Not signed"));tbody.append(row)});if(review){const row=make(doc,"tr");row.append(make(doc,"td",null,String(packet.forms.length+1).padStart(2,"0")),make(doc,"td",null,"Administrative execution & countersignature"),make(doc,"td",null,isSelf(review,packet)?"Self-certified":"Review recorded"));tbody.append(row)}table.append(tbody);cover.append(table,make(doc,"p","cover-foot","Restricted personnel record. Store securely and retain the original digital record in Lumen Connect.\nExported (UTC): "+recordTimestamp(exported)));return cover}
function formPage(doc,s,idx,total,logoUrl){const section=make(doc,"section","record-section"),f=s.form;section.append(brand(doc,logoUrl),heading(doc,f.title,total>1?"Document "+String(idx+1).padStart(2,"0")+" of "+String(total).padStart(2,"0"):"Individual signed form",f.reference),meta(doc,[["Form category",formType(f.kind)],["Record status","Signed electronically"],["Packet attempt",value(s.attempt)]]),make(doc,"p","block-label","Exact wording presented to the signer"),exactWording(doc,f.body),make(doc,"h2","section-heading","Electronic signature record"),signatureBox(doc,s.signature,"Typed electronic signature • "+recordTimestamp(s.signedAt),"Signer"),meta(doc,signatureFields(s).filter(([k])=>k!=="Signer"&&k!=="Signed at (UTC)"&&k!=="Packet attempt")));
 if(s.conflict)section.append(textBlock(doc,"Conflict declaration",conflictText(s)));if(s.details)section.append(textBlock(doc,"Disclosure details",s.details));if(s.notes)section.append(textBlock(doc,"Signer notes or conditions",s.notes));section.append(make(doc,"p","record-footer","Record: "+f.reference+" | Attempt "+value(s.attempt)+" | Restricted personnel record. Retain with the associated execution record."));return section}
function reviewPage(doc,review,packet,logoUrl){const section=make(doc,"section","record-section"),self=isSelf(review,packet);section.append(brand(doc,logoUrl),heading(doc,"Administrative execution record","Packet completion",self?"Owner self-certification and countersignature":"Administrative review and countersignature"),make(doc,"div","notice",self?"Self-certified in both capacities. No independent review is represented by this record.":"Administrative review recorded. This record documents the determination and does not independently establish legal office."),meta(doc,reviewFields(review).filter(([k])=>k!=="Authorized representative")));if(review.note)section.append(textBlock(doc,"Review rationale / conditions",review.note));if(review.conflictReference)section.append(textBlock(doc,"Documented conflict handling / determination reference",review.conflictReference));if(review.countersignature)section.append(signatureBox(doc,review.countersignature,"Typed electronic countersignature • "+recordTimestamp(review.reviewedAt),self?"Authorized representative — self-certified":"Authorized representative"));section.append(make(doc,"p","record-footer","Restricted personnel record. Execution record preserved by Lumen Connect. Original signed forms precede this record."));return section}
export function buildPaperworkDocument(doc,{packet=null,records=[],review=null,logoUrl="",exported=new Date(),mode="packet"}={}){
 const signed=mode==="form"?records.slice(0,1):orderedRecords(packet,records);
 if(!signed.length)throw Error("No signed records to export.");
 if(mode==="packet"&&!packet)throw Error("Packet details are unavailable.");
 doc.title=mode==="form"?signed[0].form.title+" — Lumen Foundation":packetTitle(packet)+" — "+recipient(packet,signed);
 const style=make(doc,"style",null,PRINT_CSS),viewport=make(doc,"meta");viewport.setAttribute("name","viewport");viewport.setAttribute("content","width=device-width, initial-scale=1");doc.head.append(style,viewport);
 const toolbar=make(doc,"div","print-toolbar");const info=make(doc,"div");info.append(make(doc,"strong",null,"Lumen Foundation · Print preview"),make(doc,"p",null,"Choose Save as PDF in the print dialog to keep a digital copy."));const print=make(doc,"button",null,"Print / Save as PDF");print.type="button";toolbar.append(info,print);
 const main=make(doc,"main","print-document"+(mode==="packet"?" packet":""));if(mode==="packet")main.append(coverPage(doc,packet,signed,review,logoUrl,exported));signed.forEach((s,i)=>main.append(formPage(doc,s,i,signed.length,logoUrl)));if(mode==="packet"&&review)main.append(reviewPage(doc,review,packet,logoUrl));
 doc.body.replaceChildren(toolbar,main);return {print,main}
}
export function openPaperworkPrint(options){const target=window.open("","_blank");if(!target){alert("Allow the print window to open, then retry.");return}target.opener=null;try{const logoUrl=new URL("assets/mark.svg",window.location.href).href;const {print}=buildPaperworkDocument(target.document,{...options,logoUrl});print.onclick=()=>target.print();target.focus()}catch(e){target.close();alert(e.message||"Unable to prepare the print document.")}}
