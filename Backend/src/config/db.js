import mongoose from "mongoose"

const connectDB = async () => {
    try{
        await mongoose.connect(process.env.MONGO_URI)
        console.log("mongoose connected successefully");
    } catch (error){
        console.error("mongoose connected failed:",error.message);
    }
}

export default connectDB

