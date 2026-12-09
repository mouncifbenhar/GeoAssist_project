import express from "express"
import AuthMiddleware from "../middlewares/auth.middleware.js"
import authorizeRole from "../middlewares/authorize.middleware.js"
import { dashboard } from "../controller/client.controller.js"

const router = express.Router();

router.get("/dashboard", AuthMiddleware , authorizeRole("client"), dashboard)

export default router