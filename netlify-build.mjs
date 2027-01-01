// Écrit la configuration PUBLIQUE du site à partir des variables Netlify.
import { writeFileSync } from "node:fs";
const { API_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
if (!API_URL || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) throw new Error("Variables Netlify manquantes.");
if (SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_")) throw new Error("Ne mettez JAMAIS la clé secrète sur Netlify.");
const config = { api: API_URL.replace(/\/+$/, ""), supabaseUrl: SUPABASE_URL, supabaseKey: SUPABASE_PUBLISHABLE_KEY };
writeFileSync("frontend/config.js", `const CONFIG = ${JSON.stringify(config)};\n`);
