import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import User from "../models/User.js";


export const loginUser = async (email, password) => {
    if (typeof email !== "string" || typeof password !== "string") {
        const error = new Error("Email and password are required");
        error.statusCode = 400;
        throw error;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
        const error = new Error("Email and password are required");
        error.statusCode = 400;
        throw error;
    }
    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
        const error = new Error("Invalid email or password");
        error.statusCode = 401;
        throw error;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
        const error = new Error("Invalid email or password");
        error.statusCode = 401;
        throw error;
    }

    const token = jwt.sign(
        {
            id: user._id.toString(),
            role: user.role
        },
        process.env.JWT_SECRET,
        { expiresIn: "24h" }
    );

    const userData = user.toObject();
    delete userData.password;

    return {
        user: userData,
        token
    };
};

export const getUser = async (userId) => {
    const user = await User.findById(userId).select("-password");
    if (!user) {
        return null;
    }
    return user.toObject();
};
