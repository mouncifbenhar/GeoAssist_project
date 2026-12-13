import { loginUser, getUser } from "../services/auth.service.js";

/**
 * Handles POST /api/auth/login.
 * Receives: req.body { email, password }.
 * Returns: 200 with { message, user, token } or error status.
 */
export const login = async (req, res) => {
    try {
        const email = req.body?.email;
        const password = req.body?.password;

        const result = await loginUser(email, password);

        return res.status(200).json({
            message: "Login successful",
            user: result.user,
            token: result.token
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};

/**
 * Handles GET /api/auth/me.
 * Receives: req.user.id from JWT authMiddleware.
 * Returns: 200 with { user }, or 404 if user no longer exists.
 */
export const getMe = async (req, res) => {
    try {
        const user = await getUser(req.user.id);

        if (!user) {
            return res.status(404).json({
                message: "User doesn't exist"
            });
        }

        return res.status(200).json({ user });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};
