import "express-session";

declare global {
  namespace Express {
    interface User {
      id: string;
      email: string;
      name?: string | null;
    }
  }
}

declare module "express-session" {
  interface SessionData {
    user?: {
      id: string;
      email: string;
      name?: string | null;
    };
  }
}
