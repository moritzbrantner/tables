import { exampleLinks, type ExamplePage } from "./model";

export function ExampleNav({ page }: { page: ExamplePage }) {
  return (
    <nav aria-label="Examples navigation" className="example-nav">
      {exampleLinks.map((link) => (
        <a
          aria-current={page === link.id ? "page" : undefined}
          className="example-nav__link"
          href={link.href}
          key={link.id}
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
