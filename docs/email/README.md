# Email di accesso · modelli per Supabase

Generati da `scripts/email-di-accesso/genera.ts` (non modificarli a mano: cambia lo script e rigeneralo).
Si incollano in Supabase › Authentication › Emails, ognuno nel suo modello, con l'oggetto qui sotto.
La lingua viene da `lang` sull'account (l'app lo scrive): senza, italiano.

| Modello in Supabase | File | Oggetto |
|---|---|---|
| Confirm sign up | `conferma-registrazione.html` | Conferma la tua email · Confirm your email |
| Reset password | `nuova-password.html` | Scegli una nuova password · Reset your password |
| Change email address | `cambio-email.html` | Conferma il nuovo indirizzo · Confirm your new email |
| Magic link or OTP | `link-per-entrare.html` | Il tuo link per entrare · Your sign-in link |
| Invite user | `invito.html` | Il tuo invito a PEAQ Race · Your PEAQ Race invite |
| Reauthentication | `codice-di-verifica.html` | Il tuo codice di verifica · Your verification code |
| Password changed (Security) | `avviso-password-cambiata.html` | Password cambiata · Password changed |
| Email address changed (Security) | `avviso-email-cambiata.html` | Email cambiata · Email changed |
