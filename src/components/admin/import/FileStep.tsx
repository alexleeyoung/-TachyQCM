"use client";

import { FileSpreadsheet, FileText, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { previewImportAction } from "@/actions/admin/import";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Spinner } from "@/components/shared/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { templateHref } from "@/lib/admin/import/links";
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from "@/lib/admin/import/parse";
import { cn } from "@/lib/utils";
import type { ImportExamOption, ImportFilePreview } from "@/types/admin-import";

interface FileStepProps {
  examId: string;
  exam: ImportExamOption | null;
  onPreview: (preview: ImportFilePreview) => void;
}

const ACCEPT = ".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** ② The template to fill, then the filled file (read and checked on the server, nothing saved). */
export function FileStep({ examId, exam, onPreview }: FileStepProps) {
  const { slug } = useFaculty();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, startTransition] = useTransition();
  const [reading, setReading] = useState<string | null>(null);

  function send(file: File) {
    if (file.size > MAX_IMPORT_BYTES) return void toast.error("Fichier trop lourd : 2 Mo au plus.");
    setReading(file.name);
    const data = new FormData();
    data.set("faculty", slug);
    data.set("examId", examId);
    data.set("file", file);
    startTransition(async () => {
      const result = await previewImportAction(data);
      setReading(null);
      if (input.current) input.current.value = "";
      if (!result.success) return void toast.error(result.error);
      onPreview(result.data);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">2. Fichier</CardTitle>
        <CardDescription>
          Une ligne par question, {MAX_IMPORT_ROWS} au plus, 2 Mo au plus{exam ? ` · cours du module ${exam.moduleName}` : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Modèle :</span>
          <Button variant="outline" size="sm" asChild>
            <a href={templateHref("xlsx")} download>
              <FileSpreadsheet /> Excel (.xlsx)
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={templateHref("csv")} download>
              <FileText /> CSV
            </a>
          </Button>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (file && !pending) send(file);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors",
            dragging ? "border-primary bg-primary/5" : "hover:border-primary/60 hover:bg-muted/40",
            pending && "pointer-events-none opacity-70",
          )}
        >
          {pending ? <Spinner className="size-6 text-primary" /> : <Upload className="size-6 text-muted-foreground" aria-hidden="true" />}
          <span className="font-medium">{pending ? `Lecture de ${reading ?? "fichier"}…` : "Dépose le fichier rempli ici"}</span>
          <span className="text-xs text-muted-foreground">ou clique pour le choisir · .xlsx ou .csv</span>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={pending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) send(file);
            }}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Rien n&apos;est enregistré à cette étape : tu vérifies chaque ligne avant d&apos;importer. Les images s&apos;ajoutent ensuite dans
          l&apos;éditeur.
        </p>
      </CardContent>
    </Card>
  );
}
