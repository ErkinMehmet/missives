import { test } from "node:test";
import assert from "node:assert/strict";

import { construireMessages, contexteParticipants, mentionneIA, texteReponse, type MessageChat } from "../supabase/functions/missives-ia/transcription.ts";

const A = "aaaa", B = "bbbb";
const pseudos = new Map([[A, "Alice"], [B, "Bob"]]);
const msg = (auteur_id: string | null, type: MessageChat["type"], contenu: string): MessageChat => ({ auteur_id, type, contenu });

test("mentionneIA : mot entier, insensible à la casse", () => {
  for (const t of ["@ia une recette ?", "Salut @IA!", "dis-nous (@ia)", "ok\n@ia"]) assert.equal(mentionneIA(t), true, t);
  for (const t of ["mail@ia.ca", "@iamaison", "via", "i a", "@@ia"]) assert.equal(mentionneIA(t), false, t);
});

test("construireMessages : rôles, pseudos, fusion, système ignoré", () => {
  const r = construireMessages(
    [
      msg(null, "ia", "réponse orpheline au début"), // retirée : il faut commencer par user
      msg(A, "texte", "On part à Lisbonne"),
      msg(A, "systeme", "Alice a activé l'IA"),
      msg(B, "texte", "Cool ! @ia des idées ?"),
      msg(null, "ia", "Le quartier de l'Alfama…"),
      msg(A, "texte", "@ia et pour manger ?"),
    ],
    pseudos,
  );
  assert.deepEqual(r, [
    { role: "user", content: "Alice: On part à Lisbonne\nBob: Cool ! @ia des idées ?" },
    { role: "assistant", content: "Le quartier de l'Alfama…" },
    { role: "user", content: "Alice: @ia et pour manger ?" },
  ]);
});

test("construireMessages : rien à faire sans @ia final ou si l'IA a déjà répondu", () => {
  assert.equal(construireMessages([msg(A, "texte", "salut")], pseudos), null);
  assert.equal(construireMessages([msg(A, "texte", "@ia ?"), msg(null, "ia", "oui")], pseudos), null);
  assert.equal(construireMessages([], pseudos), null);
});

test("construireMessages : auteur supprimé", () => {
  assert.deepEqual(construireMessages([msg(null, "texte", "@ia coucou")], pseudos), [{ role: "user", content: "Ancien membre: @ia coucou" }]);
});

test("texteReponse : texte, refus, coupure, vide", () => {
  assert.equal(texteReponse({ stop_reason: "end_turn", content: [{ type: "text", text: " Bonjour " } as never] }), "Bonjour");
  assert.match(texteReponse({ stop_reason: "refusal", content: [] }), /préfère ne pas/);
  assert.equal(texteReponse({ stop_reason: "max_tokens", content: [{ type: "text", text: "Long" } as never] }), "Long…");
  assert.match(texteReponse({ stop_reason: "end_turn", content: [] }), /reformuler/);
});

test("contexteParticipants", () => {
  assert.equal(contexteParticipants([{ pseudo: "Alice", loisirs: "cuisine" }, { pseudo: "Bob", loisirs: null }]), "Participants de cette conversation :\n- Alice (loisirs : cuisine)\n- Bob");
});
