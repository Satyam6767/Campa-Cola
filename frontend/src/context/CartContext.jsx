import {createContext,useState,useContext,useEffect,useCallback,useRef} from "react";
import {toast} from "react-toastify";
import API from "../api/api";
import {AuthContext} from "./AuthContext";
export const CartContext=createContext();
const empty={items:[]};
export const CartProvider=({children})=>{
  const {token,role}=useContext(AuthContext);
  const [cart,setCart]=useState(empty);
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const current=useRef({token,role});
  current.current={token,role};
  const sequence=useRef(0), queue=useRef(Promise.resolve());
  const fetchCart=useCallback(async()=>{
    if(!token||role!=="user")return empty;
    const run=++sequence.current;
    setLoading(true);setError("");
    try{
      const {data}=await API.get("/cart",{headers:{Authorization:`Bearer ${token}`}});
      if(current.current.token===token&&run===sequence.current)setCart(data||empty);
      return data||empty;
    }catch(err){
      if(current.current.token===token&&run===sequence.current)setError(err.response?.data?.error||"Failed to load cart");
      return null;
    }finally{if(current.current.token===token&&run===sequence.current)setLoading(false);}
  },[token,role]);
  useEffect(()=>{
    sequence.current++;
    setCart(empty);setError("");setBusy(false);setLoading(false);
    if(token&&role==="user")fetchCart();
  },[token,role,fetchCart]);
  const mutate=useCallback((method,url,body)=>{
    if(!token||role!=="user")return Promise.resolve(false);
    const operation=queue.current.catch(()=>{}).then(async()=>{
      if(current.current.token!==token)return false;
      const run=++sequence.current;
      setBusy(true);setLoading(false);setError("");
      try{
        const {data}=await API.request({method,url,data:body,headers:{Authorization:`Bearer ${token}`}});
        if(current.current.token===token&&sequence.current===run)setCart(data.cart||empty);
        return true;
      }catch(err){
        if(current.current.token===token)toast.error(err.response?.data?.error||err.response?.data?.msg||"Cart update failed");
        return false;
      }finally{if(current.current.token===token)setBusy(false);}
    });
    queue.current=operation;
    return operation;
  },[token,role]);
  const addToCart=useCallback(async(product,quantity=1)=>{
    const success=await mutate("post","/cart/add",{productId:product._id,quantity});
    if(success)toast.success("Added to cart!");
    return success;
  },[mutate]);
  const updateQty=useCallback((productId,quantity)=>mutate("put","/cart/update",{productId,quantity}),[mutate]);
  const removeItem=useCallback(productId=>mutate("delete","/cart/remove",{productId}),[mutate]);
  const clearCart=useCallback(()=>{sequence.current++;setCart(empty);setError("");setLoading(false);},[]);
  return <CartContext.Provider value={{cart,loading,busy,error,addToCart,fetchCart,updateQty,removeItem,clearCart}}>{children}</CartContext.Provider>;
};
