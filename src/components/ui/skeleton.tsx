import { cn } from "cn"

// Soft shimmer instead of a pulse; reduced-motion users get a static block.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-md bg-muted",
        "before:absolute before:inset-0 before:-translate-x-full before:bg-linear-to-r before:from-transparent before:via-foreground/6 before:to-transparent motion-safe:before:animate-shimmer motion-reduce:before:hidden",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
