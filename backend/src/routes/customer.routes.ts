import { Router } from "express";
import { getCustomers, getCustomerProfileDetails, getCustomerTransactionHistory } from "../controllers/customer.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";

const router = Router();

router.use(verifyJWT, verifyAdmin);

router.get("/", getCustomers);
router.get("/:customerId", getCustomerProfileDetails);
router.get(
    "/:customerId/transactions",
    getCustomerTransactionHistory
);

export default router;
