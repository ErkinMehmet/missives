// Publie l'app pour Expo Go (iPhone ou Android), sans ordinateur allumé ensuite.
// Usage : npm run publier:expo-go -- "message"
import { spawnSync } from "node:child_process";

const saisi = process.argv.slice(2).join(" ").trim();
const message = saisi || `Expo Go ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
// Le shell (nécessaire pour npx sous Windows) découpe aux espaces : message entre guillemets, sans guillemets internes
const entreGuillemets = `"${message.replace(/["`$\\%^&|<>]/g, "")}"`;
const r = spawnSync(
  "npx",
  ["eas-cli@latest", "update", "--branch", "expo-go", "--environment", "development", "--message", entreGuillemets],
  { stdio: "inherit", shell: true, env: { ...process.env, POUR_EXPO_GO: "1" } },
);
process.exit(r.status ?? 1);
