import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js";
import authRoutes from "./router/auth.routes.js"
import technicianRoutes from "./router/technician.routes.js"
import clientRoutes from "./router/client.routes.js"



dotenv.config();
const app = express()
connectDB()



app.use(express.json())
app.use("/api/auth", authRoutes)
app.use("/api/technician", technicianRoutes)
app.use("/api/client", clientRoutes)
app.get("/api/test",(req,res)=>{
    res.status(200).json({
        message:"Backend is working"
    })
})

app.listen(process.env.PORT,()=>{
    console.log("lestning on port"+" "+process.env.PORT)
})