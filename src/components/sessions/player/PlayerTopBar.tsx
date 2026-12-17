"use client";

import { ArrowLeft, Ellipsis, Flag, Grid3x3, Keyboard, Minus, Plus, Star, TriangleAlert, Trophy } from "lucide-react";

import { NoteIcon } from "@/components/sessions/player/NoteIcon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ExamTimer } from "@/components/sessions/player/ExamTimer";
import { TEXT_SIZES } from "@/components/sessions/player/use-text-size";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

interface PlayerTopBarProps {
  name: string;
  position: number;
  /** Clinical case on screen: its first and last positions ("Cas clinique · Q 12–17 / 80"). */
  caseRange?: [number, number] | null;
  total: number;
  answered: number;
  completed: boolean;
  timer: { deadline: string; serverNow: string } | null;
  flagged: boolean;
  favorite: boolean;
  hasNote: boolean;
  hasQuestion: boolean;
  textSize: number;
  onQuit: () => void;
  onTimeUp: () => void;
  onFlag: () => void;
  onFavorite: () => void;
  onNote: () => void;
  onReport: () => void;
  onTextSize: (delta: 1 | -1) => void;
  onShortcuts: () => void;
  onMap: () => void;
  onFinish: () => void;
}

/** Slim sticky bar: quit, name, "12 / 80", timer, flag, map (below lg), ⋯ menu, progress. */
export function PlayerTopBar(props: PlayerTopBarProps) {
  const { name, position, total, answered, completed, timer, flagged, favorite, hasQuestion, textSize } = props;
  const percent = total === 0 ? 0 : Math.round((answered / total) * 100);
  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur supports-backdrop-filter:bg-background/70">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-2 sm:px-4 md:px-6">
        <Button variant="ghost" size="sm" onClick={props.onQuit} className="shrink-0">
          <ArrowLeft /> <span className="max-sm:sr-only">Quitter</span>
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {completed ? "Correction · " : ""}
            {props.caseRange ? `Cas clinique · Q ${props.caseRange[0]}–${props.caseRange[1]} / ${total}` : `Question ${position} / ${total}`}
          </p>
        </div>
        {timer && !completed && <ExamTimer deadline={timer.deadline} serverNow={timer.serverNow} onExpire={props.onTimeUp} />}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={props.onFlag}
              disabled={!hasQuestion}
              aria-pressed={flagged}
              aria-label={flagged ? "Retirer le signalement" : "Signaler pour révision"}
              className={cn(flagged && "bg-qroc/12 text-qroc hover:bg-qroc/20 hover:text-qroc")}
            >
              <Flag className={cn(flagged && "fill-current")} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Signaler pour révision <Kbd>F</Kbd>
          </TooltipContent>
        </Tooltip>
        <Button variant="ghost" size="icon" onClick={props.onMap} aria-label="Carte des questions" className="lg:hidden">
          <Grid3x3 />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Plus d'actions">
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem disabled={!hasQuestion} onSelect={props.onFavorite}>
              <Star className={cn(favorite && "fill-qroc text-qroc")} />
              {favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!hasQuestion} onSelect={props.onNote}>
              <NoteIcon hasNote={props.hasNote} /> Ma note
              {props.hasNote && <span className="sr-only">(1 note enregistrée)</span>}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!hasQuestion} onSelect={props.onReport}>
              <TriangleAlert /> Signaler une erreur
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center justify-between font-normal">
              Taille du texte
              <span className="flex gap-1">
                <Button variant="outline" size="icon-xs" aria-label="Réduire le texte" disabled={textSize === 0} onClick={() => props.onTextSize(-1)}>
                  <Minus />
                </Button>
                <Button
                  variant="outline"
                  size="icon-xs"
                  aria-label="Agrandir le texte"
                  disabled={textSize === TEXT_SIZES - 1}
                  onClick={() => props.onTextSize(1)}
                >
                  <Plus />
                </Button>
              </span>
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={props.onShortcuts} className="max-md:hidden">
              <Keyboard /> Raccourcis clavier
            </DropdownMenuItem>
            {!completed && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={props.onFinish}>
                  <Trophy /> {timer ? "Terminer l'examen" : "Terminer la session"}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Progress value={percent} aria-label={`${answered} questions répondues sur ${total}`} className="h-1 rounded-none" />
    </header>
  );
}
