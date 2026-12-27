import { createContext, useState, useEffect, useCallback } from "react";
import { jwtDecode } from "jwt-decode";
export const AuthContext = createContext();
const empty={token:"",role:"",name:""};
const parse=token=>{
  if(!token) return empty;
  try{
    const decoded=jwtDecode(token);
    if(!decoded.exp || decoded.exp*1000<=Date.now() || !["admin","user"].includes(decoded.role)) return empty;
    return {token,role:decoded.role,name:decoded.name||decoded.username||"User",expires:decoded.exp*1000};
  }catch{return empty;}
};
const removeSession=()=>{
  for(const storage of [localStorage,sessionStorage]) for(const key of ["token","role","name"]) storage.removeItem(key);
};
export const AuthProvider=({children})=>{
  const [session,setSession]=useState(()=>parse(sessionStorage.getItem("token")||localStorage.getItem("token")));
  const logoutUser=useCallback(()=>{removeSession();setSession(empty);},[]);
  const loginUser=useCallback((jwtToken,{remember=true}={})=>{
    const next=parse(jwtToken);
    if(!next.token) throw Error("Invalid or expired session");
    removeSession();
    const storage=remember?localStorage:sessionStorage;
    storage.setItem("token",next.token);
    storage.setItem("role",next.role);
    storage.setItem("name",next.name);
    setSession(next);
    return next;
  },[]);
  useEffect(()=>{
    if(!session.token)return;
    const timeout=setTimeout(logoutUser,Math.max(0,session.expires-Date.now()));
    return ()=>clearTimeout(timeout);
  },[session,logoutUser]);
  useEffect(()=>{
    const expired=event=>{if(event.detail===session.token) logoutUser();};
    const storage=event=>{if(event.key==="token"&&!sessionStorage.getItem("token"))setSession(parse(localStorage.getItem("token")));};
    window.addEventListener("auth:expired",expired);
    window.addEventListener("storage",storage);
    return()=>{window.removeEventListener("auth:expired",expired);window.removeEventListener("storage",storage);};
  },[session.token,logoutUser]);
  return <AuthContext.Provider value={{...session,loginUser,logoutUser}}>{children}</AuthContext.Provider>;
};
