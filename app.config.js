// Configuration dynamique : reprend app.json, sauf pour une publication destinée à Expo Go.
// Expo Go n'ouvre une mise à jour EAS que si sa version d'exécution est celle du SDK (« exposdk:58.0.0 »),
// alors que les builds des stores utilisent l'empreinte native (« fingerprint », voir app.json).
module.exports = ({ config }) =>
  process.env.POUR_EXPO_GO === "1" ? { ...config, runtimeVersion: { policy: "sdkVersion" } } : config;
