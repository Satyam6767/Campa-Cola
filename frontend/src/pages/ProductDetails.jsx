import { useEffect, useState, useContext } from "react";
import { CartContext } from "../context/CartContext";
import { AuthContext } from "../context/AuthContext";
import { useNavigate, useParams } from "react-router-dom";
import API from "../api/api";
import { Container, Typography, CardMedia, Button, CircularProgress } from "@mui/material";

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token, role } = useContext(AuthContext);

  const [product, setProduct] = useState(null);
  const [error,setError] = useState("");
  const { addToCart } = useContext(CartContext);

  const fetchProduct = async () => {
    setProduct(null); setError("");
    try {
      const { data } = await API.get(`/products/${id}`);
      setProduct(data);
    } catch (error) {
      setError(error.response?.status===404?"Product not found":"Unable to load product.");
    }
  };

  useEffect(() => { fetchProduct(); }, [id]);
  const handleAddToCart = async () => {
    if (!token) return navigate("/login");
    if (role !== "user") return;
    await addToCart(product);
  };

  if (error) return <Container sx={{ mt: 4 }}><Typography color="error">{error}</Typography></Container>;
  if (!product)
    return (
      <CircularProgress
        sx={{ mt: 10, display: "block", mx: "auto" }}
      />
    );

  return (
    <Container sx={{ mt: 4 }}>
      <CardMedia
        component="img"
        image={product.image}
        height="300"
        sx={{ objectFit: "contain", mb: 3 }}
      />
      <Typography variant="h5" sx={{ fontWeight: "bold" }}>
        {product.title}
      </Typography>
      <Typography variant="h6" color="green" sx={{ mt: 1 }}>
        ₹{product.price}
      </Typography>
      <Typography sx={{ mt: 2 }}>{product.description}</Typography>

      <Button
        variant="contained"
        sx={{ mt: 3 }}
        disabled={product.stock <= 0 || role === "admin"}
        onClick={handleAddToCart}
      >
        {product.stock <= 0 ? "Out of Stock" : "Add to Cart"}
      </Button>
    </Container>
  );
};

export default ProductDetails;
