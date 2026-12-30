const {onCall,HttpsError}=require("firebase-functions/v2/https");
const {initializeApp}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
initializeApp();
const db=getFirestore(),auth=getAuth(),stamp=()=>FieldValue.serverTimestamp();
const permissions=["governance.read","governance.manage","governance.vote","executive.read","executive.issue","approvals.read","approvals.decide","channels.manage","announcements.write","tasks.assign","meetings.manage","personnel.read","personnel.manage","academy.manage","academy.grade","records.manage","reports.review","compliance.manage","audit.read"];
const bad=m=>{throw new HttpsError("invalid-argument",m)};
const options={region:"us-central1",maxInstances:2,timeoutSeconds:60};
async function owner(req){if(!req.auth)throw new HttpsError("unauthenticated","Authorized account required.");const m=(await db.doc("members/"+req.auth.uid).get()).data();if(m?.status!=="active"||!m.roles?.includes("owner")||!tokenIdentity(req.auth.token,m))throw new HttpsError("permission-denied","Active owner required.");return req.auth.uid}
async function checkOwner(tx,uid){const s=await tx.get(db.doc("members/"+uid));if(s.data()?.status!=="active"||!s.data()?.roles?.includes("owner"))throw new HttpsError("permission-denied","Owner access revoked.")}
function clean(v,n){if(typeof v!=="string"||!v.trim()||v.length>n)bad("Invalid text field.");return v.trim()}
function perms(v){if(!Array.isArray(v)||v.some(p=>!permissions.includes(p)))bad("Unknown permission.");return [...new Set(v)]}
function positions(v){if(!Array.isArray(v)||v.length>50)bad("Invalid appointments.");return [...new Set(v.map(p=>clean(p,150)))]}
function audit(tx,actor,target,action,extra={}){tx.create(db.collection("audit").doc(),{actorUid:actor,targetUid:target,action,at:stamp(),source:"trusted-callable",...extra})}
const {randomBytes}=require("node:crypto");
const pinAuth=require("./activation-pin");
const activationRef=uid=>db.doc("staffActivationPins/"+uid);
function issuedPin(pin,m,packet){return validated(()=>pinAuth.issue(pin,pinAuth.needsKey(m,packet)))}
const activationUnavailable=()=>new HttpsError("failed-precondition","Activation could not be completed. Check your details or contact your administrator.");
// PIN and trusted local owner provisioning establish identity without claiming email ownership.
function tokenIdentity(token,m){
 return !!m&&m.activationState!=="pending"&&(token?.email_verified===true||
  (m.activationState==="claimed"&&!m.roles?.includes("owner")&&token?.lumenPinActivated===true)||
  (m.activationState==="owner-provisioned"&&m.status==="active"&&m.roles?.includes("owner")&&token?.lumenOwnerProvisioned===true));
}
function authIdentity(u,m){return tokenIdentity({...u.customClaims,email_verified:!!u.emailVerified},m)}
async function verifiedUid(req){
 if(!req.auth)throw new HttpsError("unauthenticated","Authorized account required.");
 const m=(await db.doc("members/"+req.auth.uid).get()).data();
 if(!tokenIdentity(req.auth.token,m))throw new HttpsError("permission-denied","Account activation required.");
 return req.auth.uid;
}
const {validatePacket,validateSignature,readyForReview}=require("./onboarding-validation");
function validated(fn){try{return fn()}catch(e){bad(e.message)}}
const packetRef=uid=>db.doc("onboardingPackets/"+uid);
const {seed,makeMaster,issueMaster,date:packetDate}=require("./digital-packets");
const masterRef=type=>db.doc("digitalPacketMasters/"+type);
function digitalType(type){if(!["director","volunteer"].includes(type))bad("Invalid digital master type.");return type}
async function resolvePacket(input,read=ref=>ref.get()){
 if(!input?.digitalMaster)return validated(()=>validatePacket(input));const type=digitalType(input.type),snap=await read(masterRef(type));return validated(()=>issueMaster(snap.data(),input));
}
exports.getDigitalPacketMaster=onCall(options,async req=>{await owner(req);const type=digitalType(req.data?.type),snap=await masterRef(type).get();return {master:snap.exists?snap.data():null,draft:seed(type)};});
exports.publishDigitalPacketMaster=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},type=digitalType(d.type),ref=masterRef(type);if(d.authorized!==true)bad("Confirm authorized approval of the complete native digital master.");const expected=whole(d.expectedRevision,0,100000);return db.runTransaction(async tx=>{await checkOwner(tx,actor);const old=(await tx.get(ref)).data();if((old?.revision||0)!==expected)throw new HttpsError("aborted","Digital master changed; refresh and review the current version.");const master=validated(()=>makeMaster(type,d.bodies,expected+1,d.approvalReference));const record={...master,approvedBy:actor,approvedAt:stamp()};tx.create(ref.collection("versions").doc(String(master.revision)),record);tx.set(ref,record);audit(tx,actor,type,"onboarding.master.publish",{revision:master.revision});return {revision:master.revision};});
});
function packetValue(packet,actor){return {...packet,attempt:1,status:"pending",signedCount:0,assignedBy:actor,assignedAt:stamp(),reviewNote:""}}
function staffProvisionInput(d){
 const email=clean(d.email,254).toLowerCase(),name=clean(d.name,150);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||d.password!==undefined)bad("Use invitation-based account creation with a valid email.");
 if(!pinAuth.validPin(d.activationPin))bad("Enter exactly four activation PIN digits.");
 return {email,name,p:perms(d.permissions||[]),pos:positions(d.positions||[])};
}
// Read-only, owner-only preview. Every create still separately rechecks owner and packet revision.
exports.previewStaffInvites=onCall({...options,timeoutSeconds:120},async req=>{
 await owner(req);const rows=req.data?.invites;if(!Array.isArray(rows)||rows.length<1||rows.length>25)bad("Provide 1–25 invitations.");
 const counts=new Map();for(const row of rows){if(typeof row?.email==="string"){const e=row.email.trim().toLowerCase();counts.set(e,(counts.get(e)||0)+1)}}
 async function preview(d,index){
  try{
   if(!d||typeof d!=="object")bad("Invalid recipient.");
   const {email}=staffProvisionInput(d);
   if(counts.get(email)>1)bad("Duplicate email in this batch. Keep only one recipient.");
   if(d.packet?.type!=="none"&&!d.packet?.digitalMaster)bad("Bulk invitations require a published digital master or no packet.");
   await resolvePacket(d.packet);
   let u;try{u=await auth.getUserByEmail(email)}catch(e){if(e.code==="auth/user-not-found")return {index,status:"ready",message:"No existing login found. Ready to create."};return {index,status:"unknown",message:"Authentication lookup unavailable; do not create until checked."}}
   const m=(await db.doc("members/"+u.uid).get()).data();
   return {index,status:"existing",message:m?"Login and staff profile already exist. Skipped.":"Login exists without a staff profile. Inspect Authentication; skipped."};
  }catch(e){return {index,status:e instanceof HttpsError&&e.code==="invalid-argument"?"invalid":"unknown",message:e instanceof HttpsError&&e.code==="invalid-argument"?e.message:"Validation unavailable; review before retrying."}}
 }
 const results=[];for(let i=0;i<rows.length;i+=5)results.push(...await Promise.all(rows.slice(i,i+5).map((d,j)=>preview(d,i+j))));return {results};
});
exports.createStaff=onCall(options,async req=>{await owner(req);throw new HttpsError("failed-precondition","Refresh Lumen Connect and use PIN-based account creation.");});
exports.createStaffWithPin=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},{email,name,p,pos}=staffProvisionInput(d);const initialPacket=await resolvePacket(d.packet);const issued=issuedPin(d.activationPin,{permissions:p,positions:pos},initialPacket);
 let u;try{u=await auth.createUser({email,password:randomBytes(48).toString("base64url")+"aA1!",displayName:name,emailVerified:false,disabled:true})}catch(e){throw new HttpsError("failed-precondition",e.code==="auth/email-already-exists"?"Account email already exists.":"Account creation failed.")}
 try{await db.runTransaction(async tx=>{await checkOwner(tx,actor);const packet=await resolvePacket(d.packet,ref=>tx.get(ref));
  tx.create(db.doc("members/"+u.uid),{displayName:name,staffId:"LC-"+u.uid,status:"onboarding",roles:["staff"],permissions:p,positions:pos,departments:[],serviceType:"volunteer",activationState:"pending",packetRequired:!!packet,createdAt:stamp(),updatedAt:stamp()});
  tx.create(db.doc("onboarding/"+u.uid),{instructions:"Welcome to Lumen Connect. Review your assigned paperwork, instructions and Academy training. Organizational service is voluntary and uncompensated until further notice. Ask your onboarding coordinator about any questions before signing.",requirements:packet?"Complete every assigned form online.\nComplete assigned Academy training.\nAwait authorized personnel review.":"Complete assigned Academy training and any additional requirements from your coordinator.",manager:actor,updatedAt:stamp()});
  if(packet)tx.create(packetRef(u.uid),packetValue(packet,actor));tx.create(activationRef(u.uid),{...issued.record,issuedBy:actor,issuedAt:stamp()});audit(tx,actor,u.uid,"provision.staff",{permissions:p,packetType:packet?.type||"none"});
 })}catch(e){try{await auth.deleteUser(u.uid)}catch{}throw new HttpsError("internal","Provisioning failed; inspect Authentication for an orphan account before retrying.")}
 return {uid:u.uid,activationKey:issued.key,pinIssued:true,expiresAt:null};
});
exports.staffAccountDetails=onCall(options,async req=>{
 const actor=await owner(req),uid=id(req.data?.uid),m=(await db.doc("members/"+uid).get()).data();
 if(!m||m.roles?.includes("owner")&&uid!==actor)throw new HttpsError("permission-denied","Account unavailable.");
 const u=await auth.getUser(uid),activation=pinAuth.activationInfo((await activationRef(uid).get()).data());return {email:u.email||"",verified:u.emailVerified,identityVerified:authIdentity(u,m),disabled:u.disabled,lastSignIn:u.metadata.lastSignInTime||null,activation};
});
// Only the technical owner can issue/reset PINs for unclaimed onboarding accounts.
exports.setStaffActivationPin=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},uid=id(d.uid),u=await auth.getUser(uid),ref=activationRef(uid),memberRef=db.doc("members/"+uid);
 if(!pinAuth.validPin(d.activationPin))bad("Enter exactly four activation PIN digits.");
 if(uid===actor)bad("Owner accounts cannot be reset through activation.");
 const issued=await db.runTransaction(async tx=>{
  await checkOwner(tx,actor);const m=(await tx.get(memberRef)).data(),packet=(await tx.get(packetRef(uid))).data(),old=(await tx.get(ref)).data();
  if(m?.status!=="onboarding"||m.roles?.includes("owner")||m.accountDeletionState||m.activationState==="claimed"||(u.emailVerified&&m.activationState!=="pending"))bad("Only unclaimed onboarding staff can receive a PIN.");
  if(["processing","issuing"].includes(old?.state)&&Date.now()-old.startedAt<pinAuth.RECOVERY_MS)throw new HttpsError("failed-precondition","An activation request is in progress. Wait two minutes and refresh.");
  const next=issuedPin(d.activationPin,m,packet);
  tx.set(ref,{...next.record,state:"issuing",startedAt:Date.now(),issuedBy:actor,issuedAt:stamp()});tx.update(memberRef,{activationState:"pending",updatedAt:stamp()});audit(tx,actor,uid,"staff.pin.issue");return next;
 });
 // Disable any legacy setup login and invalidate old credentials before allowing a new claim.
 await auth.updateUser(uid,{disabled:true,password:randomBytes(48).toString("base64url")+"aA1!",emailVerified:false});
 await auth.revokeRefreshTokens(uid);
 const current=await auth.getUser(uid);const claims={...(current.customClaims||{})};delete claims.lumenPinActivated;await auth.setCustomUserClaims(uid,claims);
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const m=(await tx.get(memberRef)).data(),v=(await tx.get(ref)).data();if(m?.status!=="onboarding"||m.activationState!=="pending"||v?.salt!==issued.record.salt||v.state!=="issuing")throw activationUnavailable();tx.set(ref,{...issued.record,issuedBy:actor,issuedAt:stamp()})});
 return {activationKey:issued.key,pinIssued:true,expiresAt:null};
});
exports.revokeStaffActivationPin=onCall(options,async req=>{
 const actor=await owner(req),uid=id(req.data?.uid),ref=activationRef(uid);
 await db.runTransaction(async tx=>{
  await checkOwner(tx,actor);const m=(await tx.get(db.doc("members/"+uid))).data(),v=(await tx.get(ref)).data();
  if(m?.status!=="onboarding"||m.activationState!=="pending"||m.roles?.includes("owner")||!v||(["processing","issuing"].includes(v.state)&&Date.now()-v.startedAt<pinAuth.RECOVERY_MS))bad("Only pending PINs not currently processing can be revoked.");
  tx.set(ref,{state:"revoked",requiresKey:!!v.requiresKey,attempts:v.attempts||0,revokedAt:stamp()});audit(tx,actor,uid,"staff.pin.revoke");
 });return {ok:true};
});
exports.claimStaffAccount=onCall(options,async req=>{
 const d=req.data||{},email=typeof d.email==="string"?d.email.trim().toLowerCase():"",pin=d.activationPin,securityKey=typeof d.activationKey==="string"?d.activationKey.trim():"",password=d.password;
 if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||!pinAuth.validPin(pin)||securityKey.length>100||!pinAuth.validPassword(password))throw activationUnavailable();
 let u;try{u=await auth.getUserByEmail(email)}catch{throw activationUnavailable()}
 const uid=u.uid,ref=activationRef(uid),memberRef=db.doc("members/"+uid);
 const reservation=await db.runTransaction(async tx=>{
  const m=(await tx.get(memberRef)).data(),record=(await tx.get(ref)).data(),packet=(await tx.get(packetRef(uid))).data();
  if(m?.status!=="onboarding"||m.activationState!=="pending"||m.roles?.includes("owner")||m.accountDeletionState||!u.disabled||!record)return null;
  const outcome=pinAuth.check(record,pin,securityKey);
  if(outcome==="unavailable")return null;
  if(outcome!=="match"||pinAuth.needsKey(m,packet)&&!record.requiresKey){
   const attempts=record.attempts+1,state=attempts>=pinAuth.MAX_ATTEMPTS?"locked":"ready";tx.update(ref,{attempts,state});audit(tx,uid,uid,"staff.pin.failed",{locked:state==="locked"});return null;
  }
  tx.update(ref,{state:"processing",startedAt:Date.now()});return record.salt;
 });
 if(!reservation)throw activationUnavailable();
 // Pending membership blocks all prior sessions and callable/rules access until completion.
 // No password or PIN is persisted in plaintext, and email verification is not fabricated.
 try{
  await auth.updateUser(uid,{password,disabled:true});
  await auth.revokeRefreshTokens(uid);
  await auth.setCustomUserClaims(uid,{...(u.customClaims||{}),lumenPinActivated:true});
  await auth.updateUser(uid,{disabled:false});
  await db.runTransaction(async tx=>{
   const m=(await tx.get(memberRef)).data(),record=(await tx.get(ref)).data();
   if(m?.status!=="onboarding"||m.activationState!=="pending"||m.accountDeletionState||record?.state!=="processing"||record.salt!==reservation)throw activationUnavailable();
   tx.set(ref,{state:"claimed",requiresKey:record.requiresKey,attempts:record.attempts,claimedAt:stamp()});
   tx.update(memberRef,{activationState:"claimed",updatedAt:stamp()});audit(tx,uid,uid,"staff.pin.claim");
  });
 }catch{
  // A partially completed claim remains blocked by pending membership. Owner can reissue after the recovery window.
  try{const state=(await db.doc("members/"+uid).get()).data();if(state?.activationState==="claimed")return {ok:true};await auth.updateUser(uid,{disabled:true})}catch{}
  throw activationUnavailable();
 }
 return {ok:true};
});
// Owner-only reconciliation of actual Authentication logins with institutional membership.
const invitationRef=uid=>db.doc("staffInvitationStatus/"+uid);
function identityInfo(u){return {uid:u.uid,email:u.email||"",displayName:u.displayName||"",verified:!!u.emailVerified,disabled:!!u.disabled,createdAt:u.metadata?.creationTime||null,lastSignIn:u.metadata?.lastSignInTime||null}}
function isoTime(t){try{const d=t?.toDate?.()??(typeof t==="number"?new Date(t):null);return d&&Number.isFinite(+d)?d.toISOString():null}catch{return null}}
function invitationInfo(v){if(!v)return null;return {outcome:v.outcome,purpose:v.purpose,errorCode:v.errorCode||"",recordedAt:isoTime(v.recordedAt),source:"owner-client-report"}}
async function getMany(paths){const result=[];for(let i=0;i<paths.length;i+=100){const refs=paths.slice(i,i+100).map(path=>db.doc(path));result.push(...await db.getAll(...refs))}return result}
exports.staffLoginInventory=onCall({...options,timeoutSeconds:120},async req=>{
 const actor=await owner(req),d=req.data||{};if(!Array.isArray(d.uids)||d.uids.length>300)bad("Provide up to 300 staff record IDs.");const ids=[...new Set(d.uids.map(id))];
 const memberSnaps=await getMany(ids.map(uid=>"members/"+uid)),members=new Map(memberSnaps.filter(s=>s.exists).map(s=>[s.id,s.data()]));
 const eligible=ids.filter(uid=>members.has(uid)&&(!members.get(uid).roles?.includes("owner")||uid===actor)),found=new Map();
 for(let i=0;i<eligible.length;i+=100){const result=await auth.getUsers(eligible.slice(i,i+100).map(uid=>({uid})));for(const u of result.users)found.set(u.uid,u)}
 const invitationSnaps=await getMany(eligible.map(uid=>"staffInvitationStatus/"+uid)),invites=new Map(invitationSnaps.filter(s=>s.exists).map(s=>[s.id,invitationInfo(s.data())]));
 const pinSnaps=await getMany(eligible.map(uid=>"staffActivationPins/"+uid)),pins=new Map(pinSnaps.filter(s=>s.exists).map(s=>[s.id,pinAuth.activationInfo(s.data())]));
 const identities=ids.filter(uid=>members.has(uid)).map(uid=>!eligible.includes(uid)?{uid,restricted:true}:found.has(uid)?{...identityInfo(found.get(uid)),identityVerified:authIdentity(found.get(uid),members.get(uid)),exists:true,invitation:invites.get(uid)||null,activation:pins.get(uid)||null}:{uid,exists:false,invitation:invites.get(uid)||null});
 // Check exact member documents for Authentication users outside the visible staff page,
 // rather than incorrectly marking profiles beyond the application's list limit as orphaned.
 const scan=await auth.listUsers(500),unknown=scan.users.filter(u=>!members.has(u.uid)),outside=await getMany(unknown.filter(u=>typeof u.uid==="string"&&u.uid.length<=128&&!u.uid.includes("/")).map(u=>"members/"+u.uid)),existing=new Set(outside.filter(s=>s.exists).map(s=>s.id));
 const authOnly=unknown.filter(u=>!existing.has(u.uid)).map(identityInfo);
 return {identities,authOnly,authScanned:scan.users.length,authScanLimited:!!scan.pageToken};
});
exports.lookupStaffLogin=onCall(options,async req=>{
 const actor=await owner(req),email=clean(req.data?.email,254).toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email))bad("Enter a valid email address.");
 let u;try{u=await auth.getUserByEmail(email)}catch(e){if(e.code==="auth/user-not-found")return {found:false};throw new HttpsError("unavailable","Unable to check Authentication. No conclusion can be drawn.")}
 const m=(await db.doc("members/"+u.uid).get()).data();if(m?.roles?.includes("owner")&&u.uid!==actor)return {found:true,restricted:true,hasProfile:true};
 const v=(await invitationRef(u.uid).get()).data();return {found:true,identity:identityInfo(u),hasProfile:!!m,status:m?.status||null,accountDeletionState:m?.accountDeletionState||null,invitation:invitationInfo(v)};
});
exports.recordStaffSetupEmailAttempt=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},uid=id(d.uid),email=clean(d.email,254).toLowerCase();if(!["requested","failed"].includes(d.outcome)||!["setup","reset"].includes(d.purpose))bad("Invalid email request report.");
 const u=await auth.getUser(uid);if((u.email||"").toLowerCase()!==email)bad("Authentication email changed. Refresh before recording an email request.");
 const errorCode=d.outcome==="failed"?(typeof d.errorCode==="string"&&/^auth\/[a-z0-9-]{1,100}$/.test(d.errorCode)?d.errorCode:"unknown"):"";
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const m=(await tx.get(db.doc("members/"+uid))).data();if(!m||m.accountDeletionState==="deleted"||m.status==="separated"||(m.roles?.includes("owner")&&uid!==actor))throw new HttpsError("permission-denied","Staff account unavailable.");
  tx.set(invitationRef(uid),{outcome:d.outcome,purpose:d.purpose,errorCode,recordedAt:stamp(),reportedBy:actor,source:"owner-client-report"});audit(tx,actor,uid,"staff.email.request.report",{outcome:d.outcome,purpose:d.purpose,errorCode,source:"owner-client-report"});
 });return {ok:true};
});
const {eligibleMember,validatePreferences,validateCurrentRequest,validateDepartmentDecision,canDeleteAccount,recentlyAuthenticated}=require("./personnel-validation");
const requestRef=uid=>db.doc("departmentRequests/"+uid);
exports.listDepartmentChoices=onCall(options,async req=>{
 const uid=await verifiedUid(req),m=(await db.doc("members/"+uid).get()).data();if(!eligibleMember(m))throw new HttpsError("permission-denied","Account unavailable.");
 const snap=await db.collection("departments").limit(301).get();return {departments:snap.docs.slice(0,300).map(d=>({id:d.id,name:d.data().name||"Department",description:d.data().description||"",assigned:d.data().members?.includes(uid)||d.data().lead===uid})),limited:snap.size>300};
});
exports.submitDepartmentRequest=onCall(options,async req=>{
 const uid=await verifiedUid(req),d=req.data||{},ids=validated(()=>validatePreferences(d.preferences)),reason=clean(d.reason,2000),ref=requestRef(uid),requestId=db.collection("departmentRequests").doc().id;
 await db.runTransaction(async tx=>{const m=(await tx.get(db.doc("members/"+uid))).data(),prior=(await tx.get(ref)).data();if(!eligibleMember(m))throw new HttpsError("permission-denied","Account unavailable.");if(prior?.status==="pending")throw new HttpsError("failed-precondition","You already have a pending request. Withdraw it before submitting another.");
  const departments=await Promise.all(ids.map(v=>tx.get(db.doc("departments/"+v))));if(departments.some(v=>!v.exists))bad("A selected department no longer exists. Refresh your choices.");if(departments.some(v=>v.data().members?.includes(uid)||v.data().lead===uid))bad("You are already assigned to a selected department.");
  if(prior)tx.create(ref.collection("history").doc(prior.requestId),prior);
  tx.set(ref,{requestId,requesterUid:uid,requesterName:m.displayName,preferences:departments.map(v=>({id:v.id,name:v.data().name||"Department"})),reason,status:"pending",submittedAt:stamp()});audit(tx,uid,uid,"department.request.submit",{requestId});
 });return {ok:true,requestId};
});
exports.withdrawDepartmentRequest=onCall(options,async req=>{
 const uid=await verifiedUid(req),requestId=id(req.data?.requestId),ref=requestRef(uid);
 await db.runTransaction(async tx=>{const m=(await tx.get(db.doc("members/"+uid))).data(),record=(await tx.get(ref)).data();if(!eligibleMember(m))throw new HttpsError("permission-denied","Account unavailable.");validated(()=>validateCurrentRequest(record,requestId));tx.update(ref,{status:"withdrawn",reviewedAt:stamp(),reviewedBy:uid,reviewNote:"Withdrawn by requester."});audit(tx,uid,uid,"department.request.withdraw",{requestId});});return {ok:true};
});
exports.reviewDepartmentRequest=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},uid=id(d.uid),requestId=id(d.requestId),decision=d.decision,note=clean(d.note,2000),departmentId=decision==="approved"?id(d.departmentId):"",ref=requestRef(uid);
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const memberRef=db.doc("members/"+uid),m=(await tx.get(memberRef)).data(),record=(await tx.get(ref)).data();validated(()=>validateDepartmentDecision(record,requestId,decision,departmentId));if(decision==="approved"&&!eligibleMember(m))throw new HttpsError("failed-precondition","Requester is no longer eligible. Departed members cannot be assigned.");
  let approvedDepartment=null;if(decision==="approved"){const deptRef=db.doc("departments/"+departmentId),dept=(await tx.get(deptRef)).data();if(!dept)bad("The requested department no longer exists. Decline or select another requested department.");const members=[...new Set([...(dept.members||[]),uid])];if(members.length>100)bad("Department membership is at capacity (100). Choose another department.");const existing=await tx.get(db.collection("departments").where("members","array-contains",uid).limit(201));if(existing.size>200)bad("Review existing department memberships before placing this member.");const labels=[...new Set([...(m.departments||[]),...existing.docs.map(v=>v.data().name||"Department"),dept.name||"Department"])];
   // Membership is authoritative on the department record; profile/directory labels are synchronized here.
   tx.update(deptRef,{members,updatedAt:stamp()});tx.update(memberRef,{departments:labels,updatedAt:stamp()});if(m.status==="active")tx.set(db.doc("directory/"+uid),{displayName:m.displayName,staffId:m.staffId,positions:m.positions||[],departments:labels});approvedDepartment={id:departmentId,name:dept.name||"Department"};
  }
  tx.update(ref,{status:decision,reviewedBy:actor,reviewedAt:stamp(),reviewNote:note,approvedDepartment});audit(tx,actor,uid,"department.request."+decision,{requestId,departmentId});
 });return {ok:true};
});
exports.deleteStaffAccount=onCall({...options,timeoutSeconds:120},async req=>{
 const actor=await owner(req),d=req.data||{},uid=id(d.uid),reason=clean(d.reason,8000);if(d.confirmation!=="DELETE"||typeof d.expectedStaffId!=="string")bad("Complete the deletion confirmation.");if(!recentlyAuthenticated(req.auth.token.auth_time))throw new HttpsError("failed-precondition","For account deletion, sign out and sign in again, then retry within 15 minutes.");
 const memberRef=db.doc("members/"+uid),ref=requestRef(uid);
 // Revoke all workspace access first. Retain the person as a separated archival record; Auth deletion is retryable.
 const result=await db.runTransaction(async tx=>{await checkOwner(tx,actor);const m=(await tx.get(memberRef)).data();const needsDelete=validated(()=>canDeleteAccount(actor,uid,m));if(m.staffId!==d.expectedStaffId)bad("Account identity changed. Refresh and confirm again.");if(!needsDelete)return "deleted";if(m.accountDeletionState==="pending")return "pending";
  const [leads,members,request]=await Promise.all([tx.get(db.collection("departments").where("lead","==",uid).limit(1)),tx.get(db.collection("departments").where("members","array-contains",uid).limit(201)),tx.get(ref)]);
  if(!leads.empty)bad("Reassign this person's department leadership in Departments before deleting their account.");if(members.size>200)bad("Too many department memberships. Remove memberships manually before retrying.");
  for(const dep of members.docs)tx.update(dep.ref,{members:dep.data().members.filter(v=>v!==uid),updatedAt:stamp()});
  tx.update(memberRef,{status:"separated",roles:["staff"],permissions:[],positions:[],departments:[],accountDeletionState:"pending",updatedAt:stamp()});tx.delete(db.doc("directory/"+uid));if(request.data()?.status==="pending")tx.update(ref,{status:"cancelled",reviewedBy:actor,reviewedAt:stamp(),reviewNote:"Account removed."});
  tx.create(db.collection("personnelCases").doc(uid).collection("actions").doc(),{action:"delete-account",reason,previousStatus:m.status,nextStatus:"separated",actorUid:actor,at:stamp(),source:"trusted-callable"});audit(tx,actor,uid,"staff.delete.request",{previousStatus:m.status});return "pending";
 });if(result==="deleted")return {ok:true};
 try{await auth.deleteUser(uid)}catch(e){if(e.code!=="auth/user-not-found")throw new HttpsError("internal","Workspace access was revoked, but login deletion could not be confirmed. Retry account deletion; do not create another account yet.");}
 await db.runTransaction(async tx=>{const m=(await tx.get(memberRef)).data();if(m?.accountDeletionState==="deleted")return;if(m?.accountDeletionState!=="pending"||m.status!=="separated")throw new HttpsError("failed-precondition","Account deletion needs authorized recovery review.");tx.update(memberRef,{accountDeletionState:"deleted",accountDeletedAt:stamp(),updatedAt:stamp()});audit(tx,actor,uid,"staff.delete.complete");});return {ok:true};
});
exports.saveOnboardingTemplate=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},name=clean(d.name,150),packet=validated(()=>validatePacket(d.packet));if(!packet)bad("Choose a packet.");
 const ref=db.collection("onboardingTemplates").doc();await db.runTransaction(async tx=>{await checkOwner(tx,actor);tx.create(ref,{name,packet,createdAt:stamp(),createdBy:actor});audit(tx,actor,ref.id,"onboarding.template.create")});return {id:ref.id};
});
exports.assignOnboardingPacket=onCall(options,async req=>{
 const actor=await owner(req),uid=id(req.data?.uid),self=uid===actor;if(self&&req.data?.packet?.digitalMaster!==true)bad("Self-assignment requires an authorized digital master.");
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const ref=db.doc("members/"+uid),m=(await tx.get(ref)).data(),prior=await tx.get(packetRef(uid)),packet=await resolvePacket(req.data?.packet,r=>tx.get(r));if(!packet)bad("Choose required paperwork.");
  if(!m||(!self&&m.roles?.includes("owner"))||!["active","onboarding"].includes(m.status)||prior.exists)throw new HttpsError("failed-precondition","Available only for eligible members without an existing packet.");
  tx.create(packetRef(uid),packetValue(packet,actor));if(!self)tx.update(ref,{packetRequired:true,updatedAt:stamp()});audit(tx,actor,uid,"onboarding.packet.assign",{packetType:packet.type,selfAssigned:self});
 });return {ok:true};
});
// Correct an issued pending packet without replacing any prior signatures or review records.
exports.reissueOnboardingPacket=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},uid=id(d.uid),reason=clean(d.reason,2000),ref=packetRef(uid);
 if(d.packet?.digitalMaster!==true)bad("Select an authorized digital master for reissue.");
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const member=(await tx.get(db.doc("members/"+uid))).data(),prior=(await tx.get(ref)).data(),packet=await resolvePacket(d.packet,r=>tx.get(r));
  if(!["active","onboarding"].includes(member?.status)||(member.roles?.includes("owner")&&uid!==actor)||prior?.status!=="pending"||prior.attempt!==d.expectedAttempt)throw new HttpsError("failed-precondition","Only the current pending packet is eligible for reissue.");
  tx.create(ref.collection("assignmentHistory").doc(String(prior.attempt)),{...prior,supersededAt:stamp(),supersededBy:actor,reissueReason:reason});
  tx.set(ref,{...packetValue(packet,actor),attempt:prior.attempt+1,reissueReason:reason});audit(tx,actor,uid,"onboarding.packet.reissue",{priorAttempt:prior.attempt,attempt:prior.attempt+1,reason,selfReissued:uid===actor});
 });return {ok:true};
});
exports.signOnboardingForm=onCall(options,async req=>{
 const uid=await verifiedUid(req),d=req.data||{},ref=packetRef(uid);
 return db.runTransaction(async tx=>{const m=(await tx.get(db.doc("members/"+uid))).data(),p=(await tx.get(ref)).data();
  if(!["active","onboarding"].includes(m?.status)||!p||p.status!=="pending"||d.attempt!==p.attempt)throw new HttpsError("failed-precondition","Packet unavailable or changed; refresh.");
  const form=p.forms.find(f=>f.id===d.formId);if(!form)bad("Unknown form.");const target=ref.collection("submissions").doc(p.attempt+"-"+form.id),prior=await tx.get(target);
  if(prior.exists)return {ok:true,alreadySigned:true};const v=validated(()=>validateSignature(form,d));
  tx.create(target,{...v,uid,formId:form.id,attempt:p.attempt,form,email:req.auth.token.email||"",signedAt:stamp()});tx.update(ref,{signedCount:(p.signedCount||0)+1});audit(tx,uid,uid,"onboarding.form.sign",{formId:form.id,attempt:p.attempt});return {ok:true};
 });
});
exports.reviewOnboardingPacket=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},uid=id(d.uid),ref=packetRef(uid),attempt=whole(d.attempt,1,100000),note=clean(d.note,8000);if(uid===actor)bad("Self-review is prohibited.");
 if(!["approve","return"].includes(d.decision))bad("Invalid review decision.");
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const m=(await tx.get(db.doc("members/"+uid))).data(),p=(await tx.get(ref)).data(),subs=await tx.get(ref.collection("submissions").where("attempt","==",attempt));
  if(!["active","onboarding"].includes(m?.status)||!p||p.status!=="pending"||p.attempt!==d.attempt)throw new HttpsError("failed-precondition","Packet changed or no longer available.");
  const signed=subs.docs.map(s=>s.data());if(!readyForReview(p,signed))bad("Every required form must be signed before review.");
  if(d.decision==="return"){tx.create(ref.collection("reviews").doc(String(p.attempt)),{attempt:p.attempt,decision:"returned",note,reviewedBy:actor,reviewedAt:stamp()});tx.update(ref,{attempt:p.attempt+1,signedCount:0,reviewNote:note});}
  else {if(d.authorized!==true)bad("Confirm authorized review and any necessary independent conflict review.");const agreement=p.forms.some(f=>f.kind==="agreement");const countersignature=agreement?clean(d.countersignature,150):"";const authorityReference=agreement?clean(d.authorityReference,500):"";
   let confirmation={};if(p.digitalMasterRevision&&p.type==="director"){if(d.representativeConsent!==true)bad("Authorized representative electronic signature consent is required.");confirmation={representativeCapacity:clean(d.representativeCapacity,200),confirmationDate:validated(()=>packetDate(d.confirmationDate,"confirmation date")),representativeConsent:true,digitalMasterRevision:p.digitalMasterRevision};}
   const review={attempt:p.attempt,decision:"approved",note,reviewedBy:actor,reviewedAt:stamp(),countersignature,authorityReference,...confirmation};tx.create(ref.collection("reviews").doc(String(p.attempt)),review);tx.update(ref,{status:"approved",reviewNote:note,approvedAt:stamp(),approvedBy:actor});}
  audit(tx,actor,uid,"onboarding.packet."+d.decision,{attempt:p.attempt});
 });return {ok:true};
});
// An active owner may complete their own native packet in both capacities.
// This is explicitly self-certification, not independent review or legal confirmation.
exports.countersignOwnOnboardingPacket=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},ref=packetRef(actor),attempt=whole(d.attempt,1,100000);
 if(d.uid!==undefined&&d.uid!==actor)bad("This action is only for your own paperwork.");
 if(d.authorized!==true||d.selfAcknowledged!==true||d.representativeConsent!==true)bad("Confirm actual authority, dual-capacity execution and electronic signature consent.");
 const note=clean(d.note,8000),countersignature=clean(d.countersignature,150),authorityReference=clean(d.authorityReference,500),representativeCapacity=clean(d.representativeCapacity,200),confirmationDate=validated(()=>packetDate(d.confirmationDate,"completion date"));
 await db.runTransaction(async tx=>{
  await checkOwner(tx,actor);const p=(await tx.get(ref)).data(),subs=await tx.get(ref.collection("submissions").where("attempt","==",attempt));
  if(!p||!p.digitalMasterRevision||!["director","volunteer"].includes(p.type)||p.status!=="pending"||p.attempt!==attempt)throw new HttpsError("failed-precondition","Only your current pending digital packet can be self-certified.");
  const signed=subs.docs.map(s=>s.data());if(!readyForReview(p,signed))bad("Sign every required form before self-certification.");
  const disclosed=signed.some(s=>s.conflict==="disclosed");if(disclosed&&(typeof d.conflictReference!=="string"||!d.conflictReference.trim()))bad("Document conflict handling and any required separate determination before completing.");const conflictReference=disclosed?clean(d.conflictReference,2000):"";
  const record={attempt,decision:"self-certified",reviewMode:"owner-self-certified",independentReview:false,selfAcknowledged:true,authorized:true,note,reviewedBy:actor,reviewedAt:stamp(),countersignature,authorityReference,representativeCapacity,confirmationDate,representativeConsent:true,digitalMasterRevision:p.digitalMasterRevision,conflictDisclosed:disclosed,conflictReference};
  tx.create(ref.collection("reviews").doc(String(attempt)),record);
  tx.update(ref,{status:"approved",reviewMode:record.reviewMode,reviewNote:note,approvedAt:stamp(),approvedBy:actor});
  audit(tx,actor,actor,"onboarding.packet.self-certify",{attempt,reviewMode:record.reviewMode,independentReview:false,conflictDisclosed:disclosed});
 });return {ok:true};
});
exports.activateStaff=onCall(options,async req=>{
 const actor=await owner(req),uid=id(req.data?.uid),reason=clean(req.data?.reason,8000),u=await auth.getUser(uid);if(u.disabled)bad("Account must be verified and enabled.");
 await db.runTransaction(async tx=>{await checkOwner(tx,actor);const ref=db.doc("members/"+uid),m=(await tx.get(ref)).data(),p=(await tx.get(packetRef(uid))).data(),plan=await tx.get(db.doc("onboarding/"+uid)),ack=await tx.get(db.doc("onboarding/"+uid+"/acknowledgments/receipt")),assigned=await tx.get(db.collection("trainingAssignments").where("learner","==",uid)),schedules=await tx.get(db.collection("academySchedules").where("frequency","==","onboarding"));
  if(m?.status!=="onboarding"||m.roles?.includes("owner"))bad("Only onboarding staff can be activated here.");
  if(!authIdentity(u,m))bad("Account identity must be verified before workspace activation.");
  if((m.packetRequired||p)&&p?.status!=="approved")bad("Required paperwork must be approved first.");
  if(!plan.exists||!ack.exists||!ack.data().version?.isEqual(plan.data().updatedAt))bad("The current onboarding plan must be acknowledged.");
  if(assigned.docs.some(a=>!["passed","cancelled"].includes(a.data().status)))bad("Training assignments remain unresolved.");
  for(const s of schedules.docs){const v=s.data();if(v.enabled&&v.start.toMillis()<=Date.now()&&!assigned.docs.some(a=>a.data().schedule===s.id&&a.data().status==="passed"))bad("Standing onboarding course must be assigned and passed.");}
  tx.update(ref,{status:"active",updatedAt:stamp()});tx.set(db.doc("directory/"+uid),{displayName:m.displayName,staffId:m.staffId,positions:m.positions||[],departments:m.departments||[]});
  tx.create(db.collection("personnelCases").doc(uid).collection("actions").doc(),{action:"activate",reason,previousStatus:"onboarding",nextStatus:"active",actorUid:actor,at:stamp(),source:"trusted-callable"});audit(tx,actor,uid,"staff.activate");
 });return {ok:true};
});
exports.updateStaff=onCall(options,async req=>{const actor=await owner(req),d=req.data||{},uid=clean(d.uid,128),p=perms(d.permissions),pos=positions(d.positions);if(uid.includes("/"))bad("Invalid account.");await db.runTransaction(async tx=>{await checkOwner(tx,actor);const ref=db.doc("members/"+uid),s=await tx.get(ref),m=s.data();if(!m||m.status==="separated")throw new HttpsError("failed-precondition","Account unavailable.");if(m.roles?.includes("owner")&&uid!==actor)throw new HttpsError("permission-denied","Cannot modify another owner.");if(d.expectedPermissions!==undefined||d.expectedPositions!==undefined){if(!Array.isArray(d.expectedPermissions)||!Array.isArray(d.expectedPositions)||JSON.stringify(d.expectedPermissions)!==JSON.stringify(m.permissions||[])||JSON.stringify(d.expectedPositions)!==JSON.stringify(m.positions||[]))throw new HttpsError("aborted","Account authority changed since opening the editor. Close, refresh and review again.");}tx.update(ref,{permissions:p,positions:pos,updatedAt:stamp()});if(m.status==="active")tx.set(db.doc("directory/"+uid),{displayName:m.displayName,staffId:m.staffId,positions:pos,departments:m.departments||[]});audit(tx,actor,uid,"staff.authority.update",{previousPermissions:m.permissions||[],permissions:p,positions:pos})});return {ok:true}});

