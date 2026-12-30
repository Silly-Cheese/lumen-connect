const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {validatePreferences,recentlyAuthenticated,canDeleteAccount}=require('../functions/personnel-validation');
function setup(){
 const records=new Map(),users=new Map();let serial=0,failDelete=false;
 const clone=v=>v===undefined?undefined:structuredClone(v);
 function ref(p){return {path:p,id:p.split('/').at(-1),get:async()=>snap(p),collection:n=>collection(p+'/'+n)}}
 function snap(p){return {...ref(p),ref:ref(p),exists:records.has(p),data:()=>clone(records.get(p))}}
 function collection(p,filters=[],max=Infinity){return {path:p,filters,max,doc:id=>ref(`${p}/${id||'auto'+ ++serial}`),where:(field,op,value)=>collection(p,[...filters,[field,op,value]],max),limit:n=>collection(p,filters,n),get:async()=>querySnapshot(p,filters,max)}}
 function querySnapshot(p,filters,max){const docs=[...records.keys()].filter(k=>k.startsWith(p+'/')&&k.split('/').length===p.split('/').length+1).filter(k=>filters.every(([field,op,value])=>op==='=='?records.get(k)[field]===value:op==='array-contains'?records.get(k)[field]?.includes(value):false)).slice(0,max).map(snap);return {docs,size:docs.length,empty:docs.length===0}}
 const db={doc:ref,collection,getAll:async(...refs)=>refs.map(r=>snap(r.path)),runTransaction:async fn=>{let written=false;const writes=[];const tx={get:async r=>{assert.equal(written,false,'Firestore reads must precede writes');return r.filters?querySnapshot(r.path,r.filters,r.max):snap(r.path)},create:(r,v)=>{written=true;writes.push(()=>{assert.equal(records.has(r.path),false);records.set(r.path,clone(v))})},set:(r,v)=>{written=true;writes.push(()=>records.set(r.path,clone(v)))},update:(r,v)=>{written=true;writes.push(()=>{assert.ok(records.has(r.path));records.set(r.path,{...records.get(r.path),...clone(v)})})},delete:r=>{written=true;writes.push(()=>records.delete(r.path))}};const result=await fn(tx);for(const apply of writes)apply();return result}};
 const userValue=uid=>{const v=users.get(uid);if(!v)throw Object.assign(Error("missing"),{code:"auth/user-not-found"});return typeof v==="object"?{uid,email:uid+"@example.test",emailVerified:false,disabled:false,metadata:{creationTime:null,lastSignInTime:null},...v}:{uid,email:uid+"@example.test",emailVerified:false,disabled:false,displayName:uid,metadata:{creationTime:null,lastSignInTime:null}}};
 const auth={
 createUser:async data=>{if([...users.keys()].some(uid=>userValue(uid).email.toLowerCase()===data.email.toLowerCase()))throw Object.assign(Error("exists"),{code:"auth/email-already-exists"});const uid="new"+ ++serial;users.set(uid,{...data,metadata:{creationTime:null,lastSignInTime:null}});return userValue(uid)},
 updateUser:async(uid,data)=>{const user=userValue(uid);users.set(uid,{...user,...data});return userValue(uid)},
 revokeRefreshTokens:async uid=>{userValue(uid)},
 setCustomUserClaims:async(uid,claims)=>{users.set(uid,{...userValue(uid),customClaims:claims})},
 getUser:async uid=>userValue(uid),getUserByEmail:async email=>{for(const uid of users.keys()){const u=userValue(uid);if(u.email.toLowerCase()===email.toLowerCase())return u}throw Object.assign(Error("missing"),{code:"auth/user-not-found"})},getUsers:async ids=>({users:ids.filter(x=>users.has(x.uid)).map(x=>userValue(x.uid)),notFound:ids.filter(x=>!users.has(x.uid))}),listUsers:async n=>({users:[...users.keys()].slice(0,n).map(userValue),pageToken:users.size>n?"more":undefined}),deleteUser:async uid=>{if(failDelete)throw Error('simulated failure');if(!users.has(uid))throw Object.assign(Error('missing'),{code:'auth/user-not-found'});users.delete(uid)}};
 class HttpsError extends Error{constructor(code,msg){super(msg);this.code=code}}
 const source=path.resolve(__dirname,'../functions/index.js'),requireReal=createRequire(source),fakeModules={'firebase-functions/v2/https':{onCall:(_,fn)=>fn,HttpsError},'firebase-functions/v2/scheduler':{onSchedule:(_,fn)=>fn},'firebase-admin/app':{initializeApp(){}},'firebase-admin/auth':{getAuth:()=>auth},'firebase-admin/firestore':{getFirestore:()=>db,FieldValue:{serverTimestamp:()=>Date.now()}}},exports={};
 vm.runInNewContext(fs.readFileSync(source,'utf8'),{exports,require:name=>fakeModules[name]||requireReal(name),Date,Buffer,console},{filename:source});
 const member=(uid,status='active',roles=['staff'])=>({displayName:uid,staffId:'LC-'+uid,status,roles,positions:['appointment'],departments:[],permissions:['records.manage']});
 for(const [u,s,r] of [['owner','active',['owner']],['new','onboarding',['staff']],['old','active',['staff']],['lead','active',['staff']],['otherOwner','active',['owner']]]){records.set('members/'+u,member(u,s,r));users.set(u,true)}
 records.set('departments/a',{name:'Programs',description:'Programs',lead:'lead',members:['lead']});records.set('departments/b',{name:'Communications',lead:'lead',members:['lead','old']});records.set('directory/old',{displayName:'old'});records.set('onboardingPackets/old',{forms:['signed']});records.set('rooms/r/messages/m',{author:'old',body:'historical'});
 const req=(uid,data,authTime=Math.floor(Date.now()/1000))=>({auth:{uid,token:{email_verified:true,auth_time:authTime}},data});
 return {records,users,call:(fn,uid,data,time)=>exports[fn](req(uid,data,time)),setFail:v=>failDelete=v,publicCall:(fn,data)=>exports[fn]({data}),tokenCall:(fn,uid,token,data)=>exports[fn]({auth:{uid,token},data})};
}
test('department preferences are bounded, unique and valid IDs',()=>{assert.deepEqual(validatePreferences(['a','b']),['a','b']);for(const p of [[],['a','a'],['/bad'],['a','b','c','d']])assert.throws(()=>validatePreferences(p))});
test('new and existing members request departments without exposing rosters or granting access',async()=>{const x=setup(),choices=await x.call('listDepartmentChoices','new',{});assert.equal(choices.departments.length,2);assert.equal('members' in choices.departments[0],false);const first=await x.call('submitDepartmentRequest','new',{preferences:['a','b'],reason:'Serve'});assert.equal(x.records.get('departmentRequests/new').status,'pending');assert.equal(x.records.get('departments/a').members.includes('new'),false);await assert.rejects(x.call('submitDepartmentRequest','new',{preferences:['a'],reason:'Duplicate'}),/pending request/);await assert.rejects(x.call('reviewDepartmentRequest','old',{uid:'new',requestId:first.requestId,decision:'approved',departmentId:'a',note:'Unauthorized'}),/owner required/);await assert.rejects(x.call('reviewDepartmentRequest','owner',{uid:'new',requestId:first.requestId,decision:'approved',departmentId:'z',note:'wrong'}),/requested/);await x.call('reviewDepartmentRequest','owner',{uid:'new',requestId:first.requestId,decision:'approved',departmentId:'a',note:'Approved'});assert.equal(x.records.get('members/new').status,'onboarding');assert.equal(x.records.has('directory/new'),false);assert.deepEqual(x.records.get('members/new').departments,['Programs']);assert.equal(x.records.get('departments/a').members.includes('new'),true);const old=await x.call('submitDepartmentRequest','old',{preferences:['a'],reason:'Serve'});await x.call('reviewDepartmentRequest','owner',{uid:'old',requestId:old.requestId,decision:'approved',departmentId:'a',note:'Approved'});assert.equal(x.records.get('departments/b').members.includes('old'),true);assert.ok(x.records.get('directory/old').departments.includes('Programs'));assert.ok(x.records.get('directory/old').departments.includes('Communications'));assert.equal(x.records.get('members/old').permissions[0],'records.manage')});
test('withdrawal retains prior request on resubmission, stale approval fails',async()=>{const x=setup(),r=await x.call('submitDepartmentRequest','new',{preferences:['a'],reason:'One'});await x.call('withdrawDepartmentRequest','new',{requestId:r.requestId});const next=await x.call('submitDepartmentRequest','new',{preferences:['b'],reason:'Two'});assert.notEqual(r.requestId,next.requestId);assert.equal(x.records.get('departmentRequests/new/history/'+r.requestId).status,'withdrawn');await assert.rejects(x.call('reviewDepartmentRequest','owner',{uid:'new',requestId:r.requestId,decision:'approved',departmentId:'a',note:'stale'}),/no longer pending|changed/);await x.call('reviewDepartmentRequest','owner',{uid:'new',requestId:next.requestId,decision:'declined',note:'Not available'});assert.equal(x.records.get('departmentRequests/new').status,'declined')});
test('only recently authenticated owner can delete non-owner accounts; lead must be reassigned',async()=>{const x=setup(),payload=uid=>({uid,expectedStaffId:'LC-'+uid,reason:'Authorized removal',confirmation:'DELETE'});await assert.rejects(x.call('deleteStaffAccount','old',payload('new')),/owner required/);await assert.rejects(x.call('deleteStaffAccount','owner',payload('owner')),/cannot be deleted/);await assert.rejects(x.call('deleteStaffAccount','owner',payload('otherOwner')),/cannot be deleted/);await assert.rejects(x.call('deleteStaffAccount','owner',payload('lead')),/Reassign/);await assert.rejects(x.call('deleteStaffAccount','owner',payload('old'),Math.floor(Date.now()/1000)-1000),/sign out/);assert.equal(x.users.has('old'),true);assert.equal(recentlyAuthenticated(Date.now()/1000-901),false);assert.throws(()=>canDeleteAccount('x','x',{status:'active'}))});
test('deletion removes login, directory and memberships, preserves records, and cancels pending request',async()=>{const x=setup(),r=await x.call('submitDepartmentRequest','old',{preferences:['a'],reason:'Serve'});const payload={uid:'old',expectedStaffId:'LC-old',reason:'Authorized',confirmation:'DELETE'};assert.equal((await x.call('deleteStaffAccount','owner',payload)).ok,true);assert.equal(x.users.has('old'),false);assert.equal(x.records.has('directory/old'),false);assert.equal(x.records.get('members/old').status,'separated');assert.equal(x.records.get('members/old').accountDeletionState,'deleted');assert.equal(x.records.get('departments/b').members.includes('old'),false);assert.equal(x.records.get('departmentRequests/old').status,'cancelled');assert.equal(x.records.has('onboardingPackets/old'),true);assert.equal(x.records.has('rooms/r/messages/m'),true);assert.equal((await x.call('deleteStaffAccount','owner',payload)).ok,true);await assert.rejects(x.call('reviewDepartmentRequest','owner',{uid:'old',requestId:r.requestId,decision:'approved',departmentId:'a',note:'late'}),/no longer pending|changed/)});
test('failed Auth deletion stays access-revoked and can be retried safely',async()=>{const x=setup(),payload={uid:'old',expectedStaffId:'LC-old',reason:'Authorized',confirmation:'DELETE'};x.setFail(true);await assert.rejects(x.call('deleteStaffAccount','owner',payload),/Retry account deletion/);assert.equal(x.users.has('old'),true);assert.equal(x.records.get('members/old').accountDeletionState,'pending');assert.equal(x.records.get('members/old').status,'separated');assert.equal(x.records.has('directory/old'),false);x.setFail(false);await x.call('deleteStaffAccount','owner',payload);assert.equal(x.users.has('old'),false);assert.equal(x.records.get('members/old').accountDeletionState,'deleted')});
test('native master publish is owner-only, versioned, and server-derived; pending reissue retains prior submission',async()=>{
 const x=setup(),{seed}=require('../functions/digital-packets'),bodies=seed('volunteer').map(f=>f.body),approval={type:'volunteer',bodies,authorized:true,approvalReference:'Example authorization',expectedRevision:0};
 await assert.rejects(x.call('publishDigitalPacketMaster','new',approval),/owner required/);
 await assert.rejects(x.call('publishDigitalPacketMaster','owner',{...approval,authorized:false}),/approval/);
 await x.call('publishDigitalPacketMaster','owner',approval);
 assert.equal(x.records.get('digitalPacketMasters/volunteer').revision,1);assert.ok(x.records.has('digitalPacketMasters/volunteer/versions/1'));
 await assert.rejects(x.call('publishDigitalPacketMaster','owner',approval),/changed/);
 const packet={type:'volunteer',digitalMaster:true,revision:1,issueConfirmed:true,particulars:{legalName:'Example Person',legalEntity:'Example Foundation'},forms:[{body:'Tampered'}]};
 await x.call('assignOnboardingPacket','owner',{uid:'new',packet});let p=x.records.get('onboardingPackets/new');assert.ok(p.forms[0].body.includes('Example Person'));assert.ok(!p.forms[0].body.includes('Tampered'));assert.equal(p.attempt,1);
 await x.call('signOnboardingForm','new',{attempt:1,formId:'1',consent:true,signature:'Example Person'});
 await x.call('publishDigitalPacketMaster','owner',{...approval,expectedRevision:1,approvalReference:'Example revised authorization'});
 await assert.rejects(x.call('reissueOnboardingPacket','owner',{uid:'new',packet,expectedAttempt:1,reason:'Correct'}),/changed/);
 await x.call('reissueOnboardingPacket','owner',{uid:'new',packet:{...packet,revision:2,particulars:{...packet.particulars,legalName:'Corrected Example'}},expectedAttempt:1,reason:'Correct name'});
 p=x.records.get('onboardingPackets/new');assert.equal(p.attempt,2);assert.equal(p.signedCount,0);assert.equal(p.digitalMasterRevision,2);assert.ok(x.records.get('onboardingPackets/new/assignmentHistory/1').forms[0].body.includes('Example Person'));assert.ok(x.records.has('onboardingPackets/new/submissions/1-1'));await assert.rejects(x.call('signOnboardingForm','new',{attempt:1,formId:'2',consent:true,signature:'Example Person'}),/changed/);
});
test('native director review requires separate countersignature particulars and preserves them',async()=>{
 const x=setup(),{seed}=require('../functions/digital-packets');await x.call('publishDigitalPacketMaster','owner',{type:'director',bodies:seed('director').map(f=>f.body),authorized:true,approvalReference:'Example adoption',expectedRevision:0});
 const particulars={legalName:'Example Person',legalEntity:'Example Entity',seat:'Director',basis:'new election',actionReference:'Example action',actionDate:'2026-12-22',termStart:'2027-01-01',termEnd:'2028-01-01',termType:'full term',governingReference:'Example bylaws version',orientationReference:'Example orientation',conditions:'None'};
 await x.call('assignOnboardingPacket','owner',{uid:'new',packet:{type:'director',digitalMaster:true,revision:1,issueConfirmed:true,particulars}});
 for(const f of x.records.get('onboardingPackets/new').forms)await x.call('signOnboardingForm','new',{attempt:1,formId:f.id,consent:true,signature:particulars.legalName,conflict:'none'});
 const review={uid:'new',attempt:1,decision:'approve',note:'Verified',authorized:true,countersignature:'Example Representative',authorityReference:'Example action'};
 await assert.rejects(x.call('reviewOnboardingPacket','owner',review),/consent/);
 await x.call('reviewOnboardingPacket','owner',{...review,representativeConsent:true,representativeCapacity:'Authorized officer',confirmationDate:'2027-01-01'});
 const r=x.records.get('onboardingPackets/new/reviews/1');assert.equal(r.representativeConsent,true);assert.equal(r.confirmationDate,'2027-01-01');assert.equal(r.representativeCapacity,'Authorized officer');assert.equal(x.records.get('members/new').status,'onboarding');assert.equal(x.records.get('onboardingPackets/new').status,'approved');
});
test('course deletion is owner-only, confirmed, stale-safe and preserves all existing training records',async()=>{
 const x=setup(),course={title:'Test course',code:'EX-101',revision:3,status:'published',modules:[{title:'Module'}]},payload={course:'c',source:'current',expectedTitle:course.title,expectedCode:course.code,expectedRevision:3,reason:'Remove duplicate',confirmation:'DELETE',acknowledged:true};
 x.records.set('members/old',{...x.records.get('members/old'),permissions:['academy.manage']});
 x.records.set('academyCourses/c',course);x.records.set('academyCourses/keep',{title:'Keep'});
 x.records.set('academySchedules/s',{course:'c',frequency:'onboarding',enabled:true,lastCount:2});x.records.set('academySchedules/p',{course:'c',frequency:'annual',enabled:false});x.records.set('academySchedules/other',{course:'keep',enabled:true});
 const a={learner:'new',course:'c',title:'Test course',status:'assigned',modules:[{title:'Module'}]},b={learner:'old',course:'c',status:'passed',score:99};
 x.records.set('trainingAssignments/a',a);x.records.set('trainingAssignments/b',b);x.records.set('trainingAssignments/b/submission/old',{answers:'saved'});x.records.set('trainingAssignments/a/private/checks',{checks:['saved']});
 await assert.rejects(x.call('deleteAcademyCourse','old',payload),/owner required/);await assert.rejects(x.call('deleteAcademyCourse','owner',{...payload,confirmation:'no'}),/Confirm/);await assert.rejects(x.call('deleteAcademyCourse','owner',{...payload,expectedRevision:2}),/Course changed/);assert.equal(x.records.has('academyCourses/c'),true);
 const r=await x.call('deleteAcademyCourse','owner',payload);assert.equal(r.schedulesRetired,2);assert.equal(x.records.has('academyCourses/c'),false);assert.deepEqual(x.records.get('academyDeletedCourses/current/entries/c').course,course);
 assert.equal(x.records.get('academySchedules/s').enabled,false);assert.equal(x.records.get('academySchedules/s').lastCount,2);assert.equal(x.records.get('academySchedules/s').deletedCourseTitle,course.title);assert.ok(x.records.get('academySchedules/p').courseDeletedAt);assert.equal(x.records.get('academySchedules/other').enabled,true);
 assert.deepEqual(x.records.get('trainingAssignments/a'),a);assert.deepEqual(x.records.get('trainingAssignments/b'),b);assert.equal(x.records.get('trainingAssignments/b/submission/old').answers,'saved');assert.deepEqual(x.records.get('trainingAssignments/a/private/checks').checks,['saved']);
 await assert.rejects(x.call('toggleAcademySchedule','owner',{id:'s',enabled:true}),/deleted or no longer published/);
 await assert.rejects(x.call('saveAcademySchedule','owner',{course:'c',frequency:'once',scope:'active',start:'2027-01-01',dueDays:7}),/Publish the course/);
 assert.equal((await x.call('deleteAcademyCourse','owner',payload)).alreadyDeleted,true);
});
test('legacy deletion does not touch a same-ID modern course or its schedules',async()=>{
 const x=setup(),legacy={title:'Legacy',code:'L-101',status:'published',lesson:'Example'};
 x.records.set('courses/c',legacy);x.records.set('academyCourses/c',{title:'Modern',status:'published',revision:1});x.records.set('academySchedules/s',{course:'c',enabled:true});x.records.set('trainingAssignments/a',{course:'c',lesson:'Example'});
 await x.call('deleteAcademyCourse','owner',{course:'c',source:'legacy',expectedTitle:'Legacy',expectedCode:'L-101',expectedUpdatedAt:null,reason:'Retire legacy',acknowledged:true,confirmation:'DELETE'});
 assert.equal(x.records.has('courses/c'),false);assert.deepEqual(x.records.get('academyDeletedCourses/legacy/entries/c').course,legacy);assert.equal(x.records.get('academyCourses/c').title,'Modern');assert.equal(x.records.get('academySchedules/s').enabled,true);assert.equal(x.records.get('trainingAssignments/a').lesson,'Example');
});
test('deletion with excessive related schedules fails atomically',async()=>{
 const x=setup();x.records.set('academyCourses/c',{title:'Course',code:'C',revision:1});for(let i=0;i<201;i++)x.records.set('academySchedules/s'+i,{course:'c',enabled:true});
 await assert.rejects(x.call('deleteAcademyCourse','owner',{course:'c',source:'current',expectedTitle:'Course',expectedCode:'C',expectedRevision:1,reason:'Remove',acknowledged:true,confirmation:'DELETE'}),/More than 200/);
 assert.equal(x.records.has('academyCourses/c'),true);assert.equal(x.records.get('academySchedules/s0').enabled,true);assert.equal(x.records.has('academyDeletedCourses/current/entries/c'),false);
});
test('active owner can self-assign an authorized digital packet, sign, correct it and receive independent review',async()=>{
 const x=setup(),{seed}=require('../functions/digital-packets'),type='director';await x.call('publishDigitalPacketMaster','owner',{type,bodies:seed(type).map(f=>f.body),authorized:true,approvalReference:'Example adoption',expectedRevision:0});
 const particulars={legalName:'Example Owner',legalEntity:'Example Entity',seat:'Director',basis:'new election',actionReference:'Example action',actionDate:'2026-12-22',termStart:'2027-01-01',termEnd:'2028-01-01',termType:'full term',governingReference:'Example bylaws version',orientationReference:'Example orientation',conditions:'None'};
 const packet={type,digitalMaster:true,revision:1,issueConfirmed:true,particulars},original=x.records.get('members/owner');
 await assert.rejects(x.call('assignOnboardingPacket','otherOwner',{uid:'owner',packet}),/eligible/);
 await assert.rejects(x.call('assignOnboardingPacket','owner',{uid:'owner',packet:{type:'none'}}),/authorized digital master/);
 await x.call('assignOnboardingPacket','owner',{uid:'owner',packet});assert.deepEqual(x.records.get('members/owner'),original);
 await assert.rejects(x.call('assignOnboardingPacket','owner',{uid:'owner',packet}),/eligible/);
 await x.call('signOnboardingForm','owner',{attempt:1,formId:'1',consent:true,signature:'Example Owner'});
 await assert.rejects(x.call('reissueOnboardingPacket','otherOwner',{uid:'owner',expectedAttempt:1,packet,reason:'Unauthorized change'}),/eligible/);
 await x.call('reissueOnboardingPacket','owner',{uid:'owner',expectedAttempt:1,packet,reason:'Correction'});
 const issued=x.records.get('onboardingPackets/owner');assert.equal(issued.attempt,2);assert.equal(issued.signedCount,0);assert.ok(x.records.has('onboardingPackets/owner/assignmentHistory/1'));assert.ok(x.records.has('onboardingPackets/owner/submissions/1-1'));
 for(const f of issued.forms)await x.call('signOnboardingForm','owner',{attempt:2,formId:f.id,consent:true,signature:'Example Owner',conflict:'none'});
 const review={uid:'owner',attempt:2,decision:'approve',note:'Verified',authorized:true,countersignature:'Independent Example',authorityReference:'Example action',representativeConsent:true,representativeCapacity:'Authorized officer',confirmationDate:'2027-01-01'};
 await assert.rejects(x.call('reviewOnboardingPacket','owner',review),/Self-review/);await x.call('reviewOnboardingPacket','otherOwner',review);
 assert.equal(x.records.get('onboardingPackets/owner').status,'approved');assert.equal(x.records.get('onboardingPackets/owner/reviews/2').reviewedBy,'otherOwner');assert.deepEqual(x.records.get('members/owner'),original);
});
test('explicit owner self-countersignature completes own signed packet without claiming independent approval',async()=>{
 const x=setup(),{seed}=require('../functions/digital-packets'),type='director';await x.call('publishDigitalPacketMaster','owner',{type,bodies:seed(type).map(f=>f.body),authorized:true,approvalReference:'Example adoption',expectedRevision:0});
 const particulars={legalName:'Example Owner',legalEntity:'Example Entity',seat:'Director',basis:'new election',actionReference:'Example action',actionDate:'2026-12-22',termStart:'2027-01-01',termEnd:'2028-01-01',termType:'full term',governingReference:'Example bylaws version',orientationReference:'Example orientation',conditions:'None'},packet={type,digitalMaster:true,revision:1,issueConfirmed:true,particulars},original=x.records.get('members/owner');
 await x.call('assignOnboardingPacket','owner',{uid:'owner',packet});
 const d={uid:'owner',attempt:1,note:'Authorized example execution',authorized:true,selfAcknowledged:true,representativeConsent:true,countersignature:'Example Owner',representativeCapacity:'Example authorized officer',authorityReference:'Example authorization',confirmationDate:'2027-01-01'};
 await assert.rejects(x.call('countersignOwnOnboardingPacket','old',d),/owner required/);
 await assert.rejects(x.call('countersignOwnOnboardingPacket','otherOwner',d),/only for your own/);
 await assert.rejects(x.call('countersignOwnOnboardingPacket','owner',d),/Sign every required/);
 for(const f of x.records.get('onboardingPackets/owner').forms)await x.call('signOnboardingForm','owner',{attempt:1,formId:f.id,consent:true,signature:'Example Owner',conflict:'disclosed',details:'Example interest'});
 await assert.rejects(x.call('countersignOwnOnboardingPacket','owner',{...d,selfAcknowledged:false}),/dual-capacity/);
 await assert.rejects(x.call('countersignOwnOnboardingPacket','owner',d),/Document conflict handling/);
 await x.call('countersignOwnOnboardingPacket','owner',{...d,conflictReference:'Example documented conflict handling'});
 const record=x.records.get('onboardingPackets/owner/reviews/1'),p=x.records.get('onboardingPackets/owner');
 assert.equal(record.decision,'self-certified');assert.equal(record.independentReview,false);assert.equal(record.reviewedBy,'owner');assert.equal(record.countersignature,'Example Owner');assert.equal(record.conflictReference,'Example documented conflict handling');assert.equal(p.status,'approved');assert.equal(p.reviewMode,'owner-self-certified');assert.deepEqual(x.records.get('members/owner'),original);
 await assert.rejects(x.call('countersignOwnOnboardingPacket','owner',{...d,conflictReference:'Example'}),/pending digital packet/);
});
test('owner inventory distinguishes real login, missing login, orphan, and restricted owner identity',async()=>{
 const x=setup();x.users.set('orphan',{email:'orphan@example.test',emailVerified:false,displayName:'Example Login'});x.users.delete('new');x.users.set('old',{email:'old@example.test',emailVerified:true,metadata:{lastSignInTime:'2026-12-22T17:00:00Z'}});
 await assert.rejects(x.call('staffLoginInventory','old',{uids:['owner']}),/owner required/);
 const data=await x.call('staffLoginInventory','owner',{uids:['owner','new','otherOwner']});
 assert.equal(data.identities.find(v=>v.uid==='owner').exists,true);assert.equal(data.identities.find(v=>v.uid==='new').exists,false);assert.equal(data.identities.find(v=>v.uid==='otherOwner').restricted,true);assert.equal('email' in data.identities.find(v=>v.uid==='otherOwner'),false);
 assert.equal(data.authOnly.length,1);assert.equal(data.authOnly[0].uid,'orphan');assert.equal(data.authScanLimited,false);assert.ok(!data.authOnly.some(v=>v.uid==='old'),'unlisted existing profile must not be falsely flagged');
 const orphan=await x.call('lookupStaffLogin','owner',{email:'orphan@example.test'});assert.equal(orphan.found,true);assert.equal(orphan.hasProfile,false);
 const old=await x.call('lookupStaffLogin','owner',{email:'old@example.test'});assert.equal(old.hasProfile,true);assert.equal(old.identity.verified,true);assert.equal(old.invitation,null);
 assert.equal((await x.call('lookupStaffLogin','owner',{email:'not-created@example.test'})).found,false);
 assert.equal((await x.call('lookupStaffLogin','owner',{email:'otherOwner@example.test'})).restricted,true);
});
test('email request report is authorized, matched to current identity and not asserted as delivered',async()=>{
 const x=setup(),payload={uid:'new',email:'new@example.test',outcome:'requested',purpose:'setup'};
 await assert.rejects(x.call('recordStaffSetupEmailAttempt','old',payload),/owner required/);
 await assert.rejects(x.call('recordStaffSetupEmailAttempt','owner',{...payload,email:'wrong@example.test'}),/email changed/);
 await assert.rejects(x.call('recordStaffSetupEmailAttempt','owner',{...payload,outcome:'delivered'}),/Invalid email request/);
 await x.call('recordStaffSetupEmailAttempt','owner',payload);
 let data=await x.call('staffLoginInventory','owner',{uids:['new']});assert.equal(data.identities[0].invitation.outcome,'requested');assert.equal(data.identities[0].invitation.source,'owner-client-report');assert.equal(data.identities[0].verified,false);assert.equal(data.identities[0].lastSignIn,null);
 await x.call('recordStaffSetupEmailAttempt','owner',{...payload,outcome:'failed',errorCode:'auth/unauthorized-domain'});data=await x.call('staffLoginInventory','owner',{uids:['new']});assert.equal(data.identities[0].invitation.errorCode,'auth/unauthorized-domain');assert.equal(data.identities[0].invitation.outcome,'failed');assert.equal(data.identities[0].exists,true);
});

