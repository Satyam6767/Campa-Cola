import axios from "axios";

const API = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "https://campa-cola-1.onrender.com/api")).replace(/\/$/,""),
});
API.interceptors.response.use(response=>response,error=>{
  const authorization=error.config?.headers?.Authorization || error.config?.headers?.authorization;
  if(error.response?.status===401 && authorization) {
    window.dispatchEvent(new CustomEvent("auth:expired",{detail:authorization.replace(/^Bearer\s+/i,"")}));
  }
  return Promise.reject(error);
});
export const googleLoginUrl = () => API.defaults.baseURL + "/auth/google";
export default API;
