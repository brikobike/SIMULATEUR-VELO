// Coach, conseils d'effort (Patrick, 2026-12-26 : « si la personne a le cœur qui monte beaucoup trop dans une bosse, il roule
// en zone 6 trop longtemps par exemple, que le coach puisse le prévenir »). Ce fichier décide QUAND parler et avec quelles
// phrases ; la bulle signée « Coach » est affichée par la fonction dire(phrases, { vars, prio }), qui renvoie false si elle refuse.
// Conseils sportifs, jamais un avis médical : aucune phrase ne parle de maladie ni ne dit que « tout va bien ».
// Phrases en français ici, traductions dans i18n.js.
export const PHRASES = {
  coeurBosse: ["Ton cœur monte fort dans cette bosse ({fc} bpm). Relâche un peu, tu passeras quand même.", "{fc} bpm, ça tape ! Mets plus petit et laisse redescendre.", "Doucement dans la bosse, ton cœur est déjà haut ({fc} bpm).", "Lève un peu le pied, {fc} bpm c'est beaucoup pour cette montée."],
  coeurBosseReste: ["{fc} bpm et encore {km} km de montée : gardes-en un peu pour la fin.", "Ton cœur est haut ({fc} bpm) et il reste {km} km à grimper. Baisse d'un cran."],
  coeurMonteVite: ["Ton cœur a pris {n} pulsations en 3 minutes. Calme un peu le jeu dans cette bosse.", "Ça grimpe vite côté cœur : +{n} en 3 minutes. Trouve un rythme que tu peux tenir.", "Bosse avalée un peu vite ? Ton cœur a pris {n} pulsations. Relâche un peu."],
  coeurHaut: ["Ton cœur est haut depuis un moment ({fc} bpm). Roule tranquille quelques minutes.", "{fc} bpm depuis plusieurs minutes : souffle un peu, tu repartiras mieux.", "Lève le pied un moment, ton cœur travaille fort ({fc} bpm). Si tu ne te sens pas bien, arrête-toi."],
  coeurDerive: ["Même puissance que tout à l'heure, mais ton cœur bat plus vite. La fatigue arrive, lève un peu le pied.", "Ton cœur dérive : +{n} pulsations pour les mêmes watts. Baisse un peu et rafraîchis-toi.", "Tu forces autant, mais ton cœur monte (+{n}). C'est le moment de rouler plus souple."],
  coeurRedescend: ["Voilà, ton cœur redescend ({fc} bpm). Bien géré !", "{fc} bpm, c'est mieux. Garde ce rythme.", "Bien joué, tu as récupéré : {fc} bpm."],
  zone6: ["Tu es en zone 6 depuis plus d'une minute, ça va se payer. Redescends un peu.", "{pct} % de ta FTP, c'est un sprint ! Relâche avant d'exploser.", "Zone 6 trop longtemps : baisse de quelques watts, tu iras plus loin.", "Hé, garde des jambes ! Tu es à {pct} % de ta FTP."],
  zone6Reste: ["Zone 6 et encore {km} km de montée : reviens vers {w} W, sinon la fin sera longue.", "Il reste {km} km à grimper. Vise plutôt {w} W."],
  zone5: ["Ça fait 5 minutes en zone 5. Reviens vers {w} W pour tenir la distance.", "Tu tapes dedans depuis 5 minutes ({pct} % de ta FTP). Récupère un peu.", "Bel effort, mais tu ne le tiendras pas longtemps. Redescends vers {w} W."],
  seuil: ["Une demi-heure au seuil, chapeau ! Pense à récupérer quelques minutes.", "30 minutes tout près de ta FTP : gros travail. Fais tourner les jambes un moment."],
  departVite: ["Tu pars fort ! Laisse-toi 10 minutes pour chauffer les jambes.", "Doucement au départ, le corps n'est pas encore chaud.", "Garde un peu d'énergie, la sortie ne fait que commencer."],
  cadence: ["Tu pédales en force ({cad} tours/min). Mets plus petit, tes genoux te diront merci.", "Essaie de tourner un peu plus vite : {cad} tours/min, ça use les jambes.", "Change de vitesse et cherche 70 à 80 tours/min, ce sera plus facile."],
  montee: ["Belle montée, bien régulière. Bravo !", "Bosse bien gérée, tu peux souffler.", "Super rythme dans la montée, rien à redire !"],
  fatigue: ["Tu as beaucoup roulé ces deux derniers jours. Une sortie tranquille te fera du bien.", "Grosse charge ces derniers jours : reste plutôt en zone 2 aujourd'hui.", "Les jambes sont peut-être lourdes après tes dernières sorties. Écoute-les."],
  reprise: ["Content de te revoir ! Ça fait {n} jours, reprends en douceur.", "{n} jours sans rouler ici : commence tranquille, la forme revient vite."],
  ftpVieille: ["Ton test FTP a plus de deux mois. Refais-en un bientôt, mes conseils seront plus justes.", "Ça fait un moment, ton dernier test FTP. Pense à le refaire quand tu seras en forme."],
  ftpBasse: ["Tu viens de tenir {p} W pendant 20 minutes : ta FTP a dû monter. Refais un test !", "{p} W sur 20 minutes, bravo ! Ta FTP enregistrée est sans doute trop basse."],
};