test("bulk invite preview is read-only, owner-only, bounded, detects existing and orphan logins, duplicates, bad data and stale masters",async()=>{
 const x=setup(),{seed}=require('../functions/digital-packets');
 x.users.set("orphan",{email:"orphan@example.test"});
 await x.call("publishDigitalPacketMaster","owner",{type:"volunteer",bodies:seed("volunteer").map(f=>f.body),authorized:true,approvalReference:"Example authorization",expectedRevision:0});
 const valid={type:"volunteer",digitalMaster:true,revision:1,issueConfirmed:true,particulars:{legalName:"Test Recipient",legalEntity:"Example Foundation"}};
 const row=(email,extras={})=>({name:"Test Recipient",email,activationPin:"0123",permissions:[],positions:[],packet:valid,...extras});
 const invites=[row("fresh@example.test"),row("old@example.test"),row("orphan@example.test"),row("dup@example.test"),row("DUP@example.test"),row("not-an-email"),row("stale@example.test",{packet:{...valid,revision:2}}),row("no-packet@example.test",{packet:{type:"none"}}),row("bad-perms@example.test",{permissions:["owner"]})];
 const prior=JSON.stringify([...x.records]),users=JSON.stringify([...x.users]);
 await assert.rejects(x.call("previewStaffInvites","new",{invites}),/owner required/);
 await assert.rejects(x.call("previewStaffInvites","owner",{invites:Array(26).fill(invites[0])}),/1–25/);
 const {results}=await x.call("previewStaffInvites","owner",{invites});
 assert.deepEqual(Array.from(results,r=>r.status),["ready","existing","existing","invalid","invalid","invalid","invalid","ready","invalid"]);
 assert.match(results[2].message,/without a staff profile/);assert.equal(JSON.stringify([...x.records]),prior);assert.equal(JSON.stringify([...x.users]),users);
});


