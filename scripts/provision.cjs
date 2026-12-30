// Trusted local CLI. Requires Google Application Default Credentials.
const {initializeApp,applicationDefault}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const fs=require("node:fs");
const projectId="lumen-connect-fffb6";
initializeApp({credential:applicationDefault(),projectId});
const auth=getAuth(),db=getFirestore();
async function main(){
 const v=JSON.parse(fs.readFileSync(0,"utf8").replace(/^\uFEFF/,""));
 if(!["owner","staff"].includes(v.mode)||!/^\S+@\S+\.\S+$/.test(v.email)||!v.name?.trim()||v.name.length>150)throw Error("Invalid provisioning input.");
 const email=v.email.trim().toLowerCase();let u,created=false;
 try{u=await auth.getUserByEmail(email)}catch(e){if(e.code!=="auth/user-not-found")throw e;if(typeof v.password!=="string"||v.password.length<12)throw Error("New accounts require a password of at least 12 characters.");u=await auth.createUser({email,password:v.password,displayName:v.name.trim(),emailVerified:false});created=true}
 // Never attach unverified, pre-existing Auth credentials to a technical owner.
 if(v.mode==="owner"&&!created&&!u.emailVerified)throw Error("Unverified existing login cannot be promoted automatically. Use a new, securely provisioned owner login or trusted administrator recovery.");
 const ref=db.collection("members").doc(u.uid),directory=db.collection("directory").doc(u.uid);
 try{if(v.mode==="owner"&&created)await auth.setCustomUserClaims(u.uid,{...(u.customClaims||{}),lumenOwnerProvisioned:true});await db.runTransaction(async tx=>{const old=await tx.get(ref),prior=old.data();if(prior&&v.mode==="staff"&&prior.roles?.includes("owner"))throw Error("Cannot replace an owner with staff.");
 const roles=v.mode==="owner"?["owner"]:["staff"],staffId=prior?.staffId||"LC-"+u.uid;
 const profile={displayName:v.name.trim(),staffId,status:v.mode==="owner"?"active":"onboarding",roles,permissions:[],positions:prior?.positions||[],departments:prior?.departments||[],serviceType:"volunteer",...(v.mode==="owner"&&created?{activationState:"owner-provisioned"}:{}),updatedAt:FieldValue.serverTimestamp(),createdAt:prior?.createdAt||FieldValue.serverTimestamp()};
 if(old.exists)throw Error("Member already exists. Existing membership is not overwritten by provisioning.");
 tx.create(ref,profile);if(profile.status==="active")tx.set(directory,{displayName:profile.displayName,staffId,positions:profile.positions,departments:profile.departments});
 tx.create(db.collection("audit").doc(),{action:"provision."+v.mode,targetUid:u.uid,at:FieldValue.serverTimestamp(),source:"trusted-local-cli"});
 });}catch(e){if(created){try{await auth.deleteUser(u.uid)}catch{console.error("A new Auth account may remain without membership; inspect Firebase console.")}}throw e}
 console.log("Provisioned "+v.mode+" account: "+email+(v.mode==="owner"?". Sign in with the authorized credentials; no activation email is required.":". Assign an activation PIN in Staff accounts before the member signs in."));
}
main().catch(e=>{console.error(e.message);process.exitCode=1});

