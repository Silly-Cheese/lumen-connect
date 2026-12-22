const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {seed,makeMaster}=require('../functions/digital-packets');
class Node {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.value='';this.checked=false;this.hidden=false;this.textContent='';this.listeners={};}
 append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=nodes} setAttribute(k,v){this[k]=v} addEventListener(k,v){this.listeners[k]=v} scrollIntoView(){}
}
function find(node,predicate){if(predicate(node))return node;for(const c of node.children){const found=find(c,predicate);if(found)return found}}
function setup({unavailable=false,viewer="owner",packet=null,submissions=[],reviews=[]}={}){
 const master=new Map(),requests=[],printDoc={head:new Node('head'),body:new Node('body'),createElement:t=>new Node(t),createTextNode:t=>Object.assign(new Node('#text'),{textContent:t})},source=fs.readFileSync(require.resolve('../assets/onboarding-paperwork.js'),'utf8').replace(/^import .*;$/mg,'').replace(/export function /g,'function ');
 const ctx={URL,window:{location:{href:'https://example.test/lumen-connect/'},open:()=>({document:printDoc,print(){},close(){},focus(){}})},document:{createElement:t=>new Node(t)},confirm:()=>true,alert:()=>{},getFunctions:()=>({}),httpsCallable:(_,name)=>async data=>{requests.push({name,data});if(name==='getDigitalPacketMaster'){if(unavailable){unavailable=false;throw Error('Unavailable')}return {data:{master:master.get(data.type)||null,draft:seed(data.type)}}}if(name==='publishDigitalPacketMaster'){master.set(data.type,makeMaster(data.type,data.bodies,data.expectedRevision+1,data.approvalReference));return {data:{ok:true}}}throw Error('unexpected '+name)},auth:{currentUser:{uid:viewer}},db:{},doc:()=>({}),getDoc:async()=>({exists:()=>!!packet,data:()=>packet}),collection:(_,name)=>({name}),query:(c)=>c,limit:()=>({}),getDocs:async q=>{const docs=q?.name==="submissions"?submissions.map(s=>({data:()=>s})):q?.name==="reviews"?reviews.map(r=>({data:()=>r})):[];return {docs,empty:!docs.length,size:docs.length}},where:()=>({})};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../assets/paperwork-print.js'),'utf8').replace(/export function /g,'function '),ctx);vm.runInContext(source+'\nthis.editor=packetEditor;this.mount=mountPaperwork;',ctx);return {editor:ctx.editor,mount:ctx.mount,requests,master,printDoc};
}
const flush=()=>new Promise(r=>setImmediate(r));
const button=(root,title)=>find(root,n=>n.tagName==='button'&&n.textContent===title);
test('draft invitation blocks issuing and only shows appointment fields after authorized publication',async()=>{
 const x=setup(),states=[],editor=x.editor({initialType:'director',getName:()=> 'Example Person',onStateChange:()=>states.push('changed')});assert.match(editor.blockingReason(),/Loading/);await flush();assert.match(editor.blockingReason(),/not published/);assert.throws(()=>editor.value(),/Publish/);assert.equal(find(editor.box,n=>n.textContent==='Individual director appointment'),undefined);
 button(editor.box,'Review and publish digital master').onclick();const pub=button(editor.box,'Publish approved master');await pub.onclick();assert.equal(x.requests.filter(r=>r.name==='publishDigitalPacketMaster').length,0);
 find(editor.box,n=>n.placeholder==='Actual resolution / approval record reference').value='Example approval';const consent=find(editor.box,n=>n.tagName==='span'&&n.textContent.startsWith('I confirm that the exact wording'));const check=find(editor.box,n=>n.tagName==='label'&&n.children.includes(consent));check.children[0].checked=true;await pub.onclick();await flush();
 assert.equal(editor.blockingReason(),'');assert.ok(find(editor.box,n=>n.textContent==='Individual director appointment'));assert.ok(states.length>2);assert.throws(()=>editor.value(),/Confirm/);assert.equal(x.master.get('director').revision,1);
});
test('master-only workspace offers both packet masters without account details or custom packet options',async()=>{
 const x=setup(),editor=x.editor({masterOnly:true,initialType:'director'});await flush();assert.ok(button(editor.box,'Publish approved master'));assert.equal(find(editor.box,n=>n.textContent==='Individual director appointment'),undefined);const select=find(editor.box,n=>n.tagName==='select');assert.deepEqual(select.children.map(c=>c.value),['digital-volunteer','digital-director']);
});
test('load failure distinguishes unavailable master from unapproved draft and permits retry',async()=>{
 const x=setup({unavailable:true}),editor=x.editor({initialType:'director'});await flush();assert.match(editor.blockingReason(),/Unable to load/);await button(editor.box,'Retry').onclick();await flush();assert.match(editor.blockingReason(),/not published/);
});
test('my paperwork exposes owner self-assignment but not other owners or ordinary members',async()=>{
 const owner={status:'active',roles:['owner'],displayName:'Owner'},x=setup(),own=new Node('div');x.mount(own,'owner',{member:owner});await flush();assert.ok(button(own,'Assign packet to myself'));assert.equal(button(own,'Assign packet to myself').disabled,true);
 const other=new Node('div');x.mount(other,'otherOwner',{review:true,member:owner});await flush();assert.equal(button(other,'Assign paperwork'),undefined);assert.equal(button(other,'Assign packet to myself'),undefined);
 const regular=new Node('div');setup({viewer:'regular'}).mount(regular,'regular',{member:{status:'active',roles:['staff']}});await flush();assert.equal(button(regular,'Assign packet to myself'),undefined);
});
test('owner can sign personal packet in own workspace or account review without self-approval controls',async()=>{
 const forms=[{id:'1',title:'Acknowledgment',reference:'Test',body:'Example form',kind:'acknowledgment'}],packet={forms,type:'volunteer',status:'pending',attempt:1},x=setup({packet}),member={status:'active',roles:['owner']};
 for(const review of [true,false]){const root=new Node('div');x.mount(root,'owner',{review,member});await flush();assert.ok(button(root,'Review and sign'));assert.ok(button(root,'Correct / reissue pending packet'));assert.equal(button(root,'Record review'),undefined)}
 const other=new Node('div');setup({packet,viewer:'otherOwner'}).mount(other,'owner',{review:true,member});await flush();assert.equal(button(other,'Review and sign'),undefined);assert.equal(button(other,'Correct / reissue pending packet'),undefined);
});
test('fully signed owner packet offers separately labeled self-countersignature, not ordinary self-review',async()=>{
 const forms=[{id:'1',title:'Agreement',reference:'Test',body:'Example agreement',kind:'agreement'}],packet={forms,type:'director',digitalMasterRevision:1,status:'pending',attempt:1},submissions=[{formId:'1',form:forms[0],attempt:1,consent:true,signature:'Owner'}],x=setup({packet,submissions}),member={status:'active',roles:['owner']},root=new Node('div');
 x.mount(root,'owner',{review:true,member});await flush();assert.ok(find(root,n=>n.textContent==='Owner self-countersignature'));assert.ok(button(root,'Self-countersign & complete'));assert.equal(button(root,'Record review'),undefined);
 const other=new Node('div');setup({packet,submissions,viewer:'otherOwner'}).mount(other,'owner',{review:true,member});await flush();assert.equal(button(other,'Self-countersign & complete'),undefined);assert.ok(button(other,'Record review'));
});
test('completed paperwork screen opens the branded consolidated print document',async()=>{
 const form={id:'1',title:'Agreement',reference:'Test version',body:'EXACT WORDING\nExample form',kind:'agreement'},packet={forms:[form],type:'director',digitalMasterRevision:1,status:'approved',attempt:1,reviewMode:'owner-self-certified'},submissions=[{formId:'1',form,attempt:1,consent:true,signature:'Owner'}],reviews=[{attempt:1,decision:'self-certified',reviewMode:'owner-self-certified',reviewedBy:'owner',countersignature:'Owner'}],x=setup({packet,submissions,reviews}),root=new Node('div');
 x.mount(root,'owner',{member:{roles:['owner'],status:'active'}});await flush();const print=button(root,'Print / save complete packet as PDF');assert.ok(print);print.onclick();const main=find(x.printDoc.body,n=>n.className==='print-document packet');assert.ok(main);assert.equal(main.children.length,3);assert.ok(find(main,n=>n.textContent==='Administrative execution record'));
});