const {onSchedule}=require("firebase-functions/v2/scheduler");
const {createHash}=require("node:crypto");
const key=(...parts)=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
async function academyActor(req){await verifiedUid(req);const p=(await db.doc("members/"+req.auth.uid).get()).data();if(p?.status!=="active"||!(p.roles?.includes("owner")||p.permissions?.includes("academy.manage")))throw new HttpsError("permission-denied","Academy authority required.");return req.auth.uid}
function id(v){if(typeof v!=="string"||!v||v.length>128||v.includes("/"))bad("Invalid identifier.");return v}
function whole(v,min,max){if(!Number.isInteger(v)||v<min||v>max)bad("Invalid number.");return v}
function curriculum(d){if(!Array.isArray(d.modules)||!d.modules.length||d.modules.length>20)bad("Use 1–20 modules.");let count=0;const modules=d.modules.map(m=>{if(!Array.isArray(m.lessons)||!m.lessons.length||m.lessons.length>20)bad("Each module needs 1–20 lessons.");return {title:clean(m.title,180),check:validateCheck(m.check),lessons:m.lessons.map(l=>{count++;return {title:clean(l.title,180),body:clean(l.body,20000)}})}});if(count>80||Buffer.byteLength(JSON.stringify(modules))>450000)bad("Course exceeds 80 lessons or the content size limit.");if(!Array.isArray(d.questions)||d.questions.length>30)bad("Use at most 30 assessment questions.");return {title:clean(d.title,180),code:clean(d.code,50),description:typeof d.description==="string"?d.description.slice(0,4000):"",modules,questions:d.questions.map(q=>clean(q,400)),passing:whole(d.passing,0,100),status:d.status==="published"?"published":d.status==="archived"?"archived":"draft",updatedAt:stamp()}}
exports.saveAcademyCourse=onCall(options,async req=>{const actor=await academyActor(req),d=req.data||{},v=curriculum(d),ref=d.id?db.collection("academyCourses").doc(id(d.id)):db.collection("academyCourses").doc();await db.runTransaction(async tx=>{const old=await tx.get(ref);if(d.id&&!old.exists)bad("Course no longer exists.");tx.set(ref,{...v,revision:(old.data()?.revision||0)+1,updatedBy:actor});audit(tx,actor,ref.id,"academy.course.save")});return {id:ref.id}});
// Delete from either library, preserve the original course and all issued assignment snapshots.
exports.deleteAcademyCourse=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},courseId=id(d.course),reason=clean(d.reason,1000);
 if(!["current","legacy"].includes(d.source)||d.confirmation!=="DELETE"||d.acknowledged!==true)bad("Confirm course deletion and its effect on schedules.");
 const ref=db.doc((d.source==="legacy"?"courses/":"academyCourses/")+courseId),archive=db.doc("academyDeletedCourses/"+d.source+"/entries/"+courseId);
 return db.runTransaction(async tx=>{
  await checkOwner(tx,actor);
  const snap=await tx.get(ref),prior=await tx.get(archive);
  if(!snap.exists){if(prior.exists)return {ok:true,alreadyDeleted:true};throw new HttpsError("not-found","Course not found.");}
  const c=snap.data();if(prior.exists)throw new HttpsError("failed-precondition","A deletion record already exists for this course. Contact the custodian.");
  if(d.expectedTitle!==c.title||d.expectedCode!==c.code||(d.source==="current"?d.expectedRevision!==(c.revision??null):d.expectedUpdatedAt!==(c.updatedAt?.toMillis?.()??null)))throw new HttpsError("aborted","Course changed. Refresh and review before deleting.");
  const schedules=d.source==="current"?await tx.get(db.collection("academySchedules").where("course","==",courseId).limit(201)):null;
  if(schedules?.size>200)throw new HttpsError("failed-precondition","More than 200 related schedules; contact the custodian before deletion.");
  // Schedules retain release history but cannot be resumed after their course is removed.
  for(const schedule of schedules?.docs||[])tx.update(schedule.ref,{enabled:false,courseDeletedAt:stamp(),deletedCourseTitle:c.title,deletedCourseCode:c.code,courseDeletedBy:actor});
  tx.create(archive,{course:c,source:d.source,deletedAt:stamp(),deletedBy:actor,reason});
  tx.delete(ref);
  audit(tx,actor,courseId,"academy.course.delete",{courseSource:d.source,courseTitle:c.title,courseCode:c.code,reason,schedulesRetired:schedules?.size||0});
  return {ok:true,schedulesRetired:schedules?.size||0};
 });
});
function scheduleData(d){const frequency=d.frequency;if(!["once","monthly","quarterly","annual","onboarding"].includes(frequency))bad("Invalid frequency.");const scope=d.scope;if(!["selected","active","onboarding","department"].includes(scope))bad("Invalid audience.");if(frequency==="onboarding"&&scope!=="onboarding")bad("Onboarding schedules require the onboarding audience.");let selected=[];if(scope==="selected"){if(!Array.isArray(d.selected)||!d.selected.length||d.selected.length>200)bad("Select 1–200 staff.");selected=[...new Set(d.selected.map(id))]}const start=new Date(d.start);if(!Number.isFinite(+start))bad("Invalid start date.");return {course:id(d.course),frequency,scope,selected,department:scope==="department"?id(d.department):"",start,nextRun:start,dueDays:whole(d.dueDays,1,365),enabled:true}}
exports.saveAcademySchedule=onCall(options,async req=>{const actor=await academyActor(req),v=scheduleData(req.data||{}),ref=db.collection("academySchedules").doc();await db.runTransaction(async tx=>{const c=await tx.get(db.doc("academyCourses/"+v.course));if(c.data()?.status!=="published")bad("Publish the course before scheduling.");tx.create(ref,{...v,createdBy:actor,createdAt:stamp()});audit(tx,actor,ref.id,"academy.schedule.create")});return {id:ref.id}});
exports.toggleAcademySchedule=onCall(options,async req=>{const actor=await academyActor(req),d=req.data||{},ref=db.doc("academySchedules/"+id(d.id));if(typeof d.enabled!=="boolean")bad("Invalid status.");await db.runTransaction(async tx=>{const s=await tx.get(ref);if(!s.exists)bad("Schedule missing.");if(d.enabled){const course=await tx.get(db.doc("academyCourses/"+id(s.data().course)));if(s.data().courseDeletedAt||course.data()?.status!=="published")throw new HttpsError("failed-precondition","The course is deleted or no longer published. Create a schedule for an available course.");}if(d.enabled&&s.data().frequency==="once"&&s.data().lastRun&&!s.data().lastError)throw new HttpsError("failed-precondition","One-time schedule already completed. Create a new schedule to assign again.");tx.update(ref,{enabled:d.enabled});audit(tx,actor,ref.id,"academy.schedule.toggle",{enabled:d.enabled})});return {ok:true}});
function nextDate(start,frequency,now){if(frequency==="onboarding")return new Date(+now+86400000);const step={monthly:1,quarterly:3,annual:12}[frequency];if(!step)return null;const anchor=start.getUTCDate();let n=0,candidate;do{n+=step;candidate=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+n,1,start.getUTCHours(),start.getUTCMinutes()));const last=new Date(Date.UTC(candidate.getUTCFullYear(),candidate.getUTCMonth()+1,0)).getUTCDate();candidate.setUTCDate(Math.min(anchor,last))}while(candidate<=now);return candidate}
async function executeSchedule(ref,now){const s=(await ref.get()).data();if(!s?.enabled||s.nextRun.toDate()>now)return 0;if(s.frequency==="once"&&s.lastRun&&!s.lastError){await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(current?.enabled&&current.frequency==="once"&&current.lastRun&&!current.lastError)tx.update(ref,{enabled:false})});return 0}const actor=(await db.doc("members/"+s.createdBy).get()).data();if(actor?.status!=="active"||!(actor.roles?.includes("owner")||actor.permissions?.includes("academy.manage"))){await ref.update({enabled:false,lastError:"Creator no longer authorized"});return 0}const course=(await db.doc("academyCourses/"+s.course).get()).data();if(course?.status!=="published"){await ref.update({enabled:false,lastError:"Course not published"});return 0}let people;if(s.scope==="selected"){people=await db.getAll(...s.selected.map(u=>db.doc("members/"+u)))}else if(s.scope==="department"){const dep=(await db.doc("departments/"+s.department).get()).data();people=dep?.members?.length?await db.getAll(...dep.members.map(u=>db.doc("members/"+u))):[]}else {const q=await db.collection("members").where("status","==",s.scope==="onboarding"?"onboarding":"active").limit(501).get();if(q.size>500)throw Error("Audience exceeds 500; use smaller selected groups.");people=q.docs}let n=0;const occurrence=s.frequency==="onboarding"?"onboarding":s.nextRun.toMillis();for(const p of people){if(!["active","onboarding"].includes(p.data()?.status))continue;if(s.frequency==="onboarding"&&p.data().status!=="onboarding")continue;const a=db.collection("trainingAssignments").doc(key(ref.id,p.id,occurrence));await db.runTransaction(async tx=>{const old=await tx.get(a),current=await tx.get(p.ref),schedule=await tx.get(ref),deleted=await tx.get(db.doc("academyDeletedAssignments/"+a.id)),available=await tx.get(db.doc("academyCourses/"+s.course));if(old.exists||deleted.exists||available.data()?.status!=="published"||!schedule.data()?.enabled||!["active","onboarding"].includes(current.data()?.status)||(s.frequency==="onboarding"&&current.data()?.status!=="onboarding"))return;tx.create(a,{learner:p.id,course:s.course,title:course.title,code:course.code,lesson:"",modules:course.modules.map(m=>({...m,check:{required:!!m.check?.required,passing:m.check?.passing??80,questions:(m.check?.questions||[]).map(({prompt,type,options})=>({prompt,type,options}))}})),questions:course.questions,passing:course.passing,courseRevision:course.revision,schedule:ref.id,due:new Date(+now+s.dueDays*86400000),assignedBy:s.createdBy,createdAt:stamp(),status:"assigned",completedAt:null,score:0,reviewNote:"",reviewedBy:""});if(course.modules.some(m=>m.check?.questions?.length))tx.create(a.collection("private").doc("checks"),{checks:course.modules.map(m=>m.check||null)});n++})}await db.runTransaction(async tx=>{const cur=(await tx.get(ref)).data();if(!cur?.enabled||cur.nextRun.toMillis()!==s.nextRun.toMillis())return;const next=nextDate(s.start.toDate(),s.frequency,now);tx.update(ref,{enabled:!!next,nextRun:next||s.nextRun,lastRun:stamp(),lastCount:n,lastError:""})});return n}
exports.runAcademySchedule=onCall({...options,timeoutSeconds:540},async req=>{await academyActor(req);return {created:await executeSchedule(db.doc("academySchedules/"+id(req.data?.id)),new Date())}});
exports.academyScheduler=onSchedule({schedule:"every 60 minutes",timeZone:"UTC",region:"us-central1",maxInstances:1,timeoutSeconds:540},async()=>{const now=new Date(),snap=await db.collection("academySchedules").where("enabled","==",true).where("nextRun","<=",now).limit(20).get();for(const doc of snap.docs){try{await executeSchedule(doc.ref,now)}catch(e){await doc.ref.update({lastError:"Schedule run failed; review audience and backend logs."})}}});

