// Apparence : thèmes, couleur d'accent, police, taille du texte, fond.
// Script classique chargé dans <head> : il s'applique avant l'affichage, sans clignotement.
// Les polices sont celles de l'iPhone (aucun téléchargement : l'app reste 100 % hors ligne).
(function () {
  const THEMES = {
    nuit: { nom: "🌙 Nuit (par défaut)", fond: "#0f1720", carte: "#1b2633", carte2: "#22303f", texte: "#e8eef4", pale: "#93a4b5",
      ligne: "#26323f", bord: "#33475a", moi: "#2d4a66", nav: "#0b1118", noteFond: "#3a3218", noteTexte: "#ffe7a8",
      fort: "#ffffff", vide: "#3d4d5e", ok: "#3ccf7a", ko: "#ff7b7b", accent: "#f5a623" },
    clair: { nom: "☀️ Clair", fond: "#f3f5f8", carte: "#ffffff", carte2: "#eef2f6", texte: "#15202b", pale: "#5b6b7b",
      ligne: "#d9e0e7", bord: "#c3ced9", moi: "#d6e6f7", nav: "#ffffff", noteFond: "#fff4d6", noteTexte: "#6b4e00",
      fort: "#000000", vide: "#b8c3ce", ok: "#1a8f4c", ko: "#c62828", accent: "#d9820b" },
    soleil: { nom: "🔆 Plein soleil (contraste maximal)", fond: "#000000", carte: "#111111", carte2: "#1c1c1c", texte: "#ffffff", pale: "#d6d6d6",
      ligne: "#666666", bord: "#8a8a8a", moi: "#003a70", nav: "#000000", noteFond: "#332b00", noteTexte: "#ffe94d",
      fort: "#ffffff", vide: "#777777", ok: "#4dff88", ko: "#ff6666", accent: "#ffd400" },
    rouge: { nom: "🔴 Vision de nuit (rouge)", fond: "#0a0000", carte: "#1a0505", carte2: "#220808", texte: "#ff8a80", pale: "#b35a52",
      ligne: "#3a1010", bord: "#4d1515", moi: "#3a0d0d", nav: "#050000", noteFond: "#2a0a00", noteTexte: "#ffab91",
      fort: "#ffb3a8", vide: "#5a2020", ok: "#ff8a65", ko: "#ff5252", accent: "#ff3d00" },
    ardoise: { nom: "🪨 Ardoise", fond: "#1e1f22", carte: "#2b2d31", carte2: "#313338", texte: "#eceef1", pale: "#a3a8b0",
      ligne: "#3a3c42", bord: "#4a4d55", moi: "#3b4252", nav: "#18191c", noteFond: "#3a3420", noteTexte: "#f2df9c",
      fort: "#ffffff", vide: "#55585f", ok: "#57d68d", ko: "#ff7b7b", accent: "#7aa2f7" },
    marine: { nom: "⚓ Bleu marine", fond: "#0a1931", carte: "#132849", carte2: "#183257", texte: "#e6eefb", pale: "#9db0cf",
      ligne: "#1f3a63", bord: "#2c4d7d", moi: "#244b85", nav: "#071326", noteFond: "#33301a", noteTexte: "#fff0a8",
      fort: "#ffffff", vide: "#38507a", ok: "#4cd98a", ko: "#ff8080", accent: "#ffb300" },
  };
  // "" = l'accent propre au thème choisi.
  const ACCENTS = { "": "Du thème", "#f5a623": "Orange", "#ffd400": "Jaune sécurité", "#2ecc71": "Vert",
    "#3d9bff": "Bleu", "#ff4d4d": "Rouge", "#a77bff": "Violet", "#ff5fa2": "Rose" };
  const POLICES = {
    systeme: { nom: "Système (San Francisco)", css: '-apple-system, system-ui, "Segoe UI", sans-serif' },
    arrondie: { nom: "Arrondie", css: 'ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif' },
    avenir: { nom: "Avenir Next", css: '"Avenir Next", Avenir, "Segoe UI", sans-serif' },
    futura: { nom: "Futura", css: 'Futura, "Century Gothic", "Trebuchet MS", sans-serif' },
    serif: { nom: "Serif (New York)", css: 'ui-serif, "New York", Georgia, serif' },
    mono: { nom: "Machine à écrire (mono)", css: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
  };
  const TAILLES = { petit: { nom: "Petit", echelle: 0.9 }, normal: { nom: "Normal", echelle: 1 },
    grand: { nom: "Grand", echelle: 1.15 }, tresgrand: { nom: "Très grand", echelle: 1.3 } };
  const FONDS = { theme: "Couleur unie du thème", degrade: "Dégradé", photo: "Ma photo" };
  const DEFAUT = { theme: "nuit", accent: "", police: "systeme", taille: "normal", fond: "theme", voile: 0.65 };
  const CLE = "apparence-v1";

  function lire() {
    try { return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) || "{}") }; } catch { return { ...DEFAUT }; }
  }

  /** Texte noir ou blanc selon la clarté de la couleur de fond. */
  function surCouleur(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25 ? "#111111" : "#ffffff";
  }

  function appliquer(a) {
    const t = THEMES[a.theme] || THEMES.nuit;
    const accent = ACCENTS[a.accent] !== undefined && a.accent ? a.accent : t.accent;
    const s = document.documentElement.style;
    const vars = { fond: t.fond, carte: t.carte, carte2: t.carte2, texte: t.texte, pale: t.pale, ligne: t.ligne, bord: t.bord,
      moi: t.moi, nav: t.nav, "note-fond": t.noteFond, "note-texte": t.noteTexte, fort: t.fort, vide: t.vide,
      ok: t.ok, ko: t.ko, accent, "sur-accent": surCouleur(accent) };
    for (const [k, v] of Object.entries(vars)) s.setProperty(`--${k}`, v);
    s.setProperty("--police", (POLICES[a.police] || POLICES.systeme).css);
    s.setProperty("--echelle", String((TAILLES[a.taille] || TAILLES.normal).echelle));
    s.setProperty("color-scheme", a.theme === "clair" ? "light" : "dark");
    // Fond : la photo elle-même est posée par apparence.js (elle est dans la base du téléphone).
    if (a.fond === "degrade") s.setProperty("--fond-image", `linear-gradient(160deg, ${t.fond} 30%, color-mix(in srgb, ${accent} 22%, ${t.fond}))`);
    else if (a.fond !== "photo") s.setProperty("--fond-image", "none");
    s.setProperty("--voile", a.fond === "photo" ? String(a.voile) : "0");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t.fond;
  }

  function enregistrer(a) {
    localStorage.setItem(CLE, JSON.stringify(a));
    appliquer(a);
  }

  window.APPARENCE = { THEMES, ACCENTS, POLICES, TAILLES, FONDS, DEFAUT, lire, appliquer, enregistrer };
  appliquer(lire());
})();
