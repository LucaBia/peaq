import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { rememberNext } from "@/lib/app/auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location, cause }) => {
    // A link opened from outside (a race shared in a chat) is kept for after the login; not a logout from inside the app.
    const out = () => { if (cause === "enter") rememberNext(location.href); return redirect({ to: "/welcome" }); };
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) throw out();
    const { data, error } = await supabase.auth.getUser();
    if (data.user) return { user: data.user };
    // No connection or server down (weak signal at a race): the session saved here still counts, the server decides on the next request.
    if (isAuthRetryableFetchError(error)) return { user: s.session.user };
    throw out();
  },
  // The tab title in the chosen language is set for the whole site by <PageTitle /> in routes/__root.tsx.
  component: Outlet,
});
