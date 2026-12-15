import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export type AuthErrorCode =
  | "MISSING_AUTH_HEADER"
  | "INVALID_AUTH_SCHEME"
  | "MISSING_TOKEN"
  | "INVALID_TOKEN";

export interface AuthErrorResponse {
  error: {
    code: AuthErrorCode;
    message: string;
  };
}

export interface AuthenticatedRequest extends Request {
  authToken?: string;
}

export type TokenValidationResult =
  | boolean
  | {
      valid: boolean;
      code?: "INVALID_TOKEN" | "MISSING_TOKEN";
      message?: string;
    };

export type TokenVerifier = (
  token: string
) => TokenValidationResult | Promise<TokenValidationResult>;

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

function defaultTokenVerifier(token: string): TokenValidationResult {
  const expectedToken = process.env.AUTH_BEARER_TOKEN;
  if (!expectedToken || expectedToken.length === 0) {
    return {
      valid: false,
      code: "INVALID_TOKEN",
      message: "Bearer token is invalid or unauthorized.",
    };
  }
  return constantTimeEquals(token, expectedToken);
}

function sendAuthError(
  res: Response,
  code: AuthErrorCode,
  message: string
): void {
  const payload: AuthErrorResponse = {
    error: {
      code,
      message,
    },
  };
  res.status(401).json(payload);
}

export function createBearerAuthMiddleware(
  verifyToken: TokenVerifier = defaultTokenVerifier
) {
  return async function bearerAuthMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const rawHeader = req.header("authorization");

    if (rawHeader === undefined || rawHeader.trim().length === 0) {
      sendAuthError(res, "MISSING_AUTH_HEADER", "Authorization header is required.");
      return;
    }

    const parts = rawHeader.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      sendAuthError(
        res,
        "INVALID_AUTH_SCHEME",
        "Authorization header must strictly match 'Bearer <token>'."
      );
      return;
    }

    const token = parts[1];
    if (!token || token.length === 0) {
      sendAuthError(res, "MISSING_TOKEN", "Bearer token must not be empty.");
      return;
    }

    try {
      const outcome = await verifyToken(token);
      if (typeof outcome === "boolean") {
        if (!outcome) {
          sendAuthError(
            res,
            "INVALID_TOKEN",
            "Bearer token is invalid, expired, or unauthorized."
          );
          return;
        }
      } else if (!outcome.valid) {
        const code: "INVALID_TOKEN" | "MISSING_TOKEN" =
          outcome.code === "MISSING_TOKEN" ? "MISSING_TOKEN" : "INVALID_TOKEN";
        const message =
          outcome.message ??
          (code === "MISSING_TOKEN"
            ? "Bearer token must not be empty."
            : "Bearer token is invalid, expired, or unauthorized.");
        sendAuthError(res, code, message);
        return;
      }

      (req as AuthenticatedRequest).authToken = token;
      next();
    } catch {
      sendAuthError(
        res,
        "INVALID_TOKEN",
        "Bearer token validation failed."
      );
    }
  };
}

export const bearerAuthMiddleware = createBearerAuthMiddleware();