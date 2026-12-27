import { useContext, useEffect } from "react";
import { CartContext } from "../context/CartContext";
import { AuthContext } from "../context/AuthContext";
import { Container, Typography, Box, Button, IconButton, TextField } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import { useNavigate } from "react-router-dom";

const Cart = () => {
  const { token, role } = useContext(AuthContext);
  const { cart, loading, error, busy, fetchCart, updateQty, removeItem } = useContext(CartContext);
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) navigate("/login", { replace: true });
    else if (role !== "user") navigate("/", { replace: true });
  }, [token, role, navigate]);

  if (!token || role !== "user") return null;
  if (loading && !cart.items.length) return <Container sx={{ mt: 4 }}><Typography>Loading cart...</Typography></Container>;
  if (error) return <Container sx={{ mt: 4 }}><Typography color="error">{error}</Typography><Button onClick={fetchCart}>Retry</Button></Container>;
  const unavailable = cart.items.some(item => item.productId.archived || item.quantity > item.productId.stock);

  return (
    <Container sx={{ mt: 4 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>
        My Cart
      </Typography>

      {cart.items.length === 0 ? (
        <Typography>Your cart is empty!</Typography>
      ) : (
        cart.items.map((item) => (
          <Box
            key={item.productId._id}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              p: 2,
              border: "1px solid #ddd",
              borderRadius: 2,
              mb: 2,
            }}
          >
            <img
              src={item.productId.image}
              width="70"
              height="70"
              style={{ objectFit: "contain" }}
            />

            <Box flex={1}>
              <Typography fontWeight="bold">{item.productId.title}</Typography>
              <Typography>₹{item.productId.price}</Typography>
              {(item.productId.archived || item.quantity > item.productId.stock) && <Typography color="error" variant="caption">Unavailable quantity</Typography>}
            </Box>

            <TextField
              type="number"
              size="small"
              value={item.quantity}
              disabled={busy || item.productId.archived}
              inputProps={{ min: 1, step: 1 }}
              onChange={(e) => { const qty=Number(e.target.value); if(Number.isSafeInteger(qty)&&qty>0) updateQty(item.productId._id,qty); }}
              sx={{ width: "70px" }}
            />

            <IconButton
              color="error" disabled={busy}
              onClick={() => removeItem(item.productId._id)}
            >
              <DeleteIcon />
            </IconButton>
          </Box>
        ))
      )}

      {cart.items.length > 0 && (
        <Button
          fullWidth
          variant="contained"
          disabled={busy || unavailable}
          onClick={() => navigate("/checkout")}
          sx={{ mt: 3 }}
        >
          Proceed to Checkout
        </Button>
      )}
    </Container>
  );
};

export default Cart;
