import { Router } from "express";
import {
    getFinishedInventory,
    getFinishedStockMovements,
    getInventoryOverview,
    getRawMaterialInventory,
    getRawMaterialMovements,
    recordFinishedStockAdjustment,
    recordRawMaterialStockAdjustment,
} from "../controllers/inventory.controller.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.get("/overview", getInventoryOverview);
router.get("/finished-products", getFinishedInventory);
router.get("/raw-materials", getRawMaterialInventory);
router.get("/stock-movements", getFinishedStockMovements);
router.get("/raw-material-movements", getRawMaterialMovements);
router.post(
    "/finished-products/:variantId/adjustments",
    recordFinishedStockAdjustment
);
router.post(
    "/raw-materials/:rawMaterialId/adjustments",
    recordRawMaterialStockAdjustment
);

export default router;