const JOUR = 86400000, FORME = 'simvelo:forme', VU = 'simvelo:coachVu';
const N = 1800;   // demi-heure de mesures, une par seconde
const lire = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const jourDe = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ecartJours = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / JOUR);

export class CoachEffort {
  // dire(phrases, { vars, prio }) → false si la bulle est refusée (on réessaiera) ; reste() → km de montée devant soi
  constructor(dire, reste = () => 0, maintenant = () => Date.now()) { this.dire = dire; this.reste = reste; this.now = maintenant; this.depart(); }
  depart(t = 0) { this.t = Math.floor(t); this.acc = 0; this.h = []; this.fait = {}; this.z6 = 0; this.z6off = 0; this.fcT = 0; this.cadT = 0; this.mont = 0; this.plat = 0; this.alerteFc = null; this.alerteMontee = false; this.base = null; this.tss = 0; this.jour = null; }
  // m : { p, reel, ftp, fc, fcMax, cad, g (0.05 = 5 %), seance, test, course, ftpDate } ; absent = null
  tick(dt, m) {
    this.acc += Math.min(dt, 5);
    while (this.acc >= 1) { this.acc -= 1; this.seconde(m); }
  }
  moy(k, n, fin = 0) {   // moyenne sur n secondes finissant il y a « fin » secondes ; null si trop de mesures manquent
    const H = this.h, b = H.length - fin, a = b - n; if (a < 0) return null;
    let s = 0, c = 0; for (let i = a; i < b; i++) if (H[i][k] != null) { s += H[i][k]; c++; }
    return c >= n * 0.8 ? s / c : null;
  }
  parle(id, repos, prio, vars = {}, liste = PHRASES[id]) {
    const d = this.fait[id]; if (d != null && this.t - d < repos) return false;
    if (this.dire(liste, { vars, prio }) === false) return false;
    this.fait[id] = this.t; return true;
  }
  seconde(m) {
    this.t++;
    const p = m.reel ? m.p || 0 : null, ftp = m.reel && m.ftp ? m.ftp : null, fc = m.fc || null;
    this.h.push({ p, fc, g: m.g || 0, cad: m.cad || null }); if (this.h.length > N) this.h.shift();
    if (ftp) this.forme(p, ftp);
    if (m.test) { this.z6 = this.fcT = this.cadT = 0; return; }   // test FTP : c'est fait pour être dur, on se tait
    const libre = !m.seance && !m.course, pente = this.moy('g', 20) ?? 0, monte = pente >= 0.03;
    const r = monte ? this.reste() : 0, reste = r >= 1 ? { km: Math.round(r * 10) / 10 } : null;
    if (fc) this.coeur(m, monte, reste, ftp);
    if (libre && ftp) this.puissance(ftp, reste);
    if (libre) this.montee(m, pente, ftp);
    if (libre && this.t >= 120 && this.t <= 600) this.accueil(m, ftp);
  }

  coeur(m, monte, reste, ftp) {
    const fc = this.moy('fc', 10); if (!fc) return;
    const f = Math.round(fc), vars = { fc: f };
    // après une alerte : un mot gentil quand ça redescend vraiment
    if (this.alerteFc && fc < this.alerteFc.fc - 15) { if (this.t - this.alerteFc.t < 600) this.parle('coeurRedescend', 900, 0, vars); this.alerteFc = null; }
    let dit = false;
    if (m.fcMax) {
      const haut = m.seance || m.course ? 0.97 : 0.92;   // séance ou course : l'effort dur est voulu
      this.fcT = fc >= m.fcMax * haut ? this.fcT + 1 : 0;
      if (monte && this.fcT >= 45) dit = reste ? this.parle('coeurBosse', 480, 2, { ...vars, ...reste }, PHRASES.coeurBosseReste) : this.parle('coeurBosse', 480, 2, vars);
      else if (!monte && this.fcT >= 150) dit = this.parle('coeurHaut', 600, 2, vars);
    }
    // sans fréquence maximale connue (ou en dessous) : montée très rapide du cœur dans une bosse
    if (!dit && monte && !m.seance && !m.course && !this.recent('coeurBosse', 480)) {
      const av = this.moy('fc', 15, 180), pw = ftp ? this.moy('p', 60) : null;
      if (av && fc - av >= 35 && fc >= 130 && (!m.fcMax || fc >= m.fcMax * 0.85) && (!ftp || pw > ftp * 0.9)) dit = this.parle('coeurMonteVite', 900, 2, { ...vars, n: Math.round(fc - av) });
    }
    if (dit) { this.alerteFc = { fc, t: this.t }; this.alerteMontee = true; }
    // dérive : même puissance que pendant les minutes 10 à 20, mais le cœur bat plus vite
    if (!ftp || m.seance || m.course) return;
    if (this.t === 1200) { const a = this.moy('p', 600), b = this.moy('fc', 600); if (a && b && a > ftp * 0.5 && a < ftp * 0.92) this.base = { p: a, fc: b }; }
    if (this.base && this.t >= 2700 && this.t % 30 === 0) {
      const a = this.moy('p', 600), b = this.moy('fc', 600);
      if (a && b && Math.abs(a / this.base.p - 1) < 0.07 && b / this.base.fc > 1.08) this.parle('coeurDerive', 3600, 1, { n: Math.round(b - this.base.fc) });
    }
  }
  recent(id, s) { return this.fait[id] != null && this.t - this.fait[id] < s; }

