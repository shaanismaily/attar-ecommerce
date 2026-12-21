// Load before the TypeScript test runner. This makes every test process fail
// closed if a test accidentally reaches the database before it has created
// its isolated MongoMemory replica set.
process.env.NODE_ENV = "test";

for (const key of [
  "SHAAN_CONFIG_PATH",
  "MONGODB_URI",
  "MONGODB_DB_NAME",
  "MONGODB_DATABASE_ENVIRONMENT",
  "MONGODB_ALLOWED_HOSTS",
]) {
  delete process.env[key];
}
