import express from "express"
import AuthMiddleware from "../middlewares/auth.middleware.js"
import authorizeRole from "../middlewares/authorize.middleware.js"
import { dashboard } from "../controller/technician.controller.js"

const router = express.Router();

router.get("/dashboard", AuthMiddleware , authorizeRole("technician"), dashboard)

export default router