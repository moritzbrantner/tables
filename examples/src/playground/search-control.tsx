import type { ReactNode } from "react";

import { Label, SearchField } from "../demo-ui";

export function SearchControl({
  children,
  label,
  onChange,
  placeholder,
  value,
}: {
  children?: ReactNode;
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <div className="search-control">
      <Label>
        {label}
        {children}
      </Label>
      <SearchField
        inputProps={{ "aria-label": label }}
        onValueChange={onChange}
        placeholder={placeholder}
        value={value}
      />
    </div>
  );
}
