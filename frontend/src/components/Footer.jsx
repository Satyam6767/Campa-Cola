
import { Box, Typography, Container, Grid, Link } from "@mui/material";
import "../mystyle/Footer.css";

const Footer = () => {
  return (
    <Box className="footer">
      <Container maxWidth="lg">
        <Grid
          container
          spacing={{ xs: 3, sm: 4, md: 5 }}
          alignItems="flex-start"
        >
          {/* BRAND */}
          <Grid item xs={12} sm={6} md={3}>
            <Box className="footer-brand">
              <img
                src="/final-logo.jpeg"
                alt="Campa Cola Logo"
                className="footer-logo"
                loading="lazy"
              />

              <Typography className="footer-title">
                Campa Cola
              </Typography>

              <Typography className="footer-desc">
                Janki Enterprises is an authorized distributor of Campa Cola,
                delivering quality and refreshment with trust and reliability.
              </Typography>
            </Box>
          </Grid>

          {/* QUICK LINKS */}
          <Grid item xs={12} sm={6} md={3}>
            <Typography className="footer-heading">
              Quick Links
            </Typography>

            <ul className="footer-links">
              <li>
                <Link href="/" underline="none">
                  Home
                </Link>
              </li>

              <li>
                <Link href="/products" underline="none">
                  Products
                </Link>
              </li>

              <li>
                <Link href="/about" underline="none">
                  About
                </Link>
              </li>

              <li>
                <Link href="/contact" underline="none">
                  Contact
                </Link>
              </li>
            </ul>
          </Grid>

          {/* CONTACT */}
          <Grid item xs={12} sm={6} md={3}>
            <Typography className="footer-heading">
              Contact
            </Typography>

            <Typography className="footer-text">
              <span className="footer-icon">📍</span>
              <span>
                Station Road, Near Pani Tanki, Pupri, 843320 Bihar, India
              </span>
            </Typography>

            <Typography className="footer-text">
              <span className="footer-icon">📞</span>
              <span>+91 8210038214</span>
            </Typography>

            <Typography className="footer-text">
              <span className="footer-icon">✉️</span>
              <span className="footer-email">
                Jankienterprises252522@gmail.com
              </span>
            </Typography>
          </Grid>

          {/* MAP */}
          <Grid item xs={12} sm={6} md={3}>
            <Typography className="footer-heading">
              Find Us
            </Typography>

            <Box className="footer-map">
              <iframe
                title="Janki Enterprises Location"
                src="https://www.google.com/maps/embed?pb=!1m17!1m12!1m3!1d617.3071862942337!2d85.69986313482154!3d26.473547908716775!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m2!1m1!2zMjbCsDI4JzI0LjIiTiA4NcKwNDInMDEuOSJF!5e0!3m2!1sen!2sin!4v1782622496076!5m2!1sen!2sin"
                width="100%"
                height="180"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </Box>
          </Grid>
        </Grid>

        {/* COPYRIGHT */}
        <Box className="footer-bottom">
          <Typography className="footer-copy">
            © 2026 Janki Enterprises | Campa Cola Distributor
          </Typography>
        </Box>
      </Container>
    </Box>
  );
};

export default Footer;