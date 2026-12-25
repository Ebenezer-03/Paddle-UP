import localFont from "next/font/local";

// ₹ only exists in the extended subsets, so each family is a pair: the latin file is
// preloaded, the extended one is fetched when a price first appears.
const stencil = localFont({ src: "./fonts/stencil.woff2", variable: "--ff-stencil", weight: "400", display: "swap" });
const stencilExt = localFont({ src: "./fonts/stencil-ext.woff2", variable: "--ff-stencil-ext", weight: "400", preload: false, adjustFontFallback: false });

const chakra = localFont({
  src: [
    { path: "./fonts/chakra-500.woff2", weight: "500" },
    { path: "./fonts/chakra-600.woff2", weight: "600" },
    { path: "./fonts/chakra-700.woff2", weight: "700" },
  ],
  variable: "--ff-chakra",
  display: "swap",
});
const chakraExt = localFont({
  src: [
    { path: "./fonts/chakra-ext-500.woff2", weight: "500" },
    { path: "./fonts/chakra-ext-600.woff2", weight: "600" },
    { path: "./fonts/chakra-ext-700.woff2", weight: "700" },
  ],
  variable: "--ff-chakra-ext",
  preload: false,
  adjustFontFallback: false,
});

// The loader needs literal options, so the width-axis descriptor is spelled out twice.
const saira = localFont({ src: "./fonts/saira.woff2", variable: "--ff-saira", weight: "100 900", display: "swap", declarations: [{ prop: "font-stretch", value: "50% 125%" }] });
const sairaExt = localFont({ src: "./fonts/saira-ext.woff2", variable: "--ff-saira-ext", weight: "100 900", preload: false, adjustFontFallback: false, declarations: [{ prop: "font-stretch", value: "50% 125%" }] });

export const fontVariables = [stencil, stencilExt, chakra, chakraExt, saira, sairaExt].map((f) => f.variable).join(" ");
