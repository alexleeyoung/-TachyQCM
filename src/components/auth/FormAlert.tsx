import { CircleAlert, CircleCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";

/** Form-level error or success message, announced to screen readers. */
export function FormAlert({ error, message }: { error?: string; message?: string }) {
  if (error) {
    return (
      <Alert variant="destructive" role="alert">
        <CircleAlert />
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (message) {
    return (
      <Alert role="status">
        <CircleCheck className="text-emerald-600 dark:text-emerald-400" />
        <AlertDescription className="text-foreground">{message}</AlertDescription>
      </Alert>
    );
  }
  return null;
}
