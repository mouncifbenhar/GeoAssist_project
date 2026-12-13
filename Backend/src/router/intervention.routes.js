import express from "express";
import authMiddleware from "../middlewares/auth.middleware.js";
import authorizeRole from "../middlewares/authorize.middleware.js";
import {
    create,
    list,
    getDetails,
    listNearby,
    accept,
    updateStatus,
    addNote
} from "../controller/intervention.controller.js";

const router = express.Router();

router.get("/", authMiddleware, authorizeRole("client", "technician"), list);
router.post("/", authMiddleware, authorizeRole("client"), create);
router.get("/proches", authMiddleware, authorizeRole("technician"), listNearby);
router.get("/:id", authMiddleware, authorizeRole("client", "technician"), getDetails);
router.patch("/:id/prise-en-charge", authMiddleware, authorizeRole("technician"), accept);
router.patch("/:id/statut", authMiddleware, authorizeRole("technician"), updateStatus);
router.post("/:id/notes", authMiddleware, authorizeRole("client", "technician"), addNote);

export default router;
