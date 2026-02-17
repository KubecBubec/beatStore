import { Router } from "express";
import passport from "passport";
import { config } from "../config.js";

export const authRouter = Router();

authRouter.get("/google", passport.authenticate("google", { scope: ["profile", "email"] }));

authRouter.get(
  "/google/callback",
  passport.authenticate("google", { failureRedirect: `${config.frontendUrl}/auth/login` }),
  (req, res) => {
    res.redirect(`${config.frontendUrl}/account/profile`);
  }
);

authRouter.post("/logout", (req, res, next) => {
  req.logout((logoutErr) => {
    if (logoutErr) {
      next(logoutErr);
      return;
    }
    req.session.destroy((sessionErr) => {
      if (sessionErr) {
        next(sessionErr);
        return;
      }
      res.clearCookie("sid");
      res.json({ ok: true });
    });
  });
});

authRouter.get("/me", (req, res) => {
  const user = req.session.user ?? null;
  res.json({
    user,
    isAdmin: !!user?.email && config.auth.adminEmails.includes(user.email.toLowerCase())
  });
});
