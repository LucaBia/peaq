import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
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
import { cn } from "@/lib/utils";
import { AppFrame, PrimaryButton } from "@/components/app/ui";
import { Toaster } from "@/components/ui/sonner";

/** 404 and crash pages: in the app's language and look. They can render outside RootComponent, so they bring their own language provider. */
function Fallback({ children }: { children: ReactNode }) {
  return (
    <AppLangProvider>
      <AppFrame>
        <main className="flex flex-1 flex-col justify-center px-6 py-10 text-center">{children}</main>
      </AppFrame>
    </AppLangProvider>
  );
}

const homeCls = "flex h-14 w-full items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function NotFoundText() {
  const { t } = useAppLang();
  return (
    <>
      <p className="font-display text-7xl">404</p>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">{t.common.notFound}</h1>
      <p className="mt-2 text-muted-foreground">{t.common.notFoundSub}</p>
      <Link to="/" className={cn(homeCls, "mt-8")}>{t.common.home}</Link>
    </>
  );
}

function NotFoundComponent() {
  return <Fallback><NotFoundText /></Fallback>;
}

function CrashText({ onRetry }: { onRetry: () => void }) {
  const { t } = useAppLang();
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{t.common.crash}</h1>
      <p className="mt-2 text-muted-foreground">{t.common.crashSub}</p>
      <div className="mt-8 space-y-2">
        <PrimaryButton onClick={onRetry}>{t.common.retry}</PrimaryButton>
        <a href="/" className="flex h-12 items-center justify-center text-base font-medium text-primary hover:underline">{t.common.home}</a>
      </div>
    </>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return <Fallback><CrashText onRetry={() => { router.invalidate(); reset(); }} /></Fallback>;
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
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@400;500;700&family=JetBrains+Mono:wght@400;700&family=Kanit:ital,wght@0,300;0,400;0,500;0,600;0,700;1,800;1,900&display=swap" },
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
        <Outlet />
        <Toaster position="top-center" />
      </AppLangProvider>
    </QueryClientProvider>
  );
}
