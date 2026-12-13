import express from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import authorizeRole from "../middlewares/authorize.middleware.js";
import {
    updatePosition,
    updateAvailability
} from "../controller/technician.controller.js";

const router = express.Router();

router.patch("/me/position", authMiddleware, authorizeRole("technician"), updatePosition);
router.patch("/me/disponibilite", authMiddleware, authorizeRole("technician"), updateAvailability);

export default router;
