import {createServerClient} from "@supabase/ssr";
import {createClient} from "@supabase/supabase-js";
import {cookies} from "next/headers";
export function sbServer(){const c=cookies();return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{cookies:{getAll:()=>c.getAll(),setAll:l=>{try{l.forEach(({name,value,options})=>c.set(name,value,options))}catch{}}}})}
export const sbService=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false}});
export async function requireAdmin(){const s=sbServer();const{data:{user}}=await s.auth.getUser();if(!user)return null;
const{data:p}=await s.from("profiles").select("role,status").eq("id",user.id).single();return p?.role==="admin"&&p.status==="active"?{s,user}:null}
