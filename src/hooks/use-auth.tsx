import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
type AuthValue={user:User|null;session:Session|null;loading:boolean;signUp:(email:string,password:string,name:string)=>Promise<void>;signIn:(email:string,password:string)=>Promise<void>;signOut:()=>Promise<void>};
const AuthContext=createContext<AuthValue|null>(null);
export function AuthProvider({children}:{children:ReactNode}) {
 const [session,setSession]=useState<Session|null>(null); const [user,setUser]=useState<User|null>(null); const [loading,setLoading]=useState(true);
 const queryClient=useQueryClient(); const navigate=useNavigate(); const router=useRouter();
 useEffect(()=>{
  let active=true;
  const verify=async(next:Session|null)=>{
   if(!next){if(active){setSession(null);setUser(null);setLoading(false);}return;}
   const result=await supabase.auth.getUser();
   if(active){setSession(result.error?null:next);setUser(result.data.user??null);setLoading(false);}
  };
  const {data}=supabase.auth.onAuthStateChange((event,next)=>{
   if(event==='SIGNED_OUT'){setSession(null);setUser(null);setLoading(false); queryClient.clear();void navigate({to:'/auth',replace:true});}
   else {void Promise.resolve().then(()=>verify(next));}
   if(event==='SIGNED_IN'||event==='SIGNED_OUT'||event==='USER_UPDATED'){void router.invalidate();if(event!=='SIGNED_OUT')void queryClient.invalidateQueries();}
  });
  void supabase.auth.getSession().then(result=>verify(result.data.session));
  return ()=>{active=false;data.subscription.unsubscribe();};
 },[queryClient,navigate,router]);
 const value=useMemo<AuthValue>(()=>({user,session,loading,
 signUp:async(email,password,name)=>{const result=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin,data:{full_name:name}}});if(result.error)throw result.error;},
 signIn:async(email,password)=>{const result=await supabase.auth.signInWithPassword({email,password});if(result.error)throw result.error;},
 signOut:async()=>{await queryClient.cancelQueries();queryClient.clear();const result=await supabase.auth.signOut();if(result.error)throw result.error;void navigate({to:'/auth',replace:true});}
 }),[user,session,loading,queryClient,navigate]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const context=useContext(AuthContext);if(!context)throw new Error('AuthProvider missing');return context;}