test("PIN provisioning and claim are one-time, private and preserve onboarding",async()=>{
 const x=setup(),r=await x.call("createStaffWithPin","owner",{name:"PIN recipient",email:"pin@example.test",activationPin:"0123",permissions:[],positions:[],packet:{type:"none"}});
 const path="staffActivationPins/"+r.uid,member="members/"+r.uid,record=x.records.get(path);
 assert.equal(x.users.get(r.uid).disabled,true);assert.equal(x.records.get(member).activationState,"pending");assert.equal(record.digest.length,64);assert.equal(record.activationPin,undefined);assert.equal(r.activationKey,undefined);assert.equal(r.pinIssued,true);assert.equal(r.expiresAt,null);assert.equal(record.expiresAt,undefined);
 const payload={email:"pin@example.test",activationPin:"0123",password:"LongTestPassword1!"};
 await assert.rejects(x.tokenCall("listDepartmentChoices",r.uid,{email_verified:true},{}),/activation required/);
 await x.publicCall("claimStaffAccount",payload);
 assert.equal(x.records.get(member).status,"onboarding");assert.equal(x.records.get(member).activationState,"claimed");assert.equal(x.records.get(path).digest,undefined);assert.equal(x.users.get(r.uid).disabled,false);assert.equal(x.users.get(r.uid).emailVerified,false);assert.equal(x.users.get(r.uid).customClaims.lumenPinActivated,true);
 await x.tokenCall("listDepartmentChoices",r.uid,{lumenPinActivated:true},{});
 await assert.rejects(x.publicCall("claimStaffAccount",payload),/Activation could not/);
 await assert.rejects(x.call("setStaffActivationPin","owner",{uid:r.uid,activationPin:"9876"}),/unclaimed/);
});
test("five failed attempts lock, owner can revoke and reset, and old expiry is ignored",async()=>{
 const x=setup();await assert.rejects(x.call("setStaffActivationPin","old",{uid:"new",activationPin:"0123"}),/owner required/);
 const first=await x.call("setStaffActivationPin","owner",{uid:"new",activationPin:"0123"});assert.equal(first.activationKey,undefined);const ref="staffActivationPins/new";
 const claim=pin=>x.publicCall("claimStaffAccount",{email:"new@example.test",activationPin:pin,password:"LongTestPassword1!"});
 for(let i=0;i<5;i++)await assert.rejects(claim("9999"),/Activation could not/);
 assert.equal(x.records.get(ref).state,"locked");await assert.rejects(claim("0123"),/Activation could not/);
 await x.call("revokeStaffActivationPin","owner",{uid:"new"});assert.equal(x.records.get(ref).state,"revoked");
 const next=await x.call("setStaffActivationPin","owner",{uid:"new",activationPin:"0007"});assert.equal(next.activationKey,undefined);await assert.rejects(claim("0123"),/Activation could not/);
 x.records.get(ref).expiresAt=Date.now()-1;
 assert.equal((await x.call("staffAccountDetails","owner",{uid:"new"})).activation.state,"ready");
 await claim("0007");assert.equal(x.records.get(ref).state,"claimed");
});

