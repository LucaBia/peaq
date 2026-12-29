import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { AppLangProvider, useAppLang } from "@/lib/app/i18n";
import { dict } from "@/lib/i18n";
import { AppFrame, ButtonLink, PrimaryButton, sectionTitleCls } from "@/components/app/ui";
import { LogoSymbol } from "@/components/peaq/logo";
import { Toaster } from "@/components/ui/sonner";
import { PageTitle } from "@/lib/app/pageTitle";

/**
 * 404 and crash pages: in the app's language and look. They can render outside RootComponent, so they bring their own
 * language provider. The text in the middle; `actions`, if any, at the bottom.
 */
function Fallback({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <AppLangProvider>
      <AppFrame>
        <main className="flex flex-1 flex-col px-sheet text-center">
          <div className="flex flex-1 flex-col justify-center py-10">{children}</div>
          {actions && <div className="pb-safe space-y-2">{actions}</div>}
        </main>
      </AppFrame>
    </AppLangProvider>
  );
}

function NotFoundText() {
  const { t } = useAppLang();
  return (
    <>
      <p className="font-display text-hero">404</p>
      <h1 className={`${sectionTitleCls} mt-4`}>{t.common.notFound}</h1>
      <p className="mt-2 text-muted-foreground">{t.common.notFoundSub}</p>
      {/* The main button of the app, 64 px with the text at 20 (docs/08, voce 96), like «Riprova» of the crash page. */}
      <ButtonLink to="/" className="mt-8">{t.common.home}</ButtonLink>
    </>
  );
}

function NotFoundComponent() {
  return <Fallback><NotFoundText /></Fallback>;
}

/**
 * Figma «N · Errore – Pagina non caricata» (1485:20633): the league lines with a red «!», title and text in the
 * middle, «Riprova» at the bottom. The way home stays under it: this page has no tab bar.
 */
function CrashText() {
  const { t } = useAppLang();
  return (
    <>
      <div className="relative mx-auto w-20" aria-hidden>
        <LogoSymbol className="w-20 opacity-50" />
        <span className="absolute -right-3 -top-1.5 grid size-7 place-items-center rounded-full bg-destructive text-body font-medium leading-none text-white">!</span>
      </div>
      <h1 className="mt-6 text-section-title font-normal tracking-tight">{t.common.crash}</h1>
      <p className="mt-2 text-body text-muted-foreground">{t.common.crashSub}</p>
    </>
  );
}

function CrashActions({ onRetry }: { onRetry: () => void }) {
  const { t } = useAppLang();
  return (
    <>
      <PrimaryButton onClick={onRetry}>{t.common.retry}</PrimaryButton>
      <a href="/" className="flex h-button items-center justify-center rounded-full text-body font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{t.common.home}</a>
    </>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return <Fallback actions={<CrashActions onRetry={() => { router.invalidate(); reset(); }} />}><CrashText /></Fallback>;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Defaults for pages without their own head (admin panel, 404). Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "PEAQ Race" },
      { name: "description", content: dict.it.meta.description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // Signed out, from here, from another tab or because the session ended: what was read for that athlete must not
      // stay in memory for whoever logs in next on this device.
      if (event === "SIGNED_OUT") queryClient.clear();
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AppLangProvider>
        <PageTitle />
        <Outlet />
        <Toaster />
      </AppLangProvider>
    </QueryClientProvider>
  );
}
