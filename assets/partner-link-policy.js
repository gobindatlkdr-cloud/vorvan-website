// Only the owner supplies a corporate URL. Never build URLs from applicant data.
const excluded=/(^|\.)(localhost|local|internal|invalid|test|example|onion|arpa|lan|home|localdomain|localtest\.me|nip\.io|sslip\.io|wa\.me|whatsapp\.com|whatsapp\.net|t\.me|telegram\.me|telegram\.org|m\.me|bit\.ly|tinyurl\.com|t\.co|vorvan\.co\.in)$/i;
export function partnerHost(host){
 return typeof host==="string"&&host.length<=253&&
  /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)&&!excluded.test(host);
}
export function applicationUrl(value){
 if(typeof value!=="string"||value.length>2048||!/^[!-~]+$/.test(value)||/[<>"\\@]|%(00|0a|0d|5c)/i.test(value))return null;
 const host=value.match(/^https:\/\/([^/?#]+)/i)?.[1]?.toLowerCase();
 if(!partnerHost(host))return null;
 try{
  const url=new URL(value);
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.hostname!==host)return null;
  const readable=decodeURIComponent(url.href);
  if(/wa\.me\/|whatsapp|tel:|sms:|mailto:|[?&#](phone|mobile|phone_number|mobile_number|email|whatsapp|msisdn)=|(^|\D)[6-9]\d{9}(\D|$)|\+91[ .-]?[6-9]\d{9}|[\\@\u0000-\u001f]/i.test(readable))return null;
  return url;
 }catch{return null}
}
export function allowedReply(value){
 const clean=value.normalize("NFKC").toLowerCase()
  .replace(/(^|[^a-z0-9_.+%-])support@vorvan\.co\.in(?=$|[^a-z0-9_.-]|\.(?:\s|$))/g,"$1 ");
 return !/(@|whats[\s-]*app|wa\.me|t\.me\/|telegram|https?:|www\.|tel:|sms:|mailto:|[a-z0-9-]+\.[a-z]{2,}([ /?#,]|$)|(\p{Nd}[\s().+/-]*){10})/u.test(clean);
}
