const {randomBytes,scryptSync,timingSafeEqual}=require("node:crypto");
const MAX_ATTEMPTS=5, RECOVERY_MS=2*60*1000;
function validPin(pin){return typeof pin==="string"&&/^\d{4}$/.test(pin)}
function validPassword(password){return typeof password==="string"&&password.length>=12&&password.length<=128}
function hash(value,salt){return scryptSync(value,salt,32).toString("hex")}
function issue(pin){
 if(!validPin(pin))throw Error("Enter exactly four digits, including leading zeroes.");
 const salt=randomBytes(16).toString("hex");
 return {record:{salt,digest:hash(pin+"|",salt),requiresKey:false,attempts:0,state:"ready"}};
}
function check(record,pin){
 if(!record||record.state!=="ready"||record.attempts>=MAX_ATTEMPTS)return "unavailable";
 // The earlier keyed digest cannot be converted without reissuing the PIN.
 if(record.requiresKey===true)return "unavailable";
 if(!validPin(pin))return "invalid";
 const candidate=Buffer.from(hash(pin+"|",record.salt),"hex"),expected=Buffer.from(record.digest,"hex");
 return candidate.length===expected.length&&timingSafeEqual(candidate,expected)?"match":"invalid";
}
function activationInfo(v){if(!v)return null;return {state:v.state,requiresPinReset:v.requiresKey===true&&v.state!=="claimed",attempts:v.attempts||0,expiresAt:null};}
module.exports={validPin,validPassword,issue,check,activationInfo,MAX_ATTEMPTS,RECOVERY_MS};