function validateCheck(v){if(!v)return {required:false,passing:80,questions:[]};if(typeof v.required!=="boolean"||!Array.isArray(v.questions)||v.questions.length>15)bad("Invalid knowledge check.");const questions=v.questions.map(q=>{const type=q.type;if(!["single","multiple","truefalse"].includes(type))bad("Invalid question type.");const options=type==="truefalse"?["True","False"]:q.options;if(!Array.isArray(options)||options.length<2||options.length>6)bad("Use 2–6 answer options.");const opts=options.map(o=>clean(o,300));if(new Set(opts).size!==opts.length)bad("Duplicate answer options.");if(!Array.isArray(q.correct)||!q.correct.length||q.correct.some(i=>!Number.isInteger(i)||i<0||i>=opts.length)||new Set(q.correct).size!==q.correct.length||(type!=="multiple"&&q.correct.length!==1))bad("Select valid correct answers.");return {type,prompt:clean(q.prompt,400),options:opts,correct:[...q.correct].sort((a,b)=>a-b),feedback:typeof q.feedback==="string"?q.feedback.slice(0,1000):""}});if(v.required&&!questions.length)bad("Required check needs questions.");return {required:v.required,passing:whole(v.passing,1,100),questions}}
exports.submitKnowledgeCheck=onCall(options,async req=>{const uid=await verifiedUid(req),d=req.data||{},ref=db.doc("trainingAssignments/"+id(d.assignment)),idx=whole(d.module,0,19);return db.runTransaction(async tx=>{const member=await tx.get(db.doc("members/"+uid)),a=await tx.get(ref),keys=await tx.get(ref.collection("private").doc("checks")),resultRef=ref.collection("checkResults").doc(String(idx)),prior=await tx.get(resultRef);if(!["active","onboarding"].includes(member.data()?.status)||a.data()?.learner!==uid||a.data()?.status!=="assigned")throw new HttpsError("permission-denied","Assignment unavailable.");const check=keys.data()?.checks?.[idx];if(!check?.questions?.length)bad("No knowledge check.");if(prior.data()?.passed)return prior.data();if(!Array.isArray(d.answers)||d.answers.length!==check.questions.length)bad("Answer every question.");let right=0;const feedback=check.questions.map((q,i)=>{const ans=d.answers[i];if(!Array.isArray(ans)||!ans.length||ans.some(x=>!Number.isInteger(x)||x<0||x>=q.options.length)||new Set(ans).size!==ans.length||(q.type!=="multiple"&&ans.length!==1))bad("Invalid answer.");const correct=JSON.stringify([...ans].sort((a,b)=>a-b))===JSON.stringify(q.correct);if(correct)right++;return {correct,feedback:correct?q.feedback:"Review the lesson and try again."}});const score=Math.floor(right/check.questions.length*100),passed=score>=check.passing,attempts=(prior.data()?.attempts||0)+1;const result={score,passed,attempts,feedback};tx.set(resultRef,{...result,updatedAt:stamp()});return result})});
exports.importAcademyCourses=onCall({...options,timeoutSeconds:120},async req=>{const actor=await academyActor(req),d=req.data||{};if(!Array.isArray(d.courses)||!d.courses.length||d.courses.length>20)bad("Import 1–20 courses per batch.");const values=d.courses.map(c=>curriculum({...c,status:d.publish===true?"published":"draft"}));if(new Set(values.map(c=>c.code.toLowerCase())).size!==values.length)bad("Duplicate course codes in batch.");if(Buffer.byteLength(JSON.stringify(values))>2000000)bad("Batch exceeds 2 MB.");const batch=db.batch();for(const v of values){const ref=db.collection("academyCourses").doc();batch.create(ref,{...v,revision:1,updatedBy:actor});batch.create(db.collection("audit").doc(),{actorUid:actor,targetUid:ref.id,action:"academy.course.import",at:stamp(),source:"trusted-callable"})}await batch.commit();return {created:values.length}});

