'use strict';
const KINDS = ['acknowledgment','conflict','agreement'];
function requireText(value,max,label){if(typeof value!=='string'||!value.trim()||value.length>max)throw Error(`${label} is required (maximum ${max} characters).`);return value.trim()}
function optionalText(value,max,label){if(typeof value!=='string'||value.length>max)throw Error(`Invalid ${label}.`);return value.trim()}
function validatePacket(input){
 if(!input||!['volunteer','director','custom','none'].includes(input.type))throw Error('Choose an onboarding packet.');
 if(input.type==='none')return null;
 if(input.authorized!==true)throw Error('Confirm the wording and versions are authorized for issue.');
 if(!Array.isArray(input.forms)||input.forms.length<1||input.forms.length>12)throw Error('Provide 1–12 required forms.');
 const forms=input.forms.map((f,i)=>{
  if(!KINDS.includes(f.kind))throw Error('Invalid form type.');
  return {id:String(i+1),kind:f.kind,title:requireText(f.title,180,'Title'),reference:requireText(f.reference,150,'Document reference/version'),body:requireText(f.body,30000,'Form wording')};
 });
 if(forms.some(f=>/draft — enter approved version/i.test(f.reference)||f.body.startsWith("Insert the complete approved")))throw Error("Replace draft references and placeholder wording before issuing.");
 if(Buffer.byteLength(JSON.stringify(forms))>350000)throw Error('Packet exceeds size limit.');
 if(input.type==='director'&&(!forms.some(f=>f.kind==='conflict')||!forms.some(f=>f.kind==='agreement')||!forms.some(f=>f.kind==='acknowledgment')))throw Error('Director packets require disclosure, agreement, and acknowledgment.');
 return {type:input.type,forms};
}
function validateSignature(form,input){
 if(!form||input?.consent!==true)throw Error('Electronic signature consent and acknowledgment are required.');
 const signature=requireText(input.signature,150,'Full legal name');
 const notes=optionalText(input.notes??'',8000,'notes');
 let conflict='',details='';
 if(form.kind==='conflict'){
  if(!['none','disclosed'].includes(input.conflict))throw Error('Select a conflict disclosure response.');
  conflict=input.conflict;details=optionalText(input.details??'',12000,'disclosure');
  if(conflict==='disclosed'&&!details)throw Error('Describe the relevant interests and relationships.');
  if(conflict==='none'&&details)throw Error('Choose disclosed if you are providing conflict details.');
 }
 return {signature,consent:true,notes,conflict,details};
}
function readyForReview(packet,submissions){return packet?.status==='pending'&&packet.forms.length>0&&packet.forms.every(f=>submissions.some(s=>s.formId===f.id&&s.attempt===packet.attempt&&s.consent===true));}
module.exports={validatePacket,validateSignature,readyForReview,requireText};
