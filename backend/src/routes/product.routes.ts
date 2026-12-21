import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import { 
    createProduct,
    updateProductImages,
    updateProduct,
    deleteProduct,
    getAdminProducts,
    getProducts,
    getProduct,
    getFeaturedProduct
} from "../controllers/product.controller.js";
import { Router } from "express";

const router = Router();

// Anyone can view products
router.get("/products", getProducts);
router.get("/products/featured", getFeaturedProduct);
router.get("/products/:slug", getProduct);

// Only admin can modify products
router.get("/admin/products", verifyJWT, verifyAdmin, getAdminProducts);
router.post("/admin/products", verifyJWT, verifyAdmin, upload.array("images", 5), createProduct);
router.patch("/admin/products/:productId/images", verifyJWT, verifyAdmin, upload.array("images", 5), updateProductImages);
router.patch("/admin/products/:productId", verifyJWT, verifyAdmin, updateProduct);
router.delete("/admin/products/:productId", verifyJWT, verifyAdmin, deleteProduct);

export default router
