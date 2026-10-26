import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/integrations/supabase/client';
import { deleteAccount } from '@/lib/account.functions';
import { formatBytes, formatDate } from '@/lib/format';
export function AccountSettings(){
 const {user,loading,signOut}=useAuth();const remove=useServerFn(deleteAccount);const [name,setName]=useState('');const [avatar,setAvatar]=useState('');const [busy,setBusy]=useState(false);
 const profile=useQuery({queryKey:['profile',user?.id],enabled:Boolean(user),queryFn:async()=>{if(!user)throw new Error('Sign in first.');const result=await supabase.from('profiles').select('*').eq('id',user.id).single();if(result.error)throw result.error;return result.data;}});
 const usage=useQuery({queryKey:['cloud-usage',user?.id],enabled:Boolean(user),queryFn:async()=>{const result=await supabase.from('documents').select('size_bytes');if(result.error)throw result.error;return result.data.reduce((sum,row)=>sum+row.size_bytes,0);}});
 useEffect(()=>{if(profile.data){setName(profile.data.full_name);setAvatar(profile.data.avatar_url??'');}},[profile.data]);
 if(loading)return <p>Checking account…</p>;
 if(!user)return <div className="space-y-3"><p className="text-sm text-muted-foreground">Local processing needs no account. Sign in for optional private cloud files.</p><Button asChild><Link to="/auth">Sign in</Link></Button></div>;
 return <div className="space-y-4">{avatar&&<img src={avatar} alt="Profile" referrerPolicy="no-referrer" className="size-16 rounded-full object-cover"/>}<p className="text-sm">{user.email}</p><p className="text-xs text-muted-foreground">Joined {formatDate(Date.parse(user.created_at))}</p>{profile.error&&<p role="alert">{profile.error.message}</p>}<Label htmlFor="profile-name">Full name</Label><Input id="profile-name" maxLength={120} value={name} onChange={e=>setName(e.target.value)}/><Label htmlFor="avatar-url">Avatar URL (optional)</Label><Input id="avatar-url" type="url" value={avatar} onChange={e=>setAvatar(e.target.value)} placeholder="https://…"/><Button disabled={busy||profile.isLoading} onClick={async()=>{setBusy(true);try{if(avatar&&!avatar.startsWith('https://'))throw new Error('Use an HTTPS image URL.');const result=await supabase.from('profiles').update({full_name:name,avatar_url:avatar||null}).eq('id',user.id).select().single();if(result.error)throw result.error;toast.success('Profile saved.');void profile.refetch();}catch(e){toast.error(e instanceof Error?e.message:'Could not save profile.');}finally{setBusy(false);}}}>Save profile</Button><p className="text-sm text-muted-foreground">Cloud PDFs: {usage.data!==undefined?formatBytes(usage.data):usage.error?'Unable to calculate usage':'Calculating…'}</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>void signOut().catch(e=>toast.error(e.message))}>Sign out</Button><Button variant="outline" disabled={busy} className="text-destructive" onClick={async()=>{if(window.prompt('Permanently delete your account, profile, cloud PDFs and metadata? Local files remain on each device. Type DELETE to confirm.')!=='DELETE')return;setBusy(true);try{await remove({data:{confirmation:'DELETE'}});await signOut();toast.success('Account and cloud files deleted.');}catch(e){toast.error(e instanceof Error?e.message:'Account deletion failed.');}finally{setBusy(false);}}}>Delete account</Button></div></div>;
}
