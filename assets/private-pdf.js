// Use an authenticated, non-cacheable request. Do not share a URL or open an
// applicant-supplied document in the site's own browsing context.
export async function downloadReport(api,publishable,token,user,id,active){
 const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
 if(!uuid.test(user)||!uuid.test(id)||!token)throw Error("invalid_pdf");
 const result=await fetch(api+"/storage/v1/object/authenticated/credit-reports/"+user+"/"+id+".pdf",{
  headers:{apikey:publishable,authorization:"Bearer "+token},cache:"no-store"
 });
 if(!result.ok||result.headers.get("content-type")?.split(";")[0]!=="application/pdf")throw Error("download_failed");
 const blob=await result.blob();
 if(!active()||blob.size>5242880||await blob.slice(0,5).text()!=="%PDF-")throw Error("invalid_pdf");
 const link=document.createElement("a");
 link.href=URL.createObjectURL(blob);link.download="credit-report-"+id.slice(0,8)+".pdf";
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
