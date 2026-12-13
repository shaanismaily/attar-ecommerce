
import mongoose from "mongoose";
import {
  getRuntimeConfig,
  type RuntimeConfig,
} from "../config/environment.js";

let connectionPromise: Promise<typeof mongoose> | null = null;
let transactionSupportVerified = false;

mongoose.connection.on("disconnected", () => {
  connectionPromise = null;
  transactionSupportVerified = false;
});

const assertTransactionSupport = async () => {
  const database = mongoose.connection.db;

  if (!database) {
    throw new Error(
      "MongoDB connection was established without a database handle"
    );
  }

  const hello = await database.admin().command({ hello: 1 });

  const isReplicaSet = typeof hello.setName === "string";
  const isMongos = hello.msg === "isdbgrid";

  if (!isReplicaSet && !isMongos) {
    throw new Error(
      "MongoDB transactions require a replica set or sharded cluster"
    );
  }
};

const verifyConnectedDatabase = async (configuration: RuntimeConfig) => {
  if (mongoose.connection.name !== configuration.mongo.dbName) {
    throw new Error("MongoDB connected to an unexpected database name");
  }

  if (!transactionSupportVerified) {
    await assertTransactionSupport();
    transactionSupportVerified = true;
  }
};

const connectDB = async (): Promise<typeof mongoose> => {
  const configuration = getRuntimeConfig();

  if (mongoose.connection.readyState === 1) {
    await verifyConnectedDatabase(configuration);
    return mongoose;
  }

  transactionSupportVerified = false;

  if (!connectionPromise) {
    const mongoUri = configuration.mongo.uri;

    if (!mongoUri) {
      throw new Error("MONGODB_URI is not configured");
    }

    connectionPromise = mongoose
      .connect(mongoUri, {
        dbName: configuration.mongo.dbName,
        autoIndex: configuration.mongo.autoIndex,
      })
      .then(async () => {
        await verifyConnectedDatabase(configuration);

        console.log(
          `MongoDB connected (host=${mongoose.connection.host}, database=${mongoose.connection.name}, transactions=enabled)`
        );

        return mongoose;
      })
      .catch(async (error: unknown) => {
        connectionPromise = null;
        transactionSupportVerified = false;

        // Close the connection if transaction validation failed after MongoDB had already connected.
        if (mongoose.connection.readyState === 1) {
          await mongoose.disconnect().catch(() => undefined);
        }

        throw error;
      });
  }

  return connectionPromise;
};

export default connectDB;
