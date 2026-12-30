// Forts relevés à la main sur la photo aérienne IGN : la carte ne les connaît que par un point, sans leur forme.
// p : enceinte en mètres autour du point (x vers l'est, z vers le sud) ; h : hauteur des murs ; tours : [x, z, rayon, hauteur] ;
// corps : [x, z, longueur, largeur, angle, hauteur, toit] ; aile : largeur du bâtiment qui fait le tour de la cour (toit de tuiles) ;
// mask : rayon où les bâtiments de la carte sont remplacés par le fort.
export const CONNUS = [
  // Le Mourillon (Patrick : « à Toulon au Mourillon il y a un fort en bord de mer qui n'apparaît pas »)
  { n: 'Fort Saint-Louis', la: 43.1069, lo: 5.9389, t: 'batterie', h: 5.5, imp: 3, mask: 24, tours: [[-8.5, 0.5, 8, 13]], corps: [[10.5, -4.6, 15, 5, -0.32, 7.5, 'tile']],
    p: [[-34, 1], [-16, 1], [2, -3], [18, -10], [21, -4], [21.5, 2], [19, 10], [13, 17.5], [4, 23], [-6, 25.5], [-16, 24], [-25, 19], [-31, 11]] },
  { n: 'Tour Royale', la: 43.1035, lo: 5.9255, t: 'tour', h: 0, imp: 3, c: [25, 83], mask: 26, tours: [[25, 83, 26, 11]], corps: [[25, 83, 24, 15, 0.5, 13.5, 'flat']], p: null },
  { n: 'Fort Faron', la: 43.1397, lo: 5.958, t: 'fort', h: 8, imp: 4, aile: 8, mask: 30,
    p: [[-24, -28], [-14, -22], [14, -28], [25, -32], [28, -22], [32, -9], [27, 1], [32, 14], [22, 15], [-14, 24], [-25, 30], [-20, 15], [-19, -17], [-24, -19]] },
  { n: 'Fort Saint-Antoine', la: 43.1441, lo: 5.9164, t: 'fort', h: 7, imp: 4, 
    p: [[-68, -50], [-45, -49], [-5, -62], [-3, -67], [18, -79], [22, -55], [13, -53], [28, 4], [38, 4], [47, 28], [30, 32], [10, 40], [-8, 58], [-12, 58], [-21, 40], [-21, 32], [-40, 15], [-55, 16], [-56, 1], [-47, 0], [-54, -32], [-60, -32]] },
  { n: 'Fort de l\'Éguillette', la: 43.1003, lo: 5.91, t: 'fort', h: 5, imp: 4, corps: [[6, -17, 14, 12, 0.5, 12, 'flat']],
    p: [[-17, -53], [30, -22], [26, -10], [10, 28], [-5, 29], [3, -2], [-7, -10], [-2, -22], [-37, -41], [-36, -47]] },
  { n: 'Fort de Balaguier', la: 43.0944, lo: 5.911, t: 'fort', h: 4, imp: 4, mask: 12, tours: [[4, 7, 9.5, 12]], p: [[-18, -40], [18, -22], [10, -8], [-6, -6], [-24, -20]] },
  { n: 'Fort Napoléon', la: 43.0942, lo: 5.8933, t: 'fort', h: 6, imp: 2, corps: [[1, 2, 26, 25, 0.25, 7, 'flat']], p: [[-20, -44], [0, -30], [50, -26], [32, 36], [-4, 28], [-38, 22]] },
  { n: 'Ancien Fort des Pomets', la: 43.156, lo: 5.9066, t: 'fort', h: 5, imp: 4, p: [[-14, -29], [4, -29], [14, -18], [17, 10], [0, 18], [-4, 24], [-12, 18], [-17, -10], [-26, -14], [-26, -20], [-14, -22]] },
  // col de Tende
  { n: 'Fort Central', la: 44.1508, lo: 7.5694, t: 'fort', h: 8, imp: 3,
    p: [[-57, -52], [18, -52], [20, -60], [40, -60], [42, -45], [32, 24], [-38, 22], [-55, 0], [-48, -40], [-57, -42]] },
];
