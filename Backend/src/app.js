import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js";
import authRoutes from "./router/Auth.Routes.js"



dotenv.config();
const app = express()
connectDB()



app.use(express.json())
app.use("/api/auth", authRoutes)

app.get("/api/test",(req,res)=>{
    res.status(200).json({
        message:"Backend is working"
    })
})

app.listen(process.env.PORT,()=>{
    console.log("lestning on port"+" "+process.env.PORT)
})