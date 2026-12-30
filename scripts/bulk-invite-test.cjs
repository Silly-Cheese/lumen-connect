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
 const rows=parseBulkRecipients("name,email,legal_name,appointment,director_seat,activation_pin\nAlice,A@EXAMPLE.test,Alice Legal,Programs,Seat A,0123\nBob,b@example.test,,Communications,,4567");
 const packet={type:"director",digitalMaster:true,revision:3,issueConfirmed:true,particulars:{legalName:"Not shared",seat:"Common seat",actionReference:"Resolution 1"}};
 const invites=buildBulkInvites(rows,packet,["Director"],["governance.read"]);
 assert.equal(invites[0].activationPin,"0123");assert.equal(invites[0].email,"a@example.test");assert.equal(invites[0].packet.particulars.legalName,"Alice Legal");assert.equal(invites[1].packet.particulars.legalName,"Bob");
 assert.equal(invites[0].packet.particulars.seat,"Seat A");assert.equal(invites[1].packet.particulars.seat,"Common seat");
 assert.deepEqual(plain(invites[1].positions),["Director","Communications"]);assert.equal(packet.particulars.legalName,"Not shared");
 assert.deepEqual(plain(buildBulkInvites(rows,{type:"none"},[],[])[0].packet),{type:"none"});
});
test("batch creates only ready rows and reconciles unconfirmed creation without email",async()=>{
 const invites=["a","b","c","d"].map(n=>({name:n,email:n+"@example.test",activationPin:"0123"})),preview=["ready","existing","ready","invalid"].map((status,index)=>({status,index})),calls=[];
 const results=await runBulkInvites(invites,preview,{create:async r=>{calls.push("create:"+r.name);if(r.name==="c")throw Error("lost response");return {uid:r.name,pinIssued:true,expiresAt:null,activationKey:"private-key"}},lookup:async email=>{calls.push("lookup:"+email);return {found:true}}});
 assert.deepEqual(calls,["create:a","create:c","lookup:c@example.test"]);assert.equal(results[0].status,"complete");assert.equal(results[0].activationKey,"private-key");assert.equal(results[1].account,"Skipped");assert.equal(results[2].status,"attention");assert.equal(results[3].account,"Skipped");
});
test("stop finishes current recipient",async()=>{
 const invites=["a","b"].map(n=>({name:n,email:n+"@example.test"})),preview=invites.map((_,index)=>({index,status:"ready"}));let stop=false,created=0;
 const results=await runBulkInvites(invites,preview,{create:async()=>{created++;stop=true;return {uid:"new",pinIssued:true,expiresAt:null}},lookup:async()=>({found:false}),shouldStop:()=>stop});assert.equal(created,1);assert.equal(results[0].status,"complete");assert.equal(results[1].status,"stopped");
});
test("bulk provisioning requires four digits",()=>{const rows=parseBulkRecipients("name,email,activation_pin\nA,a@b.test,123");assert.throws(()=>buildBulkInvites(rows,{type:"none"},[],[]),/four PIN digits/)});
