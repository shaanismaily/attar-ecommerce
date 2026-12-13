import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_MONGODB_DB_NAME,
  createRuntimeConfig,
} from "./environment.js";

const productionEnvironment = (): Record<string, string> => ({
  NODE_ENV: "production",
  DEPLOYMENT_ENVIRONMENT: "production",
  MONGODB_URI: "mongodb://cluster.example.test:27017/ismailyattar?replicaSet=rs0",
  MONGODB_DB_NAME: "ismailyattar",
  MONGODB_DATABASE_ENVIRONMENT: "production",
  MONGODB_ALLOWED_HOSTS: "cluster.example.test",
  CORS_ORIGIN: "https://store.example.test",
  ACCESS_TOKEN_SECRET: "test-access-token-secret-with-at-least-32-characters",
  ACCESS_TOKEN_EXPIRY: "1h",
  REFRESH_TOKEN_SECRET: "test-refresh-token-secret-with-at-least-32-characters",
  REFRESH_TOKEN_EXPIRY: "7d",
  COOKIE_SECURE: "true",
  COOKIE_SAME_SITE: "none",
  CLOUDINARY_CLOUD_NAME: "isolated-test-cloud",
  CLOUDINARY_API_KEY: "isolated-test-key",
  CLOUDINARY_API_SECRET: "isolated-test-secret",
  CLOUDINARY_UPLOAD_FOLDER: "shaan-v1",
  SHIPPING_FLAT_RATE_PAISE: "6000",
  SHIPPING_ALLOW_FREE: "false",
  SHIPPING_SERVICEABLE_COUNTRIES: "India",
  SHIPPING_SERVICEABLE_STATES: "*",
});

test("keeps the established database name for local development", () => {
  const configuration = createRuntimeConfig({ NODE_ENV: "development" });

  assert.equal(configuration.mongo.dbName, DEFAULT_MONGODB_DB_NAME);
  assert.equal(configuration.shipping.flatRatePaise, 0);
  assert.deepEqual(configuration.cors.allowedOrigins, []);
});

test("requires explicit and consistent deployed MongoDB configuration", () => {
  const missingDatabaseName = productionEnvironment();
  delete missingDatabaseName.MONGODB_DB_NAME;
  assert.throws(
    () => createRuntimeConfig(missingDatabaseName),
    /MONGODB_DB_NAME must be explicitly configured/
  );

  const stagingUsingProductionDatabase = productionEnvironment();
  stagingUsingProductionDatabase.DEPLOYMENT_ENVIRONMENT = "staging";
  stagingUsingProductionDatabase.MONGODB_DATABASE_ENVIRONMENT = "staging";
  assert.throws(
    () => createRuntimeConfig(stagingUsingProductionDatabase),
    /Staging must use a distinct MONGODB_DB_NAME/
  );

  const mismatchedUriDatabase = productionEnvironment();
  mismatchedUriDatabase.MONGODB_URI =
    "mongodb://cluster.example.test:27017/a-different-database?replicaSet=rs0";
  assert.throws(
    () => createRuntimeConfig(mismatchedUriDatabase),
    /MONGODB_URI database name must match MONGODB_DB_NAME/
  );

  const productionBypassAttempt = productionEnvironment();
  productionBypassAttempt.DEPLOYMENT_ENVIRONMENT = "development";
  assert.throws(
    () => createRuntimeConfig(productionBypassAttempt),
    /DEPLOYMENT_ENVIRONMENT must be staging or production/
  );
});

test("accepts a fully explicit production configuration", () => {
  const configuration = createRuntimeConfig(productionEnvironment());

  assert.equal(configuration.mongo.dbName, "ismailyattar");
  assert.deepEqual(configuration.mongo.allowedHosts, ["cluster.example.test"]);
  assert.equal(configuration.cookies.secure, true);
  assert.equal(configuration.cookies.sameSite, "none");
  assert.equal(configuration.shipping.flatRatePaise, 6000);
  assert.deepEqual(configuration.shipping.serviceableCountries, ["india"]);
  assert.equal(configuration.shipping.serviceableStates, "*");
});

test("requires an explicit free-shipping opt-in in deployed environments", () => {
  const configuration = productionEnvironment();
  configuration.SHIPPING_FLAT_RATE_PAISE = "0";

  assert.throws(
    () => createRuntimeConfig(configuration),
    /SHIPPING_ALLOW_FREE=true/
  );
});
