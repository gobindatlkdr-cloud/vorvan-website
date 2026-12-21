/** Only mounted by the existing MFA owner dashboard. No borrower data or keys. */
const reasons = {
  setup:'Connect the test server and pair its public key before registering the web address.',
  proof:'The domain or the signed verification file could not be confirmed. Check the server configuration.',
  unreachable:'The test server did not respond. Check HTTPS and the callback service, then try again.',
  denied:'Owner MFA and permission for this test are required. Sign in again or check the authorised test scope.',
  limit:'Please wait before repeating this request. Use Check connection to read the current result.',
  unavailable:'The connection check failed. Refresh the panel or sign in again.',
  unconfirmed:'The last request could not be confirmed. Check for replies before starting another search.'
};
function node(tag,cls,text) {
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
}
function button(label,fn,style='') {
  const b=node('button',style,label);
  b.type='button'; b.addEventListener('click',fn);return b;
}
function isPaired(d){
  const a=d?.address;
  return d?.ready===true && d.production===false && a?.subscriberId==='ondc-preprod.vorvan.co.in'
    && a.subscriberUrl==='/ondc' && a.full==='https://'+a.subscriberId+a.subscriberUrl;
}
function describe(d) {
  if(!isPaired(d))return reasons[d?.reason]||reasons.unavailable;
  if(!d.networkEnabled)return 'The server passed local checks. Complete ONDC registration and confirm test access separately.';
  return 'Use provider-authorised synthetic tests only. No customer applications or credit decisions are enabled.';
}
export function mountCredit(mount,request) {
  let closed=false,busy=false;
  const controller=new AbortController();
  const status=node('p','oc-announcement');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  function render(data){
    if(closed)return;
    const ready=isPaired(data),enabled=ready && data.networkEnabled===true;
    const session=enabled?data.session:null;
    const summary=node('div','oc-intro');
    const head=node('div','oc-head');
    const title=node('div');
    title.append(node('span','oc-kicker','CONNECTION STATUS'),node('h2','',ready?'Test server verified':'Test server pending'));
    head.append(title,button('Check connection',()=>refresh(),'oc-secondary'));
    summary.append(head,node('p','oc-help',describe(data)));
    const flow=node('ol','oc-track');
    for (const [name,label,ok] of [['Server',ready?'Verified':'Pending',ready],['Test requests',enabled?'Enabled':'Locked',enabled],['Production','Off',false]]) {
      const li=node('li',ok?'oc-ready':'');
      li.append(node('span','',name),node('b','',label)); flow.append(li);
    }
    summary.append(flow);
    const address=node('div','oc-sheet');
    const bar=node('div','oc-head');
    const link=node('a','oc-link','Open ONDC portal ↗');
    link.href='https://portal.ondc.org/'; link.target='_blank'; link.rel='noopener noreferrer';
    bar.append(node('h2','','Register your web address'),link);
    address.append(bar,node('p','oc-help','Integrations  /  Build components  /  PreProd Subscriptions'));
    for(const [key,label] of [['full','Full API Path'],['subscriberId','Subscriber ID'],['subscriberUrl','Subscriber URL']]){
      const line=node('div','oc-address');
      const txt=node('div'),value=node('code','',ready?data.address[key]:'Available after verification');
      txt.append(node('span','',label),value);
      const copy=button('Copy',async()=>{
        if(closed || busy || !ready)return;
        try{await navigator.clipboard.writeText(data.address[key]);status.textContent=label+' copied.';}
        catch{status.textContent='Select the address and copy it manually.';}
      },'oc-secondary');
      copy.setAttribute('aria-label','Copy '+label);copy.disabled=!ready;
      line.append(txt,copy);address.append(line);
    }
    const results=node('div','oc-sheet');
    const row=node('div','oc-head');
    const find=button('Find test lenders',()=>{
      if(!session || window.confirm('Replace this test session with a new lender search?'))refresh('search');
    },'oc-action');
    find.disabled=!enabled;
    row.append(node('h2','','Personal loan discovery'),find);
    results.append(row);
    if(!session){
      results.append(node('p','oc-help',enabled?'Start a search, then check replies for signed lender catalogues.':'Waiting for pre-production access. No lender requests have been sent from this panel.'));
    } else {
      const tools=node('div','oc-head oc-results');
      tools.append(node('p','',session.items.length+' products · '+session.receipts+' signed replies · '+session.ack),
        button('Check replies',()=>refresh(),'oc-secondary'));
      results.append(tools);
      if(!session.items.length)results.append(node('p','oc-help','No products received yet. A gateway receipt does not confirm a lender offer.'));
      for(const entry of session.items) {
        const line=node('article','oc-result');
        const who=node('div');
        who.append(node('h3','',entry.name),node('p','oc-help',entry.product+' · '+entry.partner));
        const desc=node('div');
        const rates=[entry.minRate,entry.maxRate].filter(Boolean).join(' – ');
        desc.append(node('strong','',entry.stage),node('p','oc-help',entry.rate?'Quoted rate '+entry.rate:rates?'Listed rate '+rates:'Rate not provided'));
        line.append(who,desc);
        if(entry.canTrack)line.append(button('Check status',()=>refresh('status',entry.ref),'oc-secondary'));
        else if(entry.canSelect)line.append(button('Request test quote',()=>refresh('select',entry.ref),'oc-secondary'));
        else line.append(node('span','oc-wait','Needs a test receipt'));
        results.append(line);
      }
    }
    mount.replaceChildren(summary,status,address,results);
  }
  async function refresh(action='state',ref=''){
    if(busy||closed)return;
    busy=true;
    mount.setAttribute('aria-busy','true');
    status.textContent=action==='state'?'Checking the test connection…':'Sending a test request…';
    for(const b of mount.querySelectorAll('button'))b.disabled=true;
    const timer=AbortSignal.timeout(28000);
    try {
      const d=await request(action,ref,AbortSignal.any([controller.signal,timer]));
      if(closed)return;
      render(d);
      status.textContent=action==='state'||!isPaired(d)||!d.networkEnabled?'':'Request sent. Check replies to see the lender response.';
    }catch (error) {
      if(!closed){
        const reason=({'401':'denied','403':'denied','429':'limit'})[error.message];
        render({reason:reason||(action==='state'?'unavailable':'unconfirmed')});
        status.textContent='No verified result available.';
      }
    }finally{
      busy=false;
      if(!closed)mount.removeAttribute('aria-busy');
    }
  }
  mount.replaceChildren(status); refresh();
  return ()=>{closed=true;controller.abort();mount.replaceChildren();};
}

