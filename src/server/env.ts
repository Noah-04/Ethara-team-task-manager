import "dotenv/config";

const nodeEnv = process.env.NODE_ENV ?? "development";
const jwtSecret = process.env.JWT_SECRET ?? "dev-secret-change-me";

if (nodeEnv === "production" && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is required in production.");
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT ?? 3000),
  jwtSecret,
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173"
};
