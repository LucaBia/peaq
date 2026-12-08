/**
 * Le email di accesso di PEAQ Race (Supabase › Authentication › Emails), in italiano e in inglese, con il logo ufficiale.
 * Scrive un file HTML per email in `docs/email/`, da incollare nel pannello di Supabase con l'oggetto scritto qui sotto.
 *
 * Uso: `bun scripts/email-di-accesso/genera.ts`
 *
 * La lingua: l'app salva sull'account `lang` («it» o «en», docs/00-per-luca.md); il modello la legge da `.Data.lang`.
 * Senza `lang` (account vecchi, Apple e Google prima del primo ingresso) l'email è in italiano.
 * Gli oggetti sono in tutte e due le lingue perché nel pannello di Supabase sono testo fisso.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Testi = { pre: string; title: string; body: string; cta?: string; note: string };
type Email = { file: string; supabase: string; subject: string; url?: string; code?: boolean; it: Testi; en: Testi };

const AIUTO = "peaqrace@gmail.com";
const LOGO = "https://peaqrace.com/email/peaq-race.png";
const LEGHE = ["#82D25A", "#F5C800", "#F58214", "#E1232D", "#3CB4F0", "#0C3EF2"];

const EMAILS: Email[] = [
  {
    file: "conferma-registrazione.html", supabase: "Confirm sign up", subject: "Conferma la tua email · Confirm your email", url: ".ConfirmationURL",
    it: { pre: "Un tocco e sei dentro: conferma la tua email.", title: "Conferma la tua email", body: "Tocca il pulsante per confermare <strong>{{ .Email }}</strong> e finire la registrazione. Poi scegli il tuo pettorale.", cta: "Conferma email", note: "Il link vale un'ora. Se non hai chiesto tu di registrarti, ignora questa email." },
    en: { pre: "One tap and you're in: confirm your email.", title: "Confirm your email", body: "Tap the button to confirm <strong>{{ .Email }}</strong> and finish signing up. Then pick your bib.", cta: "Confirm email", note: "The link is valid for one hour. If you didn't sign up, ignore this email." },
  },
  {
    file: "nuova-password.html", supabase: "Reset password", subject: "Scegli una nuova password · Reset your password", url: ".ConfirmationURL",
    it: { pre: "Scegli una nuova password per il tuo account.", title: "Scegli una nuova password", body: "Abbiamo ricevuto una richiesta per cambiare la password di <strong>{{ .Email }}</strong>. Tocca il pulsante per sceglierne una nuova.", cta: "Scegli la nuova password", note: "Il link vale un'ora. Se la richiesta non è tua, ignora questa email: la password resta quella di prima." },
    en: { pre: "Choose a new password for your account.", title: "Choose a new password", body: "We received a request to change the password of <strong>{{ .Email }}</strong>. Tap the button to choose a new one.", cta: "Choose a new password", note: "The link is valid for one hour. If you didn't ask for this, ignore this email: your password stays the same." },
  },
  {
    file: "cambio-email.html", supabase: "Change email address", subject: "Conferma il nuovo indirizzo · Confirm your new email", url: ".ConfirmationURL",
    it: { pre: "Conferma il cambio dell'email del tuo account.", title: "Conferma il nuovo indirizzo", body: "Hai chiesto di cambiare l'email del tuo account PEAQ Race da <strong>{{ .Email }}</strong> a <strong>{{ .NewEmail }}</strong>. Tocca il pulsante per confermare.", cta: "Conferma il cambio", note: `Il link vale un'ora. Se la richiesta non è tua, non toccare niente e scrivici a ${AIUTO}.` },
    en: { pre: "Confirm the change of your account email.", title: "Confirm your new email", body: "You asked to change the email of your PEAQ Race account from <strong>{{ .Email }}</strong> to <strong>{{ .NewEmail }}</strong>. Tap the button to confirm.", cta: "Confirm the change", note: `The link is valid for one hour. If you didn't ask for this, don't touch anything and write to us at ${AIUTO}.` },
  },
  {
    file: "link-per-entrare.html", supabase: "Magic link or OTP", subject: "Il tuo link per entrare · Your sign-in link", url: ".ConfirmationURL",
    it: { pre: "Il tuo link per entrare in PEAQ Race.", title: "Il tuo link per entrare", body: "Tocca il pulsante per entrare in PEAQ Race.", cta: "Entra", note: "Il link vale un'ora e funziona una volta sola. Se la richiesta non è tua, ignora questa email." },
    en: { pre: "Your link to sign in to PEAQ Race.", title: "Your sign-in link", body: "Tap the button to sign in to PEAQ Race.", cta: "Sign in", note: "The link is valid for one hour and works only once. If you didn't ask for this, ignore this email." },
  },
  {
    file: "invito.html", supabase: "Invite user", subject: "Il tuo invito a PEAQ Race · Your PEAQ Race invite", url: ".ConfirmationURL",
    it: { pre: "Hai un invito per PEAQ Race.", title: "Hai un invito per PEAQ Race", body: "Ti hanno invitato su PEAQ Race, le gare di corsa e bici divise per lega. Tocca il pulsante per creare il tuo account.", cta: "Accetta l'invito", note: "Se non conosci PEAQ Race, ignora questa email." },
    en: { pre: "You have an invite to PEAQ Race.", title: "You have an invite to PEAQ Race", body: "You've been invited to PEAQ Race, running and cycling races split by league. Tap the button to create your account.", cta: "Accept the invite", note: "If you don't know PEAQ Race, ignore this email." },
  },
  {
    file: "codice-di-verifica.html", supabase: "Reauthentication", subject: "Il tuo codice di verifica · Your verification code", code: true,
    it: { pre: "Il tuo codice di verifica PEAQ Race.", title: "Il tuo codice di verifica", body: "Per confermare che sei tu, scrivi questo codice nell'app:", note: "Il codice vale pochi minuti. Se la richiesta non è tua, ignora questa email." },
    en: { pre: "Your PEAQ Race verification code.", title: "Your verification code", body: "To confirm it's you, type this code in the app:", note: "The code is valid for a few minutes. If you didn't ask for this, ignore this email." },
  },
  {
    file: "avviso-password-cambiata.html", supabase: "Password changed (Security)", subject: "Password cambiata · Password changed",
    it: { pre: "La password del tuo account è cambiata.", title: "Password cambiata", body: "La password del tuo account <strong>{{ .Email }}</strong> è appena stata cambiata.", note: `Se non sei stato tu, scrivici subito a ${AIUTO}.` },
    en: { pre: "Your account password has changed.", title: "Password changed", body: "The password of your account <strong>{{ .Email }}</strong> has just been changed.", note: `If this wasn't you, write to us right away at ${AIUTO}.` },
  },
  {
    file: "avviso-email-cambiata.html", supabase: "Email address changed (Security)", subject: "Email cambiata · Email changed",
    it: { pre: "L'email del tuo account è cambiata.", title: "Email cambiata", body: "L'email del tuo account PEAQ Race è stata cambiata da <strong>{{ .OldEmail }}</strong> a <strong>{{ .Email }}</strong>.", note: `Se non sei stato tu, scrivici subito a ${AIUTO}.` },
    en: { pre: "Your account email has changed.", title: "Email changed", body: "The email of your PEAQ Race account has been changed from <strong>{{ .OldEmail }}</strong> to <strong>{{ .Email }}</strong>.", note: `If this wasn't you, write to us right away at ${AIUTO}.` },
  },
];

const PIEDE = {
  it: { tag: "PEAQ Race · gare di corsa e bici divise per lega", help: `peaqrace.com · per aiuto ${AIUTO}`, fallback: "Se il pulsante non funziona, copia questo indirizzo nel browser:" },
  en: { tag: "PEAQ Race · running and cycling races split by league", help: `peaqrace.com · help: ${AIUTO}`, fallback: "If the button doesn't work, copy this address into your browser:" },
};

const FONT = "Arial, Helvetica, sans-serif";
const barre = LEGHE.map((c, i) => `<td style="width:28px;height:5px;background:${c};border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>${i < LEGHE.length - 1 ? '<td style="width:4px;font-size:0;line-height:0;">&nbsp;</td>' : ""}`).join("");

function scheda(e: Email, lang: "it" | "en"): string {
  const t = e[lang], p = PIEDE[lang];
  const url = e.url ? `{{ ${e.url} }}` : "";
  const pulsante = t.cta && url ? `
          <tr><td style="padding:24px 32px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:999px;background:#0C3EF2;">
              <a href="${url}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;font-weight:bold;line-height:20px;color:#FFFFFF;text-decoration:none;border-radius:999px;">${t.cta}</a>
            </td></tr></table>
          </td></tr>` : "";
  const codice = e.code ? `
          <tr><td style="padding:20px 32px 0;">
            <div style="display:inline-block;padding:14px 24px;border:2px solid #0C3EF2;border-radius:14px;font-family:'Courier New', Courier, monospace;font-size:30px;font-weight:bold;letter-spacing:8px;color:#0B0E14;">{{ .Token }}</div>
          </td></tr>` : "";
  const riserva = t.cta && url ? `<br><br>${p.fallback}<br><a href="${url}" style="color:#0C3EF2;word-break:break-all;">${url}</a>` : "";
  return `
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${t.pre}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F5F8;">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border-radius:20px;">
          <tr><td style="padding:32px 32px 0;">
            <img src="${LOGO}" width="167" height="32" alt="peaq race" style="display:block;border:0;outline:none;text-decoration:none;font-family:${FONT};font-size:22px;font-weight:bold;color:#0B0E14;">
          </td></tr>
          <tr><td style="padding:24px 32px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${barre}</tr></table></td></tr>
          <tr><td style="padding:16px 32px 0;font-family:${FONT};">
            <h1 style="margin:0;font-size:26px;line-height:32px;font-weight:bold;color:#0B0E14;">${t.title}</h1>
            <p style="margin:12px 0 0;font-size:16px;line-height:24px;color:#3A4150;">${t.body}</p>
          </td></tr>${pulsante}${codice}
          <tr><td style="padding:20px 32px 0;font-family:${FONT};font-size:13px;line-height:20px;color:#5B6270;">${t.note}${riserva}</td></tr>
          <tr><td style="padding:28px 32px 32px;font-family:${FONT};font-size:12px;line-height:18px;color:#5B6270;">
            <div style="border-top:1px solid #E6E8E0;padding-top:16px;"><strong style="color:#0B0E14;">${p.tag}</strong><br>${p.help}</div>
          </td></tr>
      </table>
    </td></tr>
  </table>`;
}

function pagina(e: Email): string {
  return `{{- $en := false -}}{{- with .Data -}}{{- with .lang -}}{{- if eq . "en" -}}{{- $en = true -}}{{- end -}}{{- end -}}{{- end -}}
<!doctype html>
<html lang="{{ if $en }}en{{ else }}it{{ end }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>PEAQ Race</title>
</head>
<body style="margin:0;padding:0;background:#F4F5F8;">
{{ if $en }}${scheda(e, "en")}
{{ else }}${scheda(e, "it")}
{{ end }}
</body>
</html>
`;
}

const dir = join(import.meta.dir, "../../docs/email");
mkdirSync(dir, { recursive: true });
for (const e of EMAILS) writeFileSync(join(dir, e.file), pagina(e));
const indice = [
  "# Email di accesso · modelli per Supabase",
  "",
  "Generati da `scripts/email-di-accesso/genera.ts` (non modificarli a mano: cambia lo script e rigeneralo).",
  "Si incollano in Supabase › Authentication › Emails, ognuno nel suo modello, con l'oggetto qui sotto.",
  "La lingua viene da `lang` sull'account (l'app lo scrive): senza, italiano.",
  "",
  "| Modello in Supabase | File | Oggetto |",
  "|---|---|---|",
  ...EMAILS.map((e) => `| ${e.supabase} | \`${e.file}\` | ${e.subject} |`),
  "",
];
writeFileSync(join(dir, "README.md"), indice.join("\n"));
console.log(`${EMAILS.length} modelli scritti in docs/email`);
