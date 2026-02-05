import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  // Home page
  index("routes/home.tsx"),
  route("privacy-policy", "routes/privacy-policy.tsx"),
  route("terms-of-service", "routes/terms-of-service.tsx"),
  route("cookies-policy", "routes/cookies-policy.tsx"),
  route("contact", "routes/contact.tsx"),

  // Optionally, a 404 or fallback route
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
