// Returns 404 when no route matches the request
export const notFoundHandler = (req, res) => {
    return res.status(404).json({
        message: `Route ${req.method} ${req.originalUrl} not found`
    });
};

export const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (err instanceof SyntaxError && err.status === 400) {
        return res.status(400).json({ message: "Invalid JSON payload" });
    }

    if (err.name === "ValidationError") {
        return res.status(400).json({ message: err.message });
    }

    if (err.name === "CastError") {
        return res.status(400).json({ message: `Invalid value for ${err.path}` });
    }

    if (err.code === 11000) {
        return res.status(409).json({ message: "Duplicate resource already exists" });
    }

    return res.status(err.statusCode || 500).json({
        message: err.message || "Internal server error"
    });
};
