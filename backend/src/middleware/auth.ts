import { NextFunction, Request, Response } from "express";
import { config } from "../config.js";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.session.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const email = req.session.user?.email?.toLowerCase();
  if (!email) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  if (!config.auth.adminEmails.includes(email)) {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}
