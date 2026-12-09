import bcrypt from "bcrypt"
import User from "../models/User.js"
import jwt from "jsonwebtoken"



export const registrUser = async (userData) => {
    try{
    const {name , email , password} = userData
    
    const hashedPassword = await bcrypt.hash(password,10)

    const newUser = new User({
        name,
        email,
        password: hashedPassword
    })

    await newUser.save();
    const userObject = newUser.toObject()
    delete userObject.password
    return newUser

    }catch(error){
     console.log(error.message)
     throw error
    }
    
}
export const loginUser = async (email, password) => {
    const user = await User.findOne({email});
    if(!user){
        throw new Error("Invalid email or password")
    }

    const isPasswordValid = await bcrypt.compare(password, user.password)
    if(!isPasswordValid){
        throw new Error("Invalid email or password")
    }
    const token = jwt.sign(
        {
            id: user._id,
            role: user.role
        },
        process.env.JWT_SECRET,
        {expiresIn:"1h"}
    )

    const userObject = user.toObject();
    delete userObject.password
    return {
        user: userObject,
        token
    }
}

export const getUser = async (user_id) => {
    const user = await User.findById(user_id);

    if (!user) {
        return null;
    }

    const userObject = user.toObject();
    delete userObject.password;

    return userObject;
};


