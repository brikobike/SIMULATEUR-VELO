// Fabrication étalée du décor (Patrick, 2026-12-29 : « en descente l'image a tendance à saccader »). Une tuile de sol avec ses
// arbres et ses maisons se calculait d'un seul bloc (20 à 30 ms) : à 60 km/h, l'image s'arrêtait à chaque nouvelle tuile.
// Les constructeurs sont des fonctions génératrices : elles s'interrompent souvent (yield) et reprennent à l'image suivante.
// Le résultat est exactement le même que d'un seul bloc.
export function dUnBloc(g) { let r; while (!(r = g.next()).done); return r.value; }
// avance un travail jusqu'à l'heure « fin » (performance.now) ; rend { v } quand il est terminé, sinon null
export function avance(g, fin) { let r; do { r = g.next(); if (r.done) return { v: r.value }; } while (performance.now() < fin); return null; }