test("new owner provisioning and PIN activation do not rely on email verification; untrusted accounts remain blocked",async()=>{
 const x=setup(),owner=x.records.get("members/owner");
 await assert.rejects(x.tokenCall("staffLoginInventory","owner",{}, {uids:["owner"]}),/owner required/);
 owner.activationState="owner-provisioned";
 await x.tokenCall("staffLoginInventory","owner",{lumenOwnerProvisioned:true,email_verified:false},{uids:["owner"]});
 await x.tokenCall("listDepartmentChoices","owner",{lumenOwnerProvisioned:true,email_verified:false},{});
 await assert.rejects(x.tokenCall("staffLoginInventory","new",{lumenOwnerProvisioned:true},{uids:["owner"]}),/owner required/);
 await assert.rejects(x.tokenCall("listDepartmentChoices","new",{lumenOwnerProvisioned:true,email_verified:false},{}),/activation required/);
 await assert.rejects(x.tokenCall("listDepartmentChoices","new",{email_verified:false},{}),/activation required/);
 // A legacy verified account still uses existing credentials without a new verification request.
 await x.tokenCall("staffLoginInventory","otherOwner",{email_verified:true},{uids:["otherOwner"]});
});
test("login UI contains PIN activation and no email-verification action",()=>{
 const html=fs.readFileSync(path.resolve(__dirname,"../index.html"),"utf8"),app=fs.readFileSync(path.resolve(__dirname,"../assets/app.js"),"utf8");
 assert.match(html,/id="continue-activation"/);assert.match(html,/id="activation"/);assert.doesNotMatch(html,/Send verification email|id="verification"/);assert.doesNotMatch(app,/sendEmailVerification|Verify your email before accessing/);
});

