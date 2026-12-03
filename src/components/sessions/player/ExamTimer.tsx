"use client";

import { Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { DANGER_MS, formatClock, timerLevel, WARNING_MS } from "@/lib/sessions/time";
import { cn } from "@/lib/utils";

interface ExamTimerProps {
  deadline: string;
  serverNow: string;
  onExpire: () => void;
}

/**
 * Countdown on server time: the offset between the server's clock and this
 * device's is measured once, so a wrong phone clock can't add time.
 */
export function ExamTimer({ deadline, serverNow, onExpire }: ExamTimerProps) {
  const [offset] = useState(() => Date.parse(serverNow) - Date.now());
  const [remaining, setRemaining] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const warned = useRef({ warning: false, danger: false, expired: false });
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });

  useEffect(() => {
    const end = Date.parse(deadline);
    const tick = () => {
      const left = end - (Date.now() + offset);
      setRemaining(left);
      const w = warned.current;
      if (left <= 0 && !w.expired) {
        w.expired = true;
        expire.current();
      } else if (left <= DANGER_MS && left > 0 && !w.danger) {
        w.danger = w.warning = true;
        setAnnouncement("Plus qu'une minute");
        toast.warning("Plus qu'une minute !");
      } else if (left <= WARNING_MS && left > DANGER_MS && !w.warning) {
        w.warning = true;
        setAnnouncement("Plus que 5 minutes");
        toast.warning("Plus que 5 minutes.");
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline, offset]);

  const level = remaining === null ? "normal" : timerLevel(remaining);
  return (
    <div
      className={cn(
        "flex h-9 items-center gap-1.5 rounded-xl border bg-card px-2.5 text-sm font-semibold tabular-nums",
        level === "warning" && "border-qroc/50 bg-qroc/10 text-qroc",
        level === "danger" && "border-wrong/50 bg-wrong/10 text-wrong motion-safe:animate-pulse",
      )}
    >
      <Timer className="size-4" aria-hidden="true" />
      <span className="sr-only">Temps restant :</span>
      <span>{remaining === null ? "--:--" : formatClock(remaining)}</span>
      {level !== "normal" && <span className="sr-only">{level === "danger" ? "(urgent)" : "(bientôt fini)"}</span>}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
