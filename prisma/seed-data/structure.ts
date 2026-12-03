import type { SeedModule } from "./types";

// Every module listed here is DEMO data: seed-demo.ts deletes and recreates
// these modules (matched by faculty + study year + name), with their courses and exams.
// Alger by default. Exams are keyed by (module, kind, year, period): no two alike.

export const STRUCTURE: SeedModule[] = [
  // ---------------- 1ère année ----------------
  {
    year: "1a",
    name: "Anatomie",
    courses: ["Ostéologie du membre supérieur", "Myologie du membre inférieur", "Le cœur"],
    exams: [
      { kind: "EXTERNAT", year: 2023, period: "P1", freeSample: true },
      { kind: "EXTERNAT", year: 2024, period: "P1" },
      { kind: "EXTERNAT", year: 2022, period: "P1" },
      { kind: "EXTERNAT", year: 2024, period: "P2" },
    ],
  },
  {
    year: "1a",
    name: "Biochimie",
    courses: ["Glucides", "Lipides", "Enzymologie"],
    exams: [
      { kind: "EXTERNAT", year: 2022, period: "P2" },
      { kind: "EXTERNAT", year: 2024, period: "P2" },
      { kind: "EXTERNAT", year: 2023, period: "P2" },
      { kind: "EXTERNAT", year: 2024, period: "P3" },
    ],
  },
  {
    year: "1a",
    name: "Cytologie",
    courses: ["La membrane plasmique", "Le noyau", "La mitose"],
    exams: [
      { kind: "EXTERNAT", year: 2023, period: "P3" },
      { kind: "EXTERNAT", year: 2025, period: "P3" },
      { kind: "EXTERNAT", year: 2022, period: "P3" },
      { kind: "EXTERNAT", year: 2025, period: "P1" },
    ],
  },
  // ---------------- 3ème année ----------------
  {
    year: "3a",
    name: "Cardiologie",
    courses: ["Insuffisance cardiaque", "HTA", "Valvulopathies", "Sémiologie cardiaque"],
    exams: [
      { kind: "EXTERNAT", year: 2023, period: "P2", freeSample: true },
      { kind: "EXTERNAT", year: 2024, period: "P2" },
      { kind: "EXTERNAT", year: 2022, period: "P2" },
      { kind: "EXTERNAT", year: 2025, period: "P1" },
    ],
  },
  {
    year: "3a",
    name: "Pneumologie",
    courses: ["Asthme", "BPCO", "Pneumonies", "Épanchement pleural"],
    exams: [
      { kind: "EXTERNAT", year: 2022, period: "P3" },
      { kind: "EXTERNAT", year: 2024, period: "P3" },
      { kind: "EXTERNAT", year: 2023, period: "P3" },
      { kind: "RESIDANAT", year: 2024, period: "SYNTHESE" },
    ],
  },
  {
    year: "3a",
    name: "Gastro-entérologie",
    courses: ["Ulcère gastroduodénal", "Cirrhose", "Hépatites virales"],
    exams: [
      { kind: "EXTERNAT", year: 2021, period: "P4" },
      { kind: "EXTERNAT", year: 2023, period: "P4" },
      { kind: "EXTERNAT", year: 2022, period: "P4" },
      { kind: "EXTERNAT", year: 2024, period: "P4" },
    ],
  },
  // ---------------- 5ème année ----------------
  {
    year: "5a",
    name: "Pédiatrie",
    courses: ["Bronchiolite", "Diarrhée aiguë du nourrisson", "Déshydratation", "Vaccination"],
    exams: [
      { kind: "EXTERNAT", year: 2024, period: "P5", freeSample: true },
      { kind: "EXTERNAT", year: 2022, period: "P5" },
      { kind: "EXTERNAT", year: 2023, period: "P5" },
      { kind: "EXTERNAT", year: 2024, period: "P6" },
    ],
  },
  {
    year: "5a",
    name: "Gynéco-obstétrique",
    courses: ["Grossesse normale", "Pré-éclampsie", "Hémorragies du post-partum"],
    exams: [
      { kind: "EXTERNAT", year: 2023, period: "P1" },
      { kind: "EXTERNAT", year: 2025, period: "RATTRAPAGE" },
      { kind: "EXTERNAT", year: 2023, period: "P2" },
      { kind: "EXTERNAT", year: 2025, period: "P2" },
    ],
  },
  // ---------------- Résidanat ----------------
  {
    year: "residanat",
    name: "Urgences médicales",
    courses: ["Arrêt cardio-respiratoire", "État de choc", "Coma"],
    exams: [
      { kind: "EXTERNAT", year: 2023, period: "SYNTHESE", freeSample: true },
      { kind: "EXTERNAT", year: 2025, period: "SYNTHESE" },
      { kind: "EXTERNAT", year: 2024, period: "SYNTHESE" },
      { kind: "RESIDANAT", year: 2025, period: "SYNTHESE" },
    ],
  },
  // ---------------- Oran (3ème année + Résidanat, same question content) ----------------
  {
    faculty: "oran",
    year: "3a",
    name: "Cardiologie",
    courses: ["Insuffisance cardiaque", "HTA", "Valvulopathies", "Sémiologie cardiaque"],
    exams: [
      { kind: "EXTERNAT", year: 2024, period: "P1" },
      { kind: "EXTERNAT", year: 2025, period: "P1" },
    ],
  },
  {
    faculty: "oran",
    year: "residanat",
    name: "Urgences médicales",
    courses: ["Arrêt cardio-respiratoire", "État de choc", "Coma"],
    exams: [
      { kind: "EXTERNAT", year: 2024, period: "SYNTHESE" },
      { kind: "RESIDANAT", year: 2025, period: "SYNTHESE" },
    ],
  },
  // ---------------- Empty years (modules + courses, no exams) ----------------
  { year: "2a", name: "Physiologie", courses: ["Physiologie cardiaque", "Physiologie rénale"], exams: [] },
  { year: "2a", name: "Histologie", courses: ["Tissu épithélial", "Tissu conjonctif"], exams: [] },
  { year: "4a", name: "Neurologie", courses: ["Épilepsie", "Accidents vasculaires cérébraux"], exams: [] },
  { year: "4a", name: "Néphrologie", courses: ["Insuffisance rénale aiguë", "Syndrome néphrotique"], exams: [] },
  { year: "6a", name: "Psychiatrie", courses: ["Dépression", "Schizophrénie"], exams: [] },
  { year: "6a", name: "Médecine légale", courses: ["Certificats médicaux", "Levée de corps"], exams: [] },
];
