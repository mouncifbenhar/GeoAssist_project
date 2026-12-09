import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        require: true,
        unique: true,
        lowercase: true
    },
    password: {
        type: String,
        required:true
    },
    role:{
        type:String,
        enum:["client","technician"],
        default:"client"
    }
})

const User = mongoose.model("User", userSchema)

export default User