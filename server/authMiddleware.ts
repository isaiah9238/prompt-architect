import type { NextFunction, Request, Response } from "express";

export interface AuthErrorResponse {
  error: {
    code: "MISSING_AUTH_HEADER" | "INVALID_AUTH_SCHEME" | "MISSING_TOKEN" | "INVALID_TOKEN";
    message: string;
  };
}

export interface AuthenticatedRequest extends Request {
  authToken?: string;
}

export type TokenVerifier = (token: string) => boolean | Promise<boolean>;

function defaultTokenVerifier(token: string): boolean {
  const expectedToken = process.env.AUTH_BEARER_TOKEN;
  if (!expectedToken || expectedToken.length === 0) {
    return false;
  }
  return token === expectedToken;
}

export function createBearerAuthMiddleware(
  verifyToken: TokenVerifier = defaultTokenVerifier
) {
  return async function bearerAuthMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const authHeader = req.header("authorization");

    if (!authHeader) {
      const payload: AuthErrorResponse = {
        error: {
          code: "MISSING_AUTH_HEADER",
          message: "Authorization header is required.",
        },
      };
      res.status(401).json(payload);
      return;
    }

    const parts = authHeader.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      const payload: AuthErrorResponse = {
        error: {
          code: "INVALID_AUTH_SCHEME",
          message: "Authorization header must strictly match 'Bearer <token>'.",
        },
      };
      res.status(401).json(payload);
      return;
    }

    const token = parts[1].trim();
    if (!token) {
      const payload: AuthErrorResponse = {
        error: {
          code: "MISSING_TOKEN",
          message: "Bearer token must not be empty.",
        },
      };
      res.status(401).json(payload);
      return;
    }

    try {
      const isValid = await verifyToken(token);
      if (!isValid) {
        const payload: AuthErrorResponse = {
          error: {
            code: "INVALID_TOKEN",
            message: "Bearer token is invalid or unauthorized.",
          },
        };
        res.status(401).json(payload);
        return;
      }

      (req as AuthenticatedRequest).authToken = token;
      next();
    } catch {
      const payload: AuthErrorResponse = {
        error: {
          code: "INVALID_TOKEN",
          message: "Bearer token validation failed.",
        },
      };
      res.status(401).json(payload);
    }
  };
}

export const bearerAuthMiddleware = createBearerAuthMiddleware();