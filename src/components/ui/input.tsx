import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-9 w-full min-w-0 rounded-md border border-line bg-surface px-3 py-1 text-sm text-text outline-none transition-colors placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:border-iris focus-visible:ring-2 focus-visible:ring-iris/40",
        className
      )}
      {...props}
    />
  );
}

export { Input };