exports.submitAcademyFinal=onCall(options,async req=>{const uid=await verifiedUid(req),d=req.data||{},ref=db.doc("trainingAssignments/"+id(d.assignment));await db.runTransaction(async tx=>{const p=await tx.get(db.doc("members/"+uid)),a=await tx.get(ref),keys=await tx.get(ref.collection("private").doc("checks")),submission=await tx.get(ref.collection("submission").doc(uid));if(!["active","onboarding"].includes(p.data()?.status)||a.data()?.learner!==uid||a.data()?.status!=="assigned")throw new HttpsError("permission-denied","Assignment unavailable.");if(submission.exists)bad("Assessment already submitted.");const checks=keys.data()?.checks||[];for(let i=0;i<checks.length;i++){if(checks[i]?.required){const result=await tx.get(ref.collection("checkResults").doc(String(i)));if(!result.data()?.passed)bad("Pass required knowledge checks before submitting the final assessment.")}}if(!Array.isArray(d.answers)||d.answers.length!==(a.data().questions||[]).length||d.answers.some(x=>typeof x!=="string"||!x.trim()||x.length>800))bad("Complete all final assessment answers.");const answers=JSON.stringify(d.answers);if(answers.length>24000)bad("Answers too long.");tx.create(ref.collection("submission").doc(uid),{answers,at:stamp()})});return {ok:true}});

