import { v2 as cloudinary } from "cloudinary";
import { promises as fs } from "fs";
import { getRuntimeConfig } from "../config/environment.js";

const configureCloudinary = () => {
    const { cloudinary: configuration } = getRuntimeConfig();

    cloudinary.config({
        cloud_name: configuration.cloudName,
        api_key: configuration.apiKey,
        api_secret: configuration.apiSecret,
        secure: true,
    });

    return configuration;
};

export const removeTemporaryFile = async (localFilePath: string) => {
    if (!localFilePath) return;

    await fs.unlink(localFilePath).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") {
            console.error("Temporary upload cleanup failed:", error);
        }
    });
};

const uploadOnCloudinary = async(localFilePath: string) => {
    try {
        if (!localFilePath) return null

        const configuration = configureCloudinary();
        const response = await cloudinary.uploader.upload(localFilePath, {
            resource_type: "image",
            folder: configuration.uploadFolder,
            allowed_formats: ["jpg", "jpeg", "png", "webp", "avif"],
            overwrite: false,
            unique_filename: true,
        })

        return response;
    } catch (error) {
        console.error("Cloudinary upload failed", {
            errorName: error instanceof Error ? error.name : "UnknownError",
        });
        return null;
    } finally {
        await removeTemporaryFile(localFilePath);
    }
}

const deleteFromCloudinary = async(publicId: string) => {
    try {
        if (!publicId) return null

        configureCloudinary();
        return await cloudinary.uploader.destroy(publicId, {
            resource_type: "image",
            invalidate: true,
        })
    } catch (error) {
        if (error instanceof Error) {
            throw Error(error.message)
        } else {
            throw Error("Could not delete from cloudinary")
        }
    }
}

export { uploadOnCloudinary, deleteFromCloudinary };
