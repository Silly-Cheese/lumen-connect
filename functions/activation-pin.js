const {randomBytes,scryptSync,timingSafeEqual}=require("node:crypto");
const MAX_ATTEMPTS=5, TTL_MS=48*60*60*1000, RECOVERY_MS=2*60*1000;
function validPin(pin){return typeof pin==="string"&&/^\d{4}$/.test(pin)}
function validPassword(password){return typeof password==="string"&&password.length>=12&&password.length<=128}
function needsKey(member,packet){
 return !!(member?.roles?.includes("owner")||member?.permissions?.length||packet?.type==="director"||member?.positions?.some(p=>/director|\bboard\b|\badmin|executive|officer/i.test(p)));
}
function hash(value,salt){return scryptSync(value,salt,32).toString("hex")}
function issue(pin,requiresKey,now=Date.now()){
 if(!validPin(pin))throw Error("Enter exactly four digits, including leading zeroes.");
 const key=requiresKey?randomBytes(16).toString("base64url"):"",salt=randomBytes(16).toString("hex");
 return {record:{salt,digest:hash(pin+"|"+key,salt),requiresKey,attempts:0,state:"ready",expiresAt:now+TTL_MS},key};
}
function check(record,pin,key,now=Date.now()){
 if(!record||record.state!=="ready"||record.attempts>=MAX_ATTEMPTS||record.expiresAt<=now)return "unavailable";
 if(!validPin(pin)||typeof key!=="string"||key.length>100)return "invalid";
 const candidate=Buffer.from(hash(pin+"|"+(record.requiresKey?key:""),record.salt),"hex"),expected=Buffer.from(record.digest,"hex");
 return candidate.length===expected.length&&timingSafeEqual(candidate,expected)?"match":"invalid";
}
function activationInfo(v,now=Date.now()){if(!v)return null;return {state:v.state==="ready"&&v.expiresAt<=now?"expired":v.state,requiresKey:!!v.requiresKey,attempts:v.attempts||0,expiresAt:v.expiresAt||null};}
module.exports={validPin,validPassword,needsKey,issue,check,activationInfo,MAX_ATTEMPTS,RECOVERY_MS};