/* A failed attempt has at most one direct successor; subsequent failures may be retried again. */
exports.reassignFailedAcademy=onCall(options,async req=>{
 const actor=await academyActor(req),d=req.data||{},source=db.doc("trainingAssignments/"+id(d.assignment)),due=new Date(d.due),reason=clean(d.reason,1000);
 if(!Number.isFinite(+due)||+due<=Date.now())bad("Choose a future deadline.");
 const target=db.collection("trainingAssignments").doc(key("retry",source.id));
 return db.runTransaction(async tx=>{
  const authority=(await tx.get(db.doc("members/"+actor))).data(),old=(await tx.get(source)).data(),prior=await tx.get(target);
  if(authority?.status!=="active"||!(authority.roles?.includes("owner")||authority.permissions?.includes("academy.manage")))throw new HttpsError("permission-denied","Academy authority required.");
  if(!old||old.status!=="failed")throw new HttpsError("failed-precondition","Only failed assignments can be reassigned.");
  if(prior.exists)return {id:target.id,alreadyExists:true};
  const deleted=await tx.get(db.doc("academyDeletedAssignments/"+target.id));if(deleted.exists)throw new HttpsError("failed-precondition","The previous retry was deleted. Create a new course assignment if needed.");
  const learner=(await tx.get(db.doc("members/"+id(old.learner)))).data(),keys=await tx.get(source.collection("private").doc("checks"));
  if(!["active","onboarding"].includes(learner?.status))throw new HttpsError("failed-precondition","Learner is not eligible for training.");
  if(old.modules?.some(m=>m.check?.questions?.length)&&!keys.exists)throw new HttpsError("failed-precondition","Original knowledge check keys are missing; assign a published course instead.");
  const v={learner:old.learner,course:old.course,title:old.title,code:old.code,lesson:old.lesson||"",questions:old.questions||[],passing:old.passing,due,assignedBy:actor,createdAt:stamp(),status:"assigned",completedAt:null,score:0,reviewNote:"",reviewedBy:"",retryOf:source.id,retryReason:reason,attempt:(Number.isInteger(old.attempt)?old.attempt:1)+1};
  for(const k of ["modules","courseRevision","schedule"])if(old[k]!==undefined)v[k]=old[k];
  tx.create(target,v);
  if(keys.exists)tx.create(target.collection("private").doc("checks"),keys.data());
  audit(tx,actor,old.learner,"academy.assignment.reassign",{assignment:target.id,retryOf:source.id,reason});
  return {id:target.id,alreadyExists:false};
 });
});

