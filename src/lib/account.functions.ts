import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const deleteAccount=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({confirmation:z.literal('DELETE')}).parse(input)).handler(async({context})=>{
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 // Identity comes exclusively from the validated bearer, never the input.
 for (;;) {
  const files=await supabaseAdmin.storage.from('pdfcreature-documents').list(context.userId,{limit:100});
  if(files.error) throw new Error('Could not list cloud files. Account was not deleted.');
  if(!files.data.length) break;
  for(const folder of files.data) {
   const nested=await supabaseAdmin.storage.from('pdfcreature-documents').list(`${context.userId}/${folder.name}`,{limit:100});
   if(nested.error) throw new Error('Could not inspect cloud files. Retry deletion.');
   const paths=nested.data.map(file=>`${context.userId}/${folder.name}/${file.name}`);
   if(paths.length) {const removed=await supabaseAdmin.storage.from('pdfcreature-documents').remove(paths); if(removed.error) throw new Error('Could not remove cloud files. Retry deletion.');}
  }
 }
 const docs=await supabaseAdmin.from('documents').delete().eq('user_id',context.userId); if(docs.error) throw new Error('Could not remove document metadata.');
 const usage=await supabaseAdmin.from('ai_usage').delete().eq('user_id',context.userId); if(usage.error) throw new Error('Could not remove account usage.');
 const result=await supabaseAdmin.auth.admin.deleteUser(context.userId); if(result.error) throw new Error('Could not delete the account. Retry.');
 return {deleted:true};
});
