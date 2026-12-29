/**
 * The page the server sends when the app itself could not start (src/server.ts, src/start.ts): plain HTML, without the
 * app around it. Texts of Figma «N · Errore – Pagina non caricata» (1485:20633), in Italian; a small script switches
 * them to English when the visitor chose English («peaq-lang», the same choice as the app and the landing). Colours of
 * the app: blue button, grey #6B7080 text, red «!».
 */
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <title>Qualcosa è andato storto — PEAQ</title>
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="robots" content="noindex" />
    <style>
      body { font: 300 16px/1.5 Kanit, system-ui, -apple-system, sans-serif; background: #fff; color: #000; display: grid; place-items: center; min-height: 100vh; min-height: 100dvh; margin: 0; padding: 1.5rem; box-sizing: border-box; }
      main { max-width: 26rem; width: 100%; text-align: center; }
      .mark { display: inline-grid; place-items: center; width: 2.5rem; height: 2.5rem; border-radius: 50%; background: #b42318; color: #fff; font-weight: 500; font-size: 1.25rem; margin-bottom: 1.5rem; }
      h1 { font-size: 1.5rem; font-weight: 400; margin: 0 0 0.5rem; }
      p { color: #6b7080; font-size: 0.9375rem; margin: 0 0 2rem; }
      .actions { display: grid; gap: 0.5rem; }
      button, a { display: flex; align-items: center; justify-content: center; border-radius: 999px; font: inherit; font-weight: 400; cursor: pointer; text-decoration: none; }
      button { min-height: 4rem; border: 0; background: #0c3ef2; color: #fff; font-size: 1.25rem; }
      a { min-height: 3rem; color: #0c3ef2; font-size: 1rem; }
      a:hover { text-decoration: underline; }
      :focus-visible { outline: 2px solid #0c3ef2; outline-offset: 2px; }
    </style>
  </head>
  <body>
    <main>
      <div class="mark" aria-hidden="true">!</div>
      <h1 data-t="title">Qualcosa è andato storto</h1>
      <p data-t="text">Controlla la connessione e riprova. Non hai perso niente.</p>
      <div class="actions">
        <button type="button" onclick="location.reload()" data-t="retry">Riprova</button>
        <a href="/" data-t="home">Torna alla pagina iniziale</a>
      </div>
    </main>
    <script>
      try {
        var saved = localStorage.getItem("peaq-lang"), phone = (navigator.languages && navigator.languages[0]) || navigator.language || "";
        if (saved === "en" || (saved !== "it" && String(phone).toLowerCase().indexOf("en") === 0)) {
          var en = { title: "Something went wrong", text: "Check your connection and try again. Nothing you did was lost.", retry: "Try again", home: "Go to the home page" };
          document.documentElement.lang = "en";
          document.title = en.title + " — PEAQ";
          document.querySelectorAll("[data-t]").forEach(function (el) { el.textContent = en[el.getAttribute("data-t")]; });
        }
      } catch (e) {}
    </script>
  </body>
</html>`;
}
