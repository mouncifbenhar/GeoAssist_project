import { registrUser,loginUser,getUser } from "../services/auth.service.js";


export const register = async (req,res)=>{
    try{
        const user = await registrUser(req.body)
        return res.status(201).json({
            message:"User registered successfully",
        })
    }catch(error){
        res.status(500).json({
            message: error.message
        })
    }
}
export const login = async (req,res)=>{
    try{
        const {email,password} = req.body;
        const result = await loginUser(email,password);
        res.status(200).json({
            message:"login successful",
            user:result.user,
            token:result.token
        })

    }catch(error){
        res.status(401).json({
            message:error.message
        })
    }
}

export const getMe = async (req, res) => {
    const user_id = req.user.id;

    const user = await getUser(user_id);

    if (!user) {
        return res.status(404).json({
            message: "User doesn't exist"
        });
    }

    res.status(200).json({
        user
    });
};