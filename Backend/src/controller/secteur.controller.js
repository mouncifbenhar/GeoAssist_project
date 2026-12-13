import { listSecteurs } from "../services/secteur.service.js";

/**
 * Handles GET /api/secteurs for clients.
 * Receives: optional query param ?active=true|false (or ?actif=true|false).
 * Returns: 200 with { count, secteurs }.
 */
export const getSecteurs = async (req, res) => {
    try {
        let rawFilter = req.query.active;
        if (rawFilter === undefined) {
            rawFilter = req.query.actif;
        }

        let activeFilter;
        if (rawFilter !== undefined) {
            if (rawFilter === "true" || rawFilter === true) {
                activeFilter = true;
            } else if (rawFilter === "false" || rawFilter === false) {
                activeFilter = false;
            } else {
                return res.status(400).json({
                    message: "active filter must be 'true' or 'false'"
                });
            }
        }

        const secteurs = await listSecteurs(activeFilter);

        return res.status(200).json({
            count: secteurs.length,
            secteurs
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message
        });
    }
};
