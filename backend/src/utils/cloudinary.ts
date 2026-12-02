import { v2 as cloudinary } from "cloudinary";
import { promises as fs } from "fs";

cloudinary.config({ 
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME, 
    api_key: process.env.CLOUDINARY_API_KEY, 
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const removeTemporaryFile = async (localFilePath: string) => {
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

        const response = await cloudinary.uploader.upload(localFilePath, {
            resource_type: "image"
        })

        return response;
    } catch (error) {
        console.error("Cloudinary Upload Error:", error);
        return null;
    } finally {
        await removeTemporaryFile(localFilePath);
    }
}

const deleteFromCloudinary = async(publicId: string) => {
    try {
        if (!publicId) return null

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
