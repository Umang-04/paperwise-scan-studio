import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import type { Doc } from './types';
import { dataUrlToBlob } from './format';
import { cloudPath, validateCloudPdf } from './cloud-rules';
export const DOCUMENT_BUCKET = 'pdfcreature-documents';
export type CloudDocument = Tables<'documents'>;
async function identity() {
 const {data,error}=await supabase.auth.getUser();
 if(error || !data.user) throw new Error('Sign in to access your private cloud files.');
 return data.user.id;
}
export async function saveCloudDocument(doc: Doc) {
 const userId=await identity();
 if(!doc.pdfData) throw new Error('Create a PDF before saving to the cloud.');
 const blob=dataUrlToBlob(doc.pdfData); validateCloudPdf(blob);
 const header=new TextDecoder().decode((await blob.arrayBuffer()).slice(0,5));
 if(header !== '%PDF-') throw new Error('This is not a valid PDF file.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');
 const existing=await supabase.from('documents').select('*').eq('content_hash',hash).maybeSingle();
 if(existing.error) throw existing.error;
 if(existing.data) return existing.data;
 const id=crypto.randomUUID(); const path=cloudPath(userId,id);
 const upload=await supabase.storage.from(DOCUMENT_BUCKET).upload(path,blob,{contentType:'application/pdf',upsert:false});
 if(upload.error) throw upload.error;
 const saved=await supabase.from('documents').insert({id,user_id:userId,name:doc.name.slice(0,200),original_filename:`${doc.name}.pdf`,storage_path:path,size_bytes:blob.size,page_count:doc.pageCount,source:doc.source==='scan'?'scan':doc.pages.length?'image_import':'PDF_upload',content_hash:hash,local_id:doc.id}).select().single();
 if(saved.error) {
  const cleanup=await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
  if(cleanup.error) throw new Error('Saving metadata failed and cleanup failed. Retry from cloud files before uploading again.');
  const raced=await supabase.from('documents').select('*').eq('content_hash',hash).maybeSingle();
  if(raced.data) return raced.data;
  throw saved.error;
 }
 return saved.data;
}
export async function listCloudDocuments(page: number, query: string, sort: 'date'|'name') {
 await identity();
 let request=supabase.from('documents').select('*',{count:'exact'}).order(sort==='name'?'name':'created_at',{ascending:sort==='name'}).range(page*20,page*20+19);
 if(query.trim()) request=request.ilike('name',`%${query.replace(/[%_]/g,'')}%`);
 const result=await request; if(result.error) throw result.error;
 return {rows:result.data,total:result.count??0};
}
export async function downloadCloudDocument(doc: CloudDocument) {
 await identity(); const result=await supabase.storage.from(DOCUMENT_BUCKET).download(doc.storage_path);
 if(result.error) throw result.error; return result.data;
}
export async function renameCloudDocument(doc:CloudDocument,name:string) {
 await identity();
 const result=await supabase.from('documents').update({name:name.trim().slice(0,200)}).eq('id',doc.id).eq('updated_at',doc.updated_at).select().maybeSingle();
 if(result.error) throw result.error;
 if(!result.data) throw new Error('This file changed on another device. Refresh before renaming.');
}
export async function deleteCloudDocument(doc:CloudDocument) {
 await identity();
 const mark=await supabase.from('documents').update({processing_status:'deleting'}).eq('id',doc.id).eq('updated_at',doc.updated_at).select().maybeSingle();
 if(mark.error) throw mark.error;
 if(!mark.data) throw new Error('This file changed on another device. Refresh before deleting.');
 const file=await supabase.storage.from(DOCUMENT_BUCKET).remove([doc.storage_path]); if(file.error) throw file.error;
 const row=await supabase.from('documents').delete().eq('id',doc.id); if(row.error) throw row.error;
}
