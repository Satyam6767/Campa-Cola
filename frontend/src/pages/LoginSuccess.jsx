import {useEffect,useContext,useRef} from "react";
import {useNavigate} from "react-router-dom";
import {AuthContext} from "../context/AuthContext";
import {toast} from "react-toastify";
const LoginSuccess=()=>{
  const navigate=useNavigate();
  const {loginUser}=useContext(AuthContext);
  const handled=useRef(false);
  useEffect(()=>{
    if(handled.current)return;
    handled.current=true;
    const token=new URLSearchParams(window.location.hash.slice(1)).get("token");
    // Remove the fragment before any further navigation.
    window.history.replaceState(window.history.state,"",window.location.pathname);
    try{
      const {role}=loginUser(token);
      toast.success("Google Login Successful!");
      navigate(role==="admin"?"/admin/dashboard":"/",{replace:true});
    }catch{
      toast.error("Google Login Failed");
      navigate("/login",{replace:true});
    }
  },[loginUser,navigate]);
  return <h2>Logging in...</h2>;
};
export default LoginSuccess;
