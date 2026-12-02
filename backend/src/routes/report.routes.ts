import { Router } from "express";

import {
  getExpenseBreakdown,
  getInventoryValuation,
  getProductPerformance,
  getProfitAndLoss,
  getSalesBreakdown,
} from "../controllers/report.controller.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.get("/profit-loss", getProfitAndLoss);
router.get("/sales-breakdown", getSalesBreakdown);
router.get("/expense-breakdown", getExpenseBreakdown);
router.get("/product-performance", getProductPerformance);
router.get("/inventory-valuation", getInventoryValuation);

export default router;
