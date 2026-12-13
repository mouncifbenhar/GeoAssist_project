import mongoose from "mongoose";
import Intervention from "../models/Intervention.js";


export const getAreaStatistics = async ({ clientId, startDate, endDate } = {}) => {
    if (!clientId || !mongoose.Types.ObjectId.isValid(clientId)) {
        const error = new Error("Valid client ID is required");
        error.statusCode = 400;
        throw error;
    }

    const matchFilter = {
        client: new mongoose.Types.ObjectId(clientId)
    };

    if (startDate || endDate) {
        matchFilter.createdAt = {};
        if (startDate) {
            matchFilter.createdAt.$gte = startDate;
        }
        if (endDate) {
            matchFilter.createdAt.$lte = endDate;
        }
    }

    const pipeline = [
        // Step 1: Filter by the connected client and optional period
        { $match: matchFilter },

        // Step 2: Group by sector and calculate totals and average resolution time (ms)
        {
            $group: {
                _id: "$area",
                totalInterventions: { $sum: 1 },
                completedInterventions: {
                    $sum: {
                        $cond: [{ $eq: ["$status", "terminee"] }, 1, 0]
                    }
                },
                averageResolutionTimeMs: {
                    $avg: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$status", "terminee"] },
                                    { $ne: ["$closedAt", null] },
                                    { $ne: ["$createdAt", null] }
                                ]
                            },
                            { $subtract: ["$closedAt", "$createdAt"] },
                            null
                        ]
                    }
                }
            }
        },

        // Step 3: Load sector details (works for both active and inactive sectors)
        {
            $lookup: {
                from: "areas",
                localField: "_id",
                foreignField: "_id",
                as: "area"
            }
        },
        {
            $unwind: {
                path: "$area",
                preserveNullAndEmptyArrays: true
            }
        },

        // Step 4: Format output in minutes, or "non renseigné" if no intervention is closed
        {
            $project: {
                _id: 0,
                areaId: "$_id",
                areaCode: "$area.code",
                areaLabel: "$area.label",
                active: "$area.active",
                totalInterventions: 1,
                completedInterventions: 1,
                averageResolutionTimeMinutes: {
                    $cond: [
                        { $ne: ["$averageResolutionTimeMs", null] },
                        {
                            $round: [
                                { $divide: ["$averageResolutionTimeMs", 60000] },
                                2
                            ]
                        },
                        "non renseigné"
                    ]
                }
            }
        },

        // Step 5: Sort by highest intervention count
        {
            $sort: {
                totalInterventions: -1,
                areaCode: 1
            }
        }
    ];

    const stats = await Intervention.aggregate(pipeline);
    return stats;
};
