"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Form submit button that shows the spinner and blocks double submits while the form action runs. */
export function SubmitButton(props: Omit<React.ComponentProps<typeof Button>, "type" | "loading" | "asChild">) {
  const { pending } = useFormStatus();
  return <Button type="submit" loading={pending} {...props} />;
}
