import type { ReactNode } from "react";

import { ExampleNav } from "./example-nav";
import type { ExamplePage } from "./model";

export const REPOSITORY_URL = "https://github.com/moritzbrantner/tables";

type SiteShellProps = {
  children: ReactNode;
  className?: string;
  description: ReactNode;
  page: ExamplePage;
  title: string;
};

/** Header, page title and one-paragraph explanation shared by every example page. */
export function SiteShell({ children, className, description, page, title }: SiteShellProps) {
  return (
    <main className={["app-shell", className].filter(Boolean).join(" ")}>
      <header className="site-header">
        <a className="site-header__brand" href="./">
          @moritzbrantner/tables
        </a>
        <ExampleNav page={page} />
        <a className="site-header__source" href={REPOSITORY_URL}>
          Source on GitHub
        </a>
      </header>

      <section className="hero" data-testid="examples-hero">
        <h1>{title}</h1>
        <div className="hero__description">{description}</div>
      </section>

      {children}
    </main>
  );
}
