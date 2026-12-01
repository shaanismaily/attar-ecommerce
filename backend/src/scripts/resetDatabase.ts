import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../db/index.js";
import { DB_NAME } from "../constants.js";

const EXPECTED_DB_NAME = "ismailyattar";
const CONFIRMATION = "RESET-ismailyattar";
const isConfirmed = process.argv.includes(`--confirm=${CONFIRMATION}`);

const run = async () => {
    let session: mongoose.ClientSession | undefined;

    try {
        // Safety check: the script must target the intended database.
        if (DB_NAME !== EXPECTED_DB_NAME) {
            throw new Error(
                `DB_NAME mismatch. Expected ${EXPECTED_DB_NAME}, received ${DB_NAME}`
            );
        }

        await connectDB();

        const database = mongoose.connection.db;

        if (!database) {
            throw new Error("Database connection is unavailable.");
        }

        if (mongoose.connection.name !== EXPECTED_DB_NAME) {
            throw new Error(
                `Connected to unexpected database: ${mongoose.connection.name}`
            );
        }

        // Preserve the existing admin accounts.
        const usersCollection = database.collection("users");
        const adminCount = await usersCollection.countDocuments({
            role: "admin",
        });

        if (adminCount === 0) {
            throw new Error(
                "No admin account found. Reset cancelled for safety."
            );
        }

        // Get every regular collection. Never drop collections or indexes.
        const collections = await database
            .listCollections({}, { nameOnly: true })
            .toArray();

        const collectionNames = collections
            .filter(
                (collection) =>
                    collection.type === "collection" &&
                    !collection.name.startsWith("system.")
            )
            .map((collection) => collection.name);

        console.log("\n=================================");
        console.log("DATABASE RESET PREVIEW");
        console.log("=================================");
        console.log(`Database: ${EXPECTED_DB_NAME}`);
        console.log(`Admin accounts to preserve: ${adminCount}\n`);

        for (const name of collectionNames) {
            const collection = database.collection(name);

            if (name === "users") {
                const nonAdminCount = await collection.countDocuments({
                    role: { $ne: "admin" },
                });

                console.log(
                    `${name}: ${nonAdminCount} non-admin documents to delete; ${adminCount} admins preserved`
                );
            } else {
                const count = await collection.countDocuments();

                console.log(`${name}: ${count} documents to delete`);
            }
        }

        if (!isConfirmed) {
            console.log("\nDRY RUN ONLY. No documents were deleted.");
            console.log(
                `To execute the reset, run with: --confirm=${CONFIRMATION}`
            );
            return;
        }

        console.log("\nStarting confirmed database reset...");

        session = await mongoose.startSession();

        await session.withTransaction(async () => {
            for (const name of collectionNames) {
                const collection = database.collection(name);

                if (name === "users") {
                    // Keep admin accounts and delete every other user.
                    await collection.deleteMany(
                        { role: { $ne: "admin" } },
                        { session }
                    );
                } else {
                    // Delete all documents, but preserve the collection and indexes.
                    await collection.deleteMany({}, { session });
                }
            }

            const remainingAdmins = await usersCollection.countDocuments(
                { role: "admin" },
                { session }
            );

            if (remainingAdmins !== adminCount) {
                throw new Error(
                    "Admin account count changed. Aborting transaction."
                );
            }
        });

        console.log("\n=================================");
        console.log("DATABASE RESET COMPLETED");
        console.log("=================================");
        console.log(`Database: ${EXPECTED_DB_NAME}`);
        console.log(`Preserved admin accounts: ${adminCount}`);
        console.log("All other collection documents were deleted.");
    } catch (error) {
        console.error("\nDATABASE RESET FAILED:");

        if (error instanceof Error) {
            console.error(error.message);
        } else {
            console.error(error);
        }

        process.exitCode = 1;
    } finally {
        if (session) {
            await session.endSession();
        }

        await mongoose.disconnect();
    }
};

run();
