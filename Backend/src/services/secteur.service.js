import Area from "../models/Area.js";

export const listSecteurs = async (activeFilter) => {
    const filter = {};
    if (activeFilter === true || activeFilter === false) {
        filter.active = activeFilter;
    }

    const secteurs = await Area.find(filter)
        .select("code label active")
        .sort({ code: 1 });

    return secteurs;
};
