const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const User = require("./models/User");
const bcrypt = require("bcryptjs");
const { escapeRegex } = require("./utils/validation");

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL || "https://campa-cola-1.onrender.com/auth/google/callback",
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = profile.emails?.[0]?.value?.trim().toLowerCase();
      const verified = profile._json?.email_verified === true || profile._json?.verified_email === true || profile.emails?.some(item=>item.verified===true);
      if (!email || !verified || !profile.id) return done(null,false);
      const linked = await User.findOne({googleId:profile.id}).select("+googleId +tokenVersion");
      if(linked) return done(null,linked.role==="user"?linked:false);
      const matches = await User.find({email: {$regex:`^${escapeRegex(email)}$`, $options:"i"}}).select("+googleId +tokenVersion +password").limit(2);
      if (matches.length > 1) return done(null,false);
      let user = matches[0];
      if (user) {
        // Only link an identifiable legacy Google account. Never auto-link a
        // password account purely by its (historically unverified) email.
        if (user.role !== "user" || user.googleId || !user.password ||
            !(await bcrypt.compare("google_oauth_login",user.password))) return done(null,false);
        user.googleId=profile.id;
        user.authProvider="google";
        user.password=undefined;
        user.tokenVersion=(user.tokenVersion||0)+1;
        await user.save();
      } else {
        user = await User.create({ name:profile.displayName || email, email, role:"user", authProvider:"google", googleId:profile.id });
      }
      return done(null,user);
    } catch (error) { return done(error); }
  }));
}
module.exports = passport;
