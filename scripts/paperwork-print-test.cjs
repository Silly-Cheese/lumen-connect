const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {seed,makeMaster,issueMaster}=require('../functions/digital-packets');
class Node {
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this._text='';this.className='';}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
 set textContent(v){this._text=String(v);this.children=[]}
 set innerHTML(v){throw Error('Print rendering must never insert raw HTML')}
 append(...c){this.children.push(...c)}
 replaceChildren(...c){this._text='';this.children=c}
 setAttribute(k,v){this.attrs[k]=v}
}
const doc=()=>({head:new Node('head'),body:new Node('body'),createElement:t=>new Node(t),createTextNode:t=>Object.assign(new Node('#text'),{textContent:t})});
const all=(n,p)=>[...(p(n)?[n]:[]),...n.children.flatMap(c=>all(c,p))];
const source=fs.readFileSync(require.resolve('../assets/paperwork-print.js'),'utf8').replace(/export function /g,'function ');
const ctx=vm.createContext({Date,URL});vm.runInContext(source+'\nthis.api={recordTimestamp,exactWording,formReceiptText,reviewReceiptText,packetReceiptText,packetStatus,buildPaperworkDocument};',ctx);const api=ctx.api;
const fakeTime={toDate:()=>new Date('2026-12-22T19:00:00.123Z')};
function example(){
 const particulars={legalName:'Sample Director',legalEntity:'Sample Foundation',seat:'Director',basis:'new election',actionReference:'Example Resolution',actionDate:'2026-12-22',termStart:'2027-01-01',termEnd:'2028-01-01',termType:'full term',governingReference:'Example governing version',orientationReference:'Example orientation record',conditions:'None'},master=makeMaster('director',seed('director').map(f=>f.body),2,'Example authorization');
 const packet={...issueMaster(master,{type:'director',revision:2,issueConfirmed:true,particulars}),attempt:3,status:'approved',reviewMode:'owner-self-certified',assignedAt:fakeTime,assignedBy:'sample-admin'};
 const records=packet.forms.map(form=>({form,formId:form.id,attempt:3,uid:'sample-uid',email:'sample@example.test',signature:'Sample Director',consent:true,signedAt:fakeTime,conflict:form.kind==='conflict'?'disclosed':'',details:form.kind==='conflict'?'Example conflict <script>not markup</script>':'',notes:'Sample note\nSecond line'}));
 const review={attempt:3,decision:'self-certified',reviewMode:'owner-self-certified',independentReview:false,reviewedAt:fakeTime,reviewedBy:'sample-uid',note:'Sample rationale',countersignature:'Sample Director',authorityReference:'Example authorization',representativeCapacity:'Sample officer',confirmationDate:'2027-01-01',representativeConsent:true,selfAcknowledged:true,authorized:true,digitalMasterRevision:2,conflictDisclosed:true,conflictReference:'Example conflict handling'};
 return {packet,records,review};
}
test('exact wording preserves all original characters, heading lines, whitespace and markup as text',()=>{
 const d=doc(),text='NAME: Sample\r\n\r\n1. OPERATIVE TERMS\r\nHere are the terms.\n\nCONFIDENTIALITY\n<script>alert("test")</script>\n\n  Trailing whitespace  \n';
 const wording=api.exactWording(d,text);assert.equal(wording.textContent,text);assert.equal(all(wording,n=>n.tagName==='script').length,0);assert.ok(all(wording,n=>n.tagName==='h3').length>=2);
});
test('full packet includes one cover, ordered complete forms, exact wording, and distinct execution record',()=>{
 const d=doc(),{packet,records,review}=example(),{main}=api.buildPaperworkDocument(d,{packet,records:[...records].reverse(),review,exported:fakeTime,logoUrl:'https://example.test/mark.svg'});
 assert.equal(main.children.length,9);assert.equal(main.children[0].className,'cover');assert.match(main.children[0].textContent,/Self-certified — not independently reviewed/);assert.match(main.children[0].textContent,/Document index/);assert.match(main.children[0].textContent,/Example authorization/);
 const wording=all(main,n=>n.className==='wording');assert.equal(wording.length,7);for(let i=0;i<records.length;i++)assert.equal(wording[i].textContent,records[i].form.body);
 const execution=main.children.at(-1);assert.match(execution.textContent,/No independent review is represented/);assert.match(execution.textContent,/Example conflict handling/);assert.match(execution.textContent,/Sample officer/);assert.equal(all(main,n=>n.tagName==='script').length,0);assert.equal(all(main,n=>n.className==='signature-box').length,8);
 assert.match(d.head.textContent,/@page\s*\{/);assert.match(d.head.textContent,/counter\(page\)/);assert.match(d.head.textContent,/break-before:page/);
 const text=api.packetReceiptText(packet,records,review);for(const r of records)assert.ok(text.includes(r.form.body));assert.ok(text.includes('no independent review represented'));assert.ok(text.includes('2026-12-22 19:00:00.123 UTC'));
});
test('single historical form print excludes current packet identity or review and retains original attempt',()=>{
 const d=doc(),{packet,records,review}=example(),historic={...records[0],attempt:1,form:{...records[0].form,body:'ORIGINAL WORDING\nExact historical content',reference:'Old reference'}};
 const {main}=api.buildPaperworkDocument(d,{mode:'form',packet,records:[historic],review});assert.equal(main.children.length,1);assert.match(main.textContent,/Old reference/);assert.match(main.textContent,/ORIGINAL WORDING\nExact historical content/);assert.match(main.textContent,/Packet attempt1/);assert.doesNotMatch(main.textContent,/Administrative execution record/);assert.doesNotMatch(main.textContent,/Example conflict handling/);
});
test('pending packet exports are never mislabeled as reviewed, and missing reviews stay explicit',()=>{
 const {packet,records}=example(),pending={...packet,status:'pending',reviewMode:undefined};assert.equal(api.packetStatus(pending,records,null),'Signed — awaiting review');assert.match(api.packetStatus(pending,records.slice(0,1),null),/Incomplete/);assert.match(api.packetStatus(packet,records,null),/execution record unavailable/);assert.match(api.packetReceiptText(pending,records,null),/Awaiting administrative completion/);assert.match(api.packetReceiptText(packet,records,null),/Review record unavailable/);
 const d=doc(),{main}=api.buildPaperworkDocument(d,{packet:pending,records,review:null});assert.equal(main.children.length,8);assert.doesNotMatch(main.textContent,/Administrative execution record/);
 assert.throws(()=>api.buildPaperworkDocument(doc(),{packet:pending,records:[]}),/No signed records/);
});
