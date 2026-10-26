import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Cloud, Download, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/use-auth';
import { useLibrary } from '@/lib/store';
import { deleteCloudDocument, downloadCloudDocument, listCloudDocuments, renameCloudDocument, saveCloudDocument, type CloudDocument } from '@/lib/cloud';
import { downloadBlob, formatBytes, formatDate } from '@/lib/format';
import type { Doc } from '@/lib/types';
export function SaveToCloud({doc}:{doc:Doc}) {
 const {user}=useAuth();const client=useQueryClient();const [state,setState]=useState<'local'|'uploading'|'saved'|'failed'>('local');
 useEffect(()=>setState('local'),[doc.updatedAt,user?.id]);
 if(!user)return <Button asChild variant="ghost" size="sm"><Link to="/auth">Sign in to save to cloud</Link></Button>;
 return <Button variant="outline" size="sm" disabled={state==='uploading'||state==='saved'} onClick={async()=>{setState('uploading');try{await saveCloudDocument(doc);setState('saved');void client.invalidateQueries({queryKey:['cloud-files',user.id]});toast.success('Saved privately to your cloud account.');}catch(e){setState('failed');toast.error(e instanceof Error?e.message:'Upload failed.');}}}>{state==='uploading'?<Loader2 className="size-3 animate-spin"/>:<Cloud className="size-3"/>}{state==='uploading'?'Uploading…':state==='saved'?'Cloud saved':state==='failed'?'Retry cloud save':'Save to cloud'}</Button>;
}
export function CloudFiles(){
 const {user,loading}=useAuth();const client=useQueryClient();const navigate=useNavigate();const addDoc=useLibrary(s=>s.addDoc);
 const [query,setQuery]=useState('');const [search,setSearch]=useState('');const [page,setPage]=useState(0);const [sort,setSort]=useState<'date'|'name'>('date');const [busy,setBusy]=useState('');
 useEffect(()=>{const timer=setTimeout(()=>{setSearch(query);setPage(0);},300);return()=>clearTimeout(timer);},[query]);
 const files=useQuery({queryKey:['cloud-files',user?.id,page,search,sort],queryFn:()=>listCloudDocuments(page,search,sort),enabled:Boolean(user),refetchOnWindowFocus:true,refetchOnReconnect:true});
 async function action(doc:CloudDocument,type:'open'|'download'|'rename'|'delete'){
  setBusy(doc.id);try{
   if(type==='rename'){const name=window.prompt('New document name',doc.name);if(!name?.trim())return;await renameCloudDocument(doc,name);}
   else if(type==='delete'){if(!window.confirm(`Permanently delete the cloud copy of “${doc.name}”? Local copies are not deleted.`))return;await deleteCloudDocument(doc);}
   else{const blob=await downloadCloudDocument(doc);if(type==='download')downloadBlob(blob,`${doc.name}.pdf`);else{const {createDocFromPdf}=await import('@/lib/docs');const local=await createDocFromPdf(doc.name,blob);addDoc(local);void navigate({to:'/app/editor/$docId',params:{docId:local.id}});}}
   if(type==='rename'||type==='delete')await client.invalidateQueries({queryKey:['cloud-files',user?.id]});
  }catch(e){toast.error(e instanceof Error?e.message:'Cloud operation failed.');}finally{setBusy('');}
 }
 if(loading)return <p>Checking account…</p>;
 if(!user)return <section className="my-6 space-y-3"><h2 className="font-display text-xl">Private cloud files</h2><p className="text-muted-foreground">Your local files stay on this device. Sign in to access cloud copies.</p><Button asChild><Link to="/auth">Sign in</Link></Button></section>;
 return <section className="my-6 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl">Private cloud files</h2><label><Input className="sr-only" type="file" accept="application/pdf,.pdf" disabled={Boolean(busy)} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setBusy('upload');try{if(file.size>25*1024*1024)throw new Error('Choose a PDF smaller than 25 MB.');const {createDocFromPdf}=await import('@/lib/docs');const doc=await createDocFromPdf(file.name.replace(/\.pdf$/i,''),file);await saveCloudDocument(doc);await client.invalidateQueries({queryKey:['cloud-files',user.id]});toast.success('PDF uploaded privately.');}catch(error){toast.error(error instanceof Error?error.message:'Upload failed.');}finally{setBusy('');}}}/><span className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-4 py-2 text-sm"><Upload className="size-4"/>{busy==='upload'?'Uploading PDF…':'Upload PDF to cloud'}</span></label></div><p className="text-sm text-muted-foreground">Only files you explicitly save appear here. Maximum 25 MB per PDF.</p><div className="flex flex-wrap gap-2"><Input aria-label="Search cloud files" placeholder="Search cloud files" value={query} onChange={e=>setQuery(e.target.value)} className="max-w-xs"/><Button variant="outline" onClick={()=>{setSort(sort==='date'?'name':'date');setPage(0);}}>{sort==='date'?'Newest first':'Name A–Z'}</Button><Button variant="ghost" onClick={()=>void files.refetch()}>Refresh</Button></div>{files.isLoading?<p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin"/>Loading cloud files…</p>:files.error?<p role="alert">{files.error.message}</p>:!files.data?.rows.length?<p className="py-6 text-muted-foreground">No cloud files yet.</p>:<ul className="divide-y divide-border">{files.data.rows.map(doc=><li key={doc.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"><div className="min-w-0"><p className="break-words font-medium">{doc.name}</p><p className="text-xs text-muted-foreground">Cloud saved · {doc.page_count} pages · {formatBytes(doc.size_bytes)} · {formatDate(Date.parse(doc.created_at))}{doc.processing_status==='deleting'?' · Deletion pending':''}</p></div><div className="flex shrink-0 flex-wrap gap-1">{(['open','download','rename','delete'] as const).map(type=><Button key={type} variant="ghost" size="sm" disabled={Boolean(busy)} onClick={()=>void action(doc,type)}>{type==='download'&&<Download className="size-3"/>}{type[0]?.toUpperCase()}{type.slice(1)}</Button>)}</div></li>)}</ul>}<div className="flex items-center gap-3"><Button variant="outline" disabled={!page||Boolean(busy)} onClick={()=>setPage(page-1)}>Previous</Button><span className="text-sm">Page {page+1}</span><Button variant="outline" disabled={(page+1)*20>=(files.data?.total??0)||Boolean(busy)} onClick={()=>setPage(page+1)}>Next</Button></div></section>;
}
