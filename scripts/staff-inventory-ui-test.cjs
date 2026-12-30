const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Node {
 constructor(tag){this.tagName=tag;this.children=[];this.value='';this._text='';this.dataset={};this.hidden=false;this.className='';}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join(' ')}
 set textContent(v){this._text=String(v);this.children=[]}
 append(...c){if(this.tagName==="select"&&this.children.length===0&&c.length)this.value=c[0].value;this.children.push(...c)}
 replaceChildren(...c){this._text='';this.children=c}
 setAttribute(k,v){this[k]=v}
}
const flush=()=>new Promise(r=>setImmediate(r));
function setup(failure=false){
 const members=[{id:'owner',displayName:'Example Owner',staffId:'LC-owner',roles:['owner'],status:'active',permissions:[],positions:[]},{id:'new',displayName:'Example Invitee',staffId:'LC-new',roles:['staff'],status:'onboarding',permissions:[],positions:[]}];
 const root=new Node('main'),inventory={identities:[{uid:'owner',exists:true,email:'owner@example.test',verified:true,lastSignIn:'2026-12-22T17:00:00Z'},{uid:'new',exists:true,email:'new@example.test',verified:false,lastSignIn:null,invitation:{outcome:'requested',purpose:'setup',recordedAt:'2026-12-22T17:00:00Z'}}],authOnly:[{uid:'orphan',email:'orphan@example.test',displayName:'Example Login',verified:false}],authScanned:3,authScanLimited:false};
 const source=fs.readFileSync(require.resolve('../assets/staff-admin.js'),'utf8').replace(/^import .*;$/mg,'').replace(/export function /g,'function ');
 const ctx=vm.createContext({document:{createElement:t=>new Node(t)},auth:{currentUser:{uid:'owner'}},db:{},getFunctions:()=>({}),httpsCallable:(_,fn)=>async()=>{assert.equal(fn,'staffLoginInventory');if(failure)throw Error('unavailable');return {data:inventory}},collection:(_,name)=>({name}),query:c=>c,limit:()=>({}),where:()=>({}),getDocs:async c=>{const docs=c.name==='members'?members.map(({id,...v})=>({id,data:()=>v})):[];return {docs,size:docs.length}}});vm.runInContext(source+'\nthis.mount=mountStaffAdmin;',ctx);ctx.mount(root,members[0]);return root;
}
test('staff register renders separate member, actual login, orphan and unconfirmed email request information',async()=>{const root=setup();await flush();const t=root.textContent;assert.match(t,/1 other non-deleted staff profile is listed/);assert.match(t,/Firebase login exists · PIN activation required · No sign-in recorded/);assert.match(t,/Setup email requested.*delivery unconfirmed/);assert.match(t,/Firebase logins without a Lumen staff profile/);assert.match(t,/orphan@example.test/);assert.match(t,/new@example.test/)});
test('failed Auth reconciliation does not clear the institutional staff records or claim no login',async()=>{const root=setup(true);await flush();const t=root.textContent;assert.match(t,/Unable to reconcile Firebase logins/);assert.match(t,/Example Invitee/);assert.match(t,/Firebase login status unavailable/);assert.doesNotMatch(t,/No Firebase login-only records found/)});

