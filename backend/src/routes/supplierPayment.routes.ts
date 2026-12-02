import { Router } from "express";
import {
  createSupplierPayment,
  getPurchasePayments,
  getSupplierDueBalance,
  getSupplierDueList,
  getSupplierPayments,
} from "../controllers/supplierPayment.controller.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.get("/dues", getSupplierDueList);
router.get("/suppliers/:supplierId/balance", getSupplierDueBalance);
router.get("/suppliers/:supplierId/payments", getSupplierPayments);
router.post("/purchases/:purchaseId/payments", createSupplierPayment);
router.get("/purchases/:purchaseId/payments", getPurchasePayments);

export default router;
