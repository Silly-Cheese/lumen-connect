const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync(require.resolve("../assets/bulk-invite.js"),"utf8").replace(/^import .*;$/m,"").replace(/export /g,"");
const {parseBulkRecipients,buildBulkInvites,runBulkInvites}=vm.runInNewContext(source+"\n({parseBulkRecipients,buildBulkInvites,runBulkInvites})");
const plain=v=>JSON.parse(JSON.stringify(v));
test("CSV and spreadsheet paste support headers, quoted commas, BOM, optional particulars and 25-row limit",()=>{
 const csv='\uFEFFname,email,legal_name,appointment,director_seat\r\n"A, Director",A@example.test,A Legal,"Director, Programs",Seat A\r\nB,b@example.test,,,';
 const rows=plain(parseBulkRecipients(csv));assert.equal(rows[0].name,"A, Director");assert.equal(rows[0].appointment,"Director, Programs");assert.equal(rows[1].legal_name,"");
 assert.deepEqual(plain(parseBulkRecipients("Alice\ta@example.test\nBob\tb@example.test")).map(r=>r.email),["a@example.test","b@example.test"]);
 assert.throws(()=>parseBulkRecipients("A,\"bad"),/Unclosed/);assert.throws(()=>parseBulkRecipients(Array(26).fill("A,a@example.test").join("\n")),/1–25/);assert.throws(()=>parseBulkRecipients("name,email,password\nA,a@b.com,secret"),/supported/);
});
test("each digital packet has its own legal name and seat, and shared permission and appointment settings are isolated",()=>{
 const rows=parseBulkRecipients("name,email,legal_name,appointment,director_seat\nAlice,A@EXAMPLE.test,Alice Legal,Programs,Seat A\nBob,b@example.test,,Communications,");
 const packet={type:"director",digitalMaster:true,revision:3,issueConfirmed:true,particulars:{legalName:"Not shared",seat:"Common seat",actionReference:"Resolution 1"}};
 const invites=buildBulkInvites(rows,packet,["Director"],["governance.read"]);
 assert.equal(invites[0].email,"a@example.test");assert.equal(invites[0].packet.particulars.legalName,"Alice Legal");assert.equal(invites[1].packet.particulars.legalName,"Bob");
 assert.equal(invites[0].packet.particulars.seat,"Seat A");assert.equal(invites[1].packet.particulars.seat,"Common seat");
 assert.deepEqual(plain(invites[1].positions),["Director","Communications"]);assert.equal(packet.particulars.legalName,"Not shared");
 assert.deepEqual(plain(buildBulkInvites(rows,{type:"none"},[],[])[0].packet),{type:"none"});
});
test("batch creates only ready rows, records failed setup emails, and reconciles unconfirmed creation without emailing",async()=>{
 const invites=["a","b","c","d","e"].map(n=>({name:n,email:n+"@example.test"})),preview=["ready","existing","ready","ready","invalid"].map((status,index)=>({status,index,message:"checked"})),calls=[];
 const results=await runBulkInvites(invites,preview,{create:async r=>{calls.push("create:"+r.name);if(r.name==="d")throw Error("lost response");return {uid:r.name}},send:async(uid)=>{calls.push("send:"+uid);return {outcome:uid==="c"?"failed":"requested",errorCode:uid==="c"?"auth/too-many-requests":"",reportSaved:true}},lookup:async email=>{calls.push("lookup:"+email);return {found:true}}});
 assert.deepEqual(calls,["create:a","send:a","create:c","send:c","create:d","lookup:d@example.test"]);assert.equal(results[0].status,"complete");assert.equal(results[1].account,"Skipped");assert.equal(results[2].account,"Created");assert.equal(results[2].status,"attention");assert.equal(results[3].emailStatus,"Not requested");assert.equal(results[4].account,"Skipped");
});
test("stop finishes current recipient, and email report failure remains visible",async()=>{
 const invites=["a","b"].map(n=>({name:n,email:n+"@example.test"})),preview=invites.map((_,index)=>({index,status:"ready"}));let stop=false,created=0,sent=0;
 const results=await runBulkInvites(invites,preview,{create:async()=>{created++;stop=true;return {uid:"new"}},send:async()=>{sent++;return {outcome:"requested",reportSaved:false}},lookup:async()=>({found:false}),shouldStop:()=>stop});assert.equal(created,1);assert.equal(sent,1);assert.equal(results[0].status,"attention");assert.equal(results[1].status,"stopped");
});
