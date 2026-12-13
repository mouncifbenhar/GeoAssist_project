import { getAreaStatistics } from "../services/stats.service.js";

// Converts a query date string (e.g. "2026-12-01") into a Date object
function parseDateQuery(rawValue, isEndOfDay) {
    if (typeof rawValue !== "string" || rawValue.trim().length === 0) {
        return null;
    }

    let dateText = rawValue.trim();
    if (isEndOfDay && /^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
        dateText = `${dateText}T23:59:59.999Z`;
    }

    const parsed = new Date(dateText);
    if (Number.isNaN(parsed.getTime())) {
        return null;
    }
    return parsed;
}

export const getStatsByArea = async (req, res) => {
    try {
        const rawStart = req.query.startDate || req.query.dateDebut;
        const rawEnd = req.query.endDate || req.query.dateFin;

        let startDate;
        let endDate;

        if (rawStart !== undefined) {
            startDate = parseDateQuery(rawStart, false);
            if (!startDate) {
                return res.status(400).json({
                    message: "Invalid startDate format. Use an ISO date such as YYYY-MM-DD"
                });
            }
        }

        if (rawEnd !== undefined) {
            endDate = parseDateQuery(rawEnd, true);
            if (!endDate) {
                return res.status(400).json({
                    message: "Invalid endDate format. Use an ISO date such as YYYY-MM-DD"
                });
            }
        }

        if (startDate && endDate && startDate > endDate) {
            return res.status(400).json({
                message: "startDate must be before or equal to endDate"
            });
        }

        const stats = await getAreaStatistics({
            clientId: req.user.id,
            startDate,
            endDate
        });

        return res.status(200).json({
            filters: {
                startDate: startDate ? startDate.toISOString() : null,
                endDate: endDate ? endDate.toISOString() : null
            },
            count: stats.length,
            stats
        });
    } catch (error) {
        return res.status(error.statusCode || 500).json({
            message: error.message
        });
    }
};
