import { getRuntimeConfig } from "./config/environment.js";

// Development remains compatible with the established ismailyattar database.
// Deployed environments must instead supply MONGODB_DB_NAME explicitly.
export const DB_NAME = getRuntimeConfig().mongo.dbName;
