const path = require("node:path");

const { getSentryExpoConfig } = require("@sentry/react-native/metro");
const { withNativeWind } = require("nativewind/metro");

const config = getSentryExpoConfig(__dirname, {
  autoWrapExpoRouterErrorBoundary: true,
});

// expo-sqlite's web build ships a .wasm file. Needed for `expo export -p web`,
// which also builds the API routes for deployment.
config.resolver.assetExts.push("wasm");

// Development only: API routes load these big server packages from node_modules
// instead of bundling them. Each route is its own bundle, and the dev server
// keeps every one in memory and evaluates it again after any file change, so
// ~2000 modules per route ran it out of memory. Exports for production still
// bundle them (`exporting`), since a deployed server has no node_modules.
const SERVER_EXTERNALS = [
  "@sentry/node",
  "inngest",
  "inngest/edge",
  "@inngest/middleware-sentry",
  "unpdf",
  "drizzle-orm",
  "drizzle-orm/pg-core",
  "drizzle-orm/neon-http",
  "@neondatabase/serverless",
  "@clerk/backend",
  "@clerk/backend/webhooks",
  "@clerk/backend/errors",
  "libphonenumber-js",
];
const externalShim = (name) =>
  path.join(
    __dirname,
    "scripts/dev-server-externals",
    `${name.replace("@", "").replaceAll("/", "__")}.js`,
  );
const isServerBundle = (environment) =>
  environment === "node" || environment === "react-server";
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const options = context.customResolverOptions;
  if (
    !options?.exporting &&
    isServerBundle(options?.environment) &&
    SERVER_EXTERNALS.includes(moduleName)
  ) {
    return { type: "sourceFile", filePath: externalShim(moduleName) };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: "./src/global.css" });
