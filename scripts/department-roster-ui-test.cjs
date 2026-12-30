const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync(require.resolve("../assets/operations.js"),"utf8").replace(/^import .*;$/mg,"").replace(/export function /g,"function ");
const {buildDepartmentRoster}=vm.runInNewContext(source+"\n({buildDepartmentRoster})");
const plain=v=>JSON.parse(JSON.stringify(v));
test("department candidates include onboarding and pending PIN staff, but lead choices remain active only",()=>{
 const r=buildDepartmentRoster([
  {id:"owner",displayName:"Owner",status:"active"},
  {id:"new",displayName:"New Volunteer",status:"onboarding",activationState:"pending"},
  {id:"onboard",displayName:"Onboarding Volunteer",status:"onboarding"},
  {id:"suspended",displayName:"Suspended Volunteer",status:"suspended"},
  {id:"deleted",displayName:"Deleted Volunteer",status:"separated",accountDeletionState:"deleted"}
 ],["owner","new","suspended","missing"],"owner");
 assert.deepEqual(plain(r.leads.map(v=>v.id)),["owner"]);
 assert.deepEqual(plain(r.selected),["owner","new","suspended","missing"]);
 assert.ok(r.members.some(v=>v.id==="new"&&v.displayName.includes("Pending activation")));
 assert.ok(r.members.some(v=>v.id==="onboard"&&v.displayName.includes("Onboarding")));
 assert.ok(r.members.some(v=>v.id==="suspended"&&v.displayName.includes("Suspended")));
 assert.ok(r.members.some(v=>v.id==="missing"&&v.displayName.includes("Unavailable staff record")));
 assert.ok(!r.members.some(v=>v.id==="deleted"));
});
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.value="";this.checked=false;this._text="";this.listeners={};this.isConnected=true;this.disabled=false;}
 set textContent(v){this._text=String(v);this.children=[]}get textContent(){return this._text+this.children.map(x=>x.textContent).join(" ")}
 append(...n){if(this.tagName==="select"&&!this.children.length&&n[0])this.value=n[0].value;for(const child of n){child.parent=this;this.children.push(child)}}
 replaceChildren(...n){this._text="";this.children=[];this.append(...n)}
 setAttribute(k,v){this[k]=v}addEventListener(k,fn){this.listeners[k]=fn}
 showModal(){this.open=true}close(){this.open=false;this.listeners.close?.()}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
 get firstChild(){return this.children[0]}
 querySelectorAll(tag){return this.children.flatMap(c=>[...(c.tagName===tag?[c]:[]),...c.querySelectorAll(tag)])}
}
const flush=()=>new Promise(r=>setImmediate(r));
test("department editor reads staff records, shows already assigned pending staff, and preserves selected IDs on save",async()=>{
 const owner={id:"owner",displayName:"Example Owner",status:"active"},pending={id:"pending",displayName:"Pending Volunteer",status:"onboarding",activationState:"pending"},candidate={id:"candidate",displayName:"New Volunteer",status:"onboarding"},d={id:"tec",name:"Technology",description:"Technology operations",lead:"owner",members:["owner","pending"]};
 const root=new Node("root");const queries=[],exactReads=[],writes=[];
 const rows={directory:[owner],members:[owner,candidate],departments:[d],tasks:[]};
 const snapshot=v=>({id:v.id,data:()=>({...v}),exists:()=>true});
 const ctx=vm.createContext({document:{createElement:t=>new Node(t)},auth:{currentUser:{uid:"owner"}},db:{},collection:(_,name)=>({name}),doc:(_,name,id)=>({name,id}),query:ref=>ref,where:()=>({}),limit:()=>({}),getDocs:async ref=>{queries.push(ref.name);return {docs:(rows[ref.name]||[]).map(snapshot)}},getDoc:async ref=>{exactReads.push(ref.id);assert.equal(ref.id,"pending");return snapshot(pending)},runTransaction:async(_,fn)=>fn({get:async()=>snapshot(d),update:(ref,v)=>writes.push(v)}),serverTimestamp:()=>1,confirm:()=>true,Date,console});
 vm.runInContext(source+"\nthis.mount=mountOperations;",ctx);ctx.mount(root,{roles:["owner"]},"departments");await flush();
 const edit=root.querySelectorAll("button").find(b=>b.textContent==="Edit department");assert.ok(edit);await edit.onclick();await flush();
 const dialog=root.querySelectorAll("dialog")[0];assert.ok(dialog);assert.match(dialog.textContent,/Pending Volunteer · Pending activation/);assert.match(dialog.textContent,/New Volunteer · Onboarding/);assert.ok(queries.includes("members"));assert.deepEqual(exactReads,["pending"]);
 const lead=dialog.querySelectorAll("select")[0];assert.deepEqual(lead.children.map(o=>o.value),["","owner"]);
 const boxes=dialog.querySelectorAll("input").filter(i=>i.type==="checkbox");assert.equal(boxes.filter(i=>i.checked).length,2);
 const added=boxes.find(i=>i.parent.textContent.includes("New Volunteer"));added.checked=true;
 await dialog.querySelectorAll("form")[0].onsubmit({preventDefault(){}});await flush();
 assert.deepEqual(new Set(writes[0].members),new Set(["owner","pending","candidate"]));
});
