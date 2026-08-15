import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { QueLogo } from "@/components/que-logo";

export function SiteNav() {
  const [authed, setAuthed] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuthed(!!data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, s) => setAuthed(!!s));
    return () => subscription.unsubscribe();
  }, []);

  return (
    <header className="border-b border-border bg-background">
      <nav className="container-editorial flex h-20 items-center justify-between">
        <Link to="/" aria-label="Que home" className="inline-flex items-center">
          <QueLogo contextual className="h-9 w-9 text-foreground" />
        </Link>
        <div className="hidden items-center gap-8 md:flex">
          <Link
            to="/"
            className="text-sm text-muted-foreground hover:text-foreground"
            activeProps={{ className: "text-foreground border-b-2 border-primary pb-1" }}
            activeOptions={{ exact: true }}
          >
            Home
          </Link>
          <a href="/#features" className="text-sm text-muted-foreground hover:text-foreground">
            Features
          </a>
          <a href="/#pricing" className="text-sm text-muted-foreground hover:text-foreground">
            Pricing
          </a>
        </div>
        <div className="flex items-center gap-3">
          {authed ? (
            <Link
              to="/dashboard"
              className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link to="/auth" className="text-sm font-medium hover:underline">
                Log in
              </Link>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                Sign up with QUE
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