test("director and explicitly privileged staff may claim using PIN only, but stay in onboarding",async()=>{
 const x=setup(),r=await x.call("createStaffWithPin","owner",{name:"Example Director",email:"director@example.test",activationPin:"0138",permissions:["governance.manage"],positions:["Director"],packet:{type:"none"}});
 assert.equal(r.activationKey,undefined);assert.equal(x.records.get("staffActivationPins/"+r.uid).requiresKey,false);
 await x.publicCall("claimStaffAccount",{email:"director@example.test",activationPin:"0138",password:"LongTestPassword1!"});
 assert.equal(x.records.get("members/"+r.uid).status,"onboarding");assert.equal(x.records.has("directory/"+r.uid),false);
 await assert.rejects(x.tokenCall("staffLoginInventory",r.uid,{lumenPinActivated:true},{uids:[r.uid]}),/owner required/);
});
test("old combined PIN/key records require owner reassignment and never consume failed attempts",async()=>{
 const x=setup(),ref="staffActivationPins/new",pin="1234",salt="legacy_salt",digest=require("node:crypto").scryptSync(pin+"|old-key",salt,32).toString("hex");
 await x.call("setStaffActivationPin","owner",{uid:"new",activationPin:pin});
 x.records.set(ref,{state:"ready",requiresKey:true,salt,digest,attempts:0});
 assert.equal((await x.call("staffAccountDetails","owner",{uid:"new"})).activation.requiresPinReset,true);
 const payload={email:"new@example.test",activationPin:pin,password:"LongTestPassword1!"};
 await assert.rejects(x.publicCall("claimStaffAccount",payload),/Activation could not/);assert.equal(x.records.get(ref).attempts,0);
 await x.call("setStaffActivationPin","owner",{uid:"new",activationPin:pin});
 assert.equal((await x.call("staffAccountDetails","owner",{uid:"new"})).activation.requiresPinReset,false);
 await x.publicCall("claimStaffAccount",payload);assert.equal(x.records.get(ref).state,"claimed");
});
test("activation form does not ask for a separate security key",()=>{
 const html=fs.readFileSync(path.resolve(__dirname,"../index.html"),"utf8"),app=fs.readFileSync(path.resolve(__dirname,"../assets/app.js"),"utf8");
 assert.doesNotMatch(html,/name="key"|Additional security key/);assert.doesNotMatch(app,/activationKey|Check your PIN and security key/);
});
