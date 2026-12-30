// Campements de nomades (nomades.js) : places fixées à l'ouverture du parcours, pour qu'aucun arbre ni buisson n'y pousse (terrain.js, groundcover.js).
let C = [];
export const setCamps = (L) => { C = L; };
export const lesCamps = () => C;
export function inCamp(x, z) { for (const c of C) if ((c.x - x) ** 2 + (c.z - z) ** 2 < 72) return true; return false; }
