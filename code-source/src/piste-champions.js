// Adversaires du vélodrome : de vrais coureurs à leur temps officiel (demande de Patrick, 2026-12-23). Nom et temps seulement : ni visage, ni maillot d'équipe.
// Relevé le 2026-12-23. Records du monde : fr.wikipedia « Records du monde de cyclisme sur piste » (page du 2026-10-16, d'après l'UCI) ;
// records de France : « Progression des records de France de cyclisme sur piste » et velo.ffc.fr ; heure : « Record de l'heure cycliste » ;
// Ganna 2022 : uci.org ; Lavreysen et Friedrich : Jeux de Paris 2024 ; Lavreysen au kilomètre : Mondiaux 2024 ;
// Derache : résultats Tissot Timing (Konya, 2026-02-03) et championnats de France (Saint-Quentin, 2024-01-07, Eurosport), Mondiaux 2022 à Saint-Quentin.
// t = temps en secondes, ou distance en mètres pour l'heure ; f = femme ; ici = réalisé dans ce vélodrome
export const RELEVE = '23 décembre 2026';
const SQY = 'Saint-Quentin-en-Yvelines';
export const CHAMPIONS = {
  200: [
    { id: 'richardson', nom: 'Matthew Richardson', pays: 'Grande-Bretagne', t: 8.857, quoi: 'record du monde', date: '15 août 2025', lieu: 'Konya' },
    { id: 'lavreysen', nom: 'Harrie Lavreysen', pays: 'Pays-Bas', t: 9.088, quoi: 'record olympique', date: '7 août 2024', lieu: SQY, ici: 1 },
    { id: 'pervis', nom: 'François Pervis', pays: 'France', t: 9.347, quoi: 'record de France', date: '6 décembre 2013', lieu: 'Aguascalientes' },
    { id: 'derache', nom: 'Tom Derache', pays: 'France', t: 9.366, quoi: "qualifications des championnats d'Europe", date: '3 février 2026', lieu: 'Konya' },
    { id: 'derache-ici', nom: 'Tom Derache', pays: 'France', t: 9.543, quoi: 'championnats du monde', date: 'octobre 2022', lieu: SQY, ici: 1 },
    { id: 'finucane', nom: 'Emma Finucane', pays: 'Grande-Bretagne', f: 1, t: 9.759, quoi: 'record du monde', date: '2 février 2026', lieu: 'Konya' },
    { id: 'friedrich', nom: 'Lea Friedrich', pays: 'Allemagne', f: 1, t: 10.029, quoi: 'record olympique', date: '9 août 2024', lieu: SQY, ici: 1 },
    { id: 'gros', nom: 'Mathilde Gros', pays: 'France', f: 1, t: 10.173, quoi: 'record de France', date: '2 février 2026', lieu: 'Konya' },
  ],
  km: [
    { id: 'hoogland', nom: 'Jeffrey Hoogland', pays: 'Pays-Bas', t: 55.433, quoi: 'record du monde', date: '31 octobre 2023', lieu: 'Aguascalientes' },
    { id: 'pervis', nom: 'François Pervis', pays: 'France', t: 56.303, quoi: 'record de France', date: '7 décembre 2013', lieu: 'Aguascalientes' },
    { id: 'lavreysen', nom: 'Harrie Lavreysen', pays: 'Pays-Bas', t: 57.321, quoi: 'champion du monde', date: '18 octobre 2024', lieu: 'Ballerup' },
    { id: 'derache', nom: 'Tom Derache', pays: 'France', t: 60.779, quoi: 'champion de France', date: '7 janvier 2024', lieu: SQY, ici: 1 },
    { id: 'yuan', nom: 'Yuan Liying', pays: 'Chine', f: 1, t: 62.857, quoi: 'record du monde', date: '26 juillet 2026', lieu: 'Zigong' },
    { id: 'gros', nom: 'Mathilde Gros', pays: 'France', f: 1, t: 63.328, quoi: 'record de France', date: '4 février 2026', lieu: 'Konya' },
  ],
  poursuite: [
    { id: 'milan', nom: 'Jonathan Milan', pays: 'Italie', t: 238.850, quoi: 'record du monde', date: '16 octobre 2026', lieu: 'Shanghai' },
    { id: 'ganna', nom: 'Filippo Ganna', pays: 'Italie', t: 239.636, quoi: 'champion du monde', date: '14 octobre 2022', lieu: SQY, ici: 1 },
    { id: 'dupe', nom: 'Mathieu Dupé', pays: 'France', t: 245.364, quoi: 'record de France', date: '3 février 2026', lieu: 'Konya' },
    { id: 'knight', nom: 'Josie Knight', pays: 'Grande-Bretagne', f: 1, t: 259.461, quoi: 'record du monde', date: '4 février 2026', lieu: 'Konya' },
    { id: 'dupin', nom: 'Mélanie Dupin', pays: 'France', f: 1, t: 270.335, quoi: 'record de France', date: '4 février 2026', lieu: 'Konya' },
  ],
  heure: [
    { id: 'ganna', nom: 'Filippo Ganna', pays: 'Italie', t: 56792, quoi: 'record du monde', date: '8 octobre 2022', lieu: 'Granges' },
    { id: 'campenaerts', nom: 'Victor Campenaerts', pays: 'Belgique', t: 55089, quoi: 'record du monde à cette date', date: '16 avril 2019', lieu: 'Aguascalientes' },
    { id: 'wiggins', nom: 'Bradley Wiggins', pays: 'Grande-Bretagne', t: 54526, quoi: 'record du monde à cette date', date: '7 juin 2015', lieu: 'Londres' },
    { id: 'pijourlet', nom: 'Louis Pijourlet', pays: 'France', t: 52557, quoi: 'record de France', date: '15 septembre 2023', lieu: 'Granges' },
    { id: 'bussi', nom: 'Vittoria Bussi', pays: 'Italie', f: 1, t: 50455, quoi: 'record du monde', date: '10 mai 2025', lieu: 'Aguascalientes' },
    { id: 'vandijk', nom: 'Ellen van Dijk', pays: 'Pays-Bas', f: 1, t: 49254, quoi: 'record du monde à cette date', date: '23 mai 2022', lieu: 'Granges' },
  ],
};
// allures au choix, pour rouler contre quelqu'un de son niveau
export const ALLURES = { 200: [15, 14, 13, 12, 11, 10.5], km: [100, 90, 85, 80, 75, 70, 65], poursuite: [420, 360, 330, 300, 285, 270, 255, 240], heure: [30000, 35000, 38000, 40000, 42000, 45000, 48000] };
export const adversaire = (ep, choix) => { const c = CHAMPIONS[ep]?.find(x => x.id === choix); return c || (+choix > 0 && CHAMPIONS[ep] ? { t: +choix } : null); };