/* Owner-only removal. Tombstones prevent a scheduler or retry from recreating a deleted assignment. */
exports.deleteAcademyAssignment=onCall(options,async req=>{
 const actor=await owner(req),d=req.data||{},ref=db.doc("trainingAssignments/"+id(d.assignment)),reason=clean(d.reason,1000);
 return db.runTransaction(async tx=>{
  await checkOwner(tx,actor);
  const snap=await tx.get(ref);
  if(!snap.exists)return {ok:true,alreadyDeleted:true};
  const a=snap.data();
  if(d.expectedStatus!==a.status)throw new HttpsError("aborted","Assignment status changed. Refresh and review before deleting.");
  const marker=db.doc("academyDeletedAssignments/"+ref.id),existing=await tx.get(marker);
  const children=await Promise.all(["submission","checkResults","private"].map(k=>tx.get(ref.collection(k).limit(100))));
  if(children.some(q=>q.size===100))throw new HttpsError("failed-precondition","Unexpected assessment record count; use trusted maintenance review.");
  for(const q of children)for(const child of q.docs)tx.delete(child.ref);
  if(!existing.exists)tx.create(marker,{deletedAt:stamp(),deletedBy:actor});
  audit(tx,actor,a.learner,"academy.assignment.delete",{assignment:ref.id,course:a.course,previousStatus:a.status,previousScore:a.score??0,reason});
  tx.delete(ref);
  return {ok:true,alreadyDeleted:false};
 });
});