  puissance(ftp, reste) {
    const p10 = this.moy('p', 10); if (p10 == null) return;
    const w = Math.round(ftp * 0.9 / 5) * 5, pct = Math.round(p10 / ftp * 100);
    if (p10 > ftp * 1.205) { this.z6++; this.z6off = 0; } else if (++this.z6off > 10) this.z6 = 0;   // un creux de quelques secondes ne remet pas à zéro
    if (this.z6 >= 60 && !this.z6off && this.parle('zone6', 480, 2, { pct, w, ...reste }, reste ? PHRASES.zone6Reste : PHRASES.zone6)) { this.alerteMontee = true; return; }
    if (this.recent('zone6', 300)) return;
    const p20 = this.moy('p', 1200);
    if (p20 && p20 * 0.95 > ftp * 1.02 && this.parle('ftpBasse', 1e9, 1, { p: Math.round(p20) })) return;
    if (this.fait.ftpBasse != null) return;   // FTP enregistrée trop basse : zone 5 et seuil ne veulent plus rien dire
    const p2 = this.moy('p', 120), p5 = this.moy('p', 300), p30 = this.moy('p', 1800);
    if (this.t >= 120 && this.t < 480) { if (p2 > ftp * 0.95) this.parle('departVite', 1e9, 1); return; }
    if (p5 > ftp * 1.055 && p10 > ftp * 1.0) { if (this.parle('zone5', 900, 1, { pct: Math.round(p5 / ftp * 100), w })) this.alerteMontee = true; }
    else if (p30 && p30 > ftp * 0.93) this.parle('seuil', 3600, 1);
  }

  montee(m, pente, ftp) {
    const cad = m.cad, p = this.moy('p', 20);
    this.cadT = pente >= 0.04 && cad > 20 && cad < 55 && p > (ftp ? ftp * 0.6 : 120) ? this.cadT + 1 : 0;
    if (this.cadT >= 90) this.parle('cadence', 1200, 1, { cad: Math.round(cad) });
    if (pente >= 0.03) { this.mont++; this.plat = 0; }
    else if (pente < 0.01 && ++this.plat > 40) {   // en haut de la bosse
      if (this.mont >= 480 && !this.alerteMontee && m.reel) this.parle('montee', 1200, 0);
      this.mont = 0; this.alerteMontee = false;
    }
  }

  // état de forme : charge des deux derniers jours, reprise après une coupure, test FTP ancien (une seule bulle, au début)
  accueil(m, ftp) {
    if (this.fait.accueil || !ftp || this.t % 10) return;
    const F = lire(FORME), auj = jourDe(this.now()), jours = Object.keys(F).filter((j) => j < auj).sort(), der = jours[jours.length - 1];
    const vu = lire(VU), charge = jours.filter((j) => ecartJours(j, auj) <= 2).reduce((a, j) => a + F[j], 0);
    const une = (id, vars) => { const ok = this.dire(PHRASES[id], { vars, prio: 1 }) !== false; if (ok) this.fait.accueil = this.t; return ok; };
    if (vu.jour === auj) { this.fait.accueil = this.t; return; }   // déjà dit aujourd'hui
    let ok = false;
    if (charge >= 200) ok = une('fatigue', {});
    else if (der && ecartJours(der, auj) >= 10) ok = une('reprise', { n: ecartJours(der, auj) });
    else if (m.ftpDate && this.now() - m.ftpDate > 60 * JOUR && !(this.now() - vu.ftp < 14 * JOUR)) { ok = une('ftpVieille', {}); if (ok) vu.ftp = this.now(); }
    else this.fait.accueil = this.t;
    if (ok) { vu.jour = auj; ecrire(VU, vu); }
  }
  // charge du jour (100 = une heure à la FTP), gardée 14 jours sur l'appareil
  forme(p, ftp) {
    const p30 = this.moy('p', 30) ?? p; this.tss += (p30 / ftp) ** 2 * 100 / 3600;
    if (this.t % 60) return;
    const F = lire(FORME), auj = jourDe(this.now());
    F[auj] = Math.round(((F[auj] || 0) + this.tss) * 10) / 10; this.tss = 0;
    // la dernière sortie avant une coupure est toujours gardée, sinon on ne verrait pas la reprise
    const L = Object.keys(F).sort(); L.forEach((j, i) => { if (i < L.length - 2 && ecartJours(j, auj) > 14) delete F[j]; });
    ecrire(FORME, F);
  }
}
