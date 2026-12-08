// Enregistre la résolution de l'alias « @/ » (voir resolution.mjs).
// module.register fonctionne dès Node 20.6 ; registerHooks n'existe qu'à partir de Node 22.15.
import { register } from "node:module";

register("./resolution.mjs", import.meta.url);
