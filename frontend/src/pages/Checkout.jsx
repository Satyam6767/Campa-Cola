import { useState, useContext, useEffect, useRef } from "react";
import { AuthContext } from "../context/AuthContext";
import { CartContext } from "../context/CartContext";
import { Container, TextField, Button, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import API from "../api/api";

const Checkout = () => {
  const { token, role } = useContext(AuthContext);
  const { cart, loading, busy, error, fetchCart, clearCart } = useContext(CartContext);
  const navigate = useNavigate();

  const [contact, setContact] = useState("");
  const [address, setAddress] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const requestKey = useRef(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!token) navigate("/login", { replace: true });
    else if (role !== "user") navigate("/", { replace: true });
    else fetchCart();
  }, [token, role, navigate, fetchCart]);

  const unavailable = cart.items.some(item => item.productId.archived || item.quantity > item.productId.stock);
  const handleConfirmOrder = async () => {
    if (inFlight.current) return;
    if (!contact.trim() || !address.trim()) return alert("Contact and address are required");
    if (!cart.items.length || unavailable || loading || error) return alert("Please check your cart");
    inFlight.current = true;
    setSubmitting(true);
    if (!requestKey.current) requestKey.current = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
    try {
      await API.post("/orders/create", {
        contact: contact.trim(), address: address.trim(), paymentMode: "COD", checkoutKey: requestKey.current,
      }, { headers: { Authorization: `Bearer ${token}` } });
      clearCart();
      navigate("/order-success", { state: { address, contact }, replace: true });
    } catch (err) {
      alert(err.response?.data?.error || "Order failed. Please try again.");
      await fetchCart();
    } finally { inFlight.current=false; setSubmitting(false); }
  };
  if (!token || role !== "user") return null;

  return (
    <Container sx={{ mt: 5 }}>
      <Typography variant="h5" sx={{ mb: 3, fontWeight: "bold" }}>
        Checkout
      </Typography>

      <TextField
        label="Contact Number"
        fullWidth
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        sx={{ mb: 3 }}
      />

      <TextField
        label="Delivery Address"
        fullWidth
        multiline
        rows={3}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        sx={{ mb: 3 }}
      />

      {(error || (!loading && !cart.items.length) || unavailable) && (
        <Typography color="error" sx={{ mb: 2 }}>{error || (unavailable ? "Some products are unavailable. Please update your cart." : "Your cart is empty.")}</Typography>
      )}
      <Button variant="contained" fullWidth disabled={submitting || loading || busy || !!error || !cart.items.length || unavailable} onClick={handleConfirmOrder}>
        {submitting ? "Placing order..." : "Confirm Order"}
      </Button>
    </Container>
  );
};

export default Checkout;
