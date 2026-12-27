import { useContext, useState, useEffect } from "react";
import { AuthContext } from "../context/AuthContext";
import API, { googleLoginUrl } from "../api/api";
import {
  Container,
  TextField,
  Button,
  Typography,
  Box,
  Checkbox,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import "../mystyle/Login.css";
const logo = "/final-logo.jpeg";

import FacebookIcon from "@mui/icons-material/Facebook";
import TwitterIcon from "@mui/icons-material/Twitter";
import GoogleIcon from "@mui/icons-material/Google";

const Login = () => {
  const { loginUser } = useContext(AuthContext);
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember,setRemember]=useState(false);
  const [submitting,setSubmitting]=useState(false);
  const [recoveryOpen,setRecoveryOpen]=useState(false);
  const [resetToken,setResetToken]=useState("");
  const [recoveryEmail,setRecoveryEmail]=useState("");
  const [newPassword,setNewPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [recoveryBusy,setRecoveryBusy]=useState(false);
  useEffect(()=>{
    const reset=new URLSearchParams(window.location.hash.slice(1)).get("reset");
    if(reset){
      setResetToken(reset);setRecoveryOpen(true);
      window.history.replaceState(window.history.state,"",window.location.pathname);
    }
    const oauth=new URLSearchParams(window.location.search).get("oauth");
    if(oauth){
      toast.error(oauth==="unavailable"?"Google login is not configured":"Google login failed");
      window.history.replaceState(window.history.state,"",window.location.pathname);
    }
  },[]);
  const handleRecovery=async()=>{
    if(recoveryBusy)return;
    if(resetToken&&newPassword!==confirmPassword)return toast.error("Passwords do not match");
    setRecoveryBusy(true);
    try{
      const {data}=resetToken
        ?await API.post("/auth/reset-password",{token:resetToken,password:newPassword})
        :await API.post("/auth/forgot-password",{email:recoveryEmail});
      toast.success(data.msg);
      setRecoveryOpen(false);setResetToken("");setNewPassword("");setConfirmPassword("");
    }catch(err){toast.error(err.response?.data?.msg||err.response?.data?.error||"Password recovery failed");}
    finally{setRecoveryBusy(false);}
  };

  // Normal Email Login
  const handleLogin = async () => {
    if(submitting)return;
    setSubmitting(true);
    try {
      const { data } = await API.post("/auth/login", {
        email,
        password,
      });

      loginUser(data.token, { remember });

      toast.success("Login successful!");

      if (data.role === "admin") {
        navigate("/admin/dashboard");
      } else {
        navigate("/");
      }
    } catch (error) {
      toast.error(error.response?.data?.msg || error.response?.data?.error || "Login failed");
    } finally { setSubmitting(false); }
  };

  // Google Login
  const handleGoogleLogin = () => {
    window.location.href = googleLoginUrl();
  };

  // Facebook Login (future)
  const handleFacebookLogin = () => {
    toast.info("Facebook Login Coming Soon");
  };

  // Twitter Login (future)
  const handleTwitterLogin = () => {
    toast.info("Twitter Login Coming Soon");
  };

  return (
    <Box className="login-section">
      <Container maxWidth="md">
        <Box className="login-card">

          {/* LEFT PANEL */}
          <Box className="login-left">

            <Box className="login-logo">
              <img src={logo} alt="Campa Cola Logo" />
            </Box>

            <Typography className="login-desc">
              Login using social media to get quick access
            </Typography>

            <Button
              className="social-btn facebook"
              startIcon={<FacebookIcon />}
              onClick={handleFacebookLogin}
            >
              Sign in with Facebook
            </Button>

            <Button
              className="social-btn twitter"
              startIcon={<TwitterIcon />}
              onClick={handleTwitterLogin}
            >
              Sign in with Twitter
            </Button>

            <Button
              className="social-btn google"
              startIcon={<GoogleIcon />}
              onClick={handleGoogleLogin}
            >
              Sign in with Google
            </Button>

          </Box>

          {/* RIGHT PANEL */}
          <Box className="login-right">

            <Typography className="login-title">
              Already a Member
            </Typography>

            <TextField
              fullWidth
              label="Email Address"
              variant="standard"
              sx={{ mb: 3 }}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <TextField
              fullWidth
              type="password"
              label="Password"
              variant="standard"
              sx={{ mb: 2 }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Box className="login-options">
              <Box className="remember">
                <Checkbox size="small" checked={remember} onChange={e=>setRemember(e.target.checked)} />
                <Typography>Remember me</Typography>
              </Box>

              <Typography className="forgot" component="button" type="button" onClick={()=>{setRecoveryEmail(email);setResetToken("");setRecoveryOpen(true);}} sx={{background:"none",border:0,cursor:"pointer"}}>
                Forgot password?
              </Typography>
            </Box>

            <Button
              fullWidth
              variant="contained"
              className="login-btn"
              onClick={handleLogin}
              disabled={submitting}
            >
              {submitting ? "Logging in..." : "Login with Email"}
            </Button>

            <Typography sx={{ mt: 3 }}>
              Don't have an account?{" "}
              <span
                onClick={() => navigate("/register")}
                className="register-link"
              >
                Register
              </span>
            </Typography>

          </Box>
        </Box>
      </Container>
      <Dialog open={recoveryOpen} onClose={()=>{if(!recoveryBusy)setRecoveryOpen(false);}} fullWidth maxWidth="xs">
        <DialogTitle>{resetToken?"Reset password":"Forgot password?"}</DialogTitle>
        <DialogContent>
          {resetToken?<><TextField autoFocus label="New password" type="password" fullWidth margin="dense" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/>
          <TextField label="Confirm password" type="password" fullWidth margin="dense" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></>
          :<TextField autoFocus label="Email address" type="email" fullWidth margin="dense" value={recoveryEmail} onChange={e=>setRecoveryEmail(e.target.value)}/>}
        </DialogContent>
        <DialogActions>
          <Button disabled={recoveryBusy} onClick={()=>setRecoveryOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={recoveryBusy} onClick={handleRecovery}>{resetToken?"Reset password":"Send reset link"}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Login;