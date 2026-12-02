import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** Spinning loader; static (and dimmer) when the user asks for reduced motion. */
export function Spinner({ className, ...props }: React.ComponentProps<typeof LoaderCircle>) {
  return (
    <LoaderCircle
      data-slot="spinner"
      aria-hidden="true"
      className={cn("size-4 animate-spin motion-reduce:animate-none motion-reduce:opacity-70", className)}
      {...props}
    />
  );
}
