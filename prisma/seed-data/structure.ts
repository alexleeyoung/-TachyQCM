import type { SeedModule } from "./types";

// Every module listed here is DEMO data: seed-demo.ts deletes and recreates
// these modules (matched by study year + name), with their courses and exams.

export const STRUCTURE: SeedModule[] = [
  // ---------------- 1ère année ----------------
  {
    year: "1a",
    name: "Anatomie",
    courses: ["Ostéologie du membre supérieur", "Myologie du membre inférieur", "Le cœur"],
    exams: [
      { source: "Externat Alger", year: 2023, period: "P1", freeSample: true },
      { source: "Externat Alger", year: 2024, period: "P1" },
      { source: "Externat Oran", year: 2023, period: "P1" },
      { source: "Externat Oran", year: 2024, period: "P2" },
    ],
  },
  {
    year: "1a",
    name: "Biochimie",
    courses: ["Glucides", "Lipides", "Enzymologie"],
    exams: [
      { source: "Externat Alger", year: 2022, period: "P2" },
      { source: "Externat Alger", year: 2024, period: "P2" },
      { source: "Externat Constantine", year: 2022, period: "P2" },
      { source: "Externat Constantine", year: 2024, period: "P3" },
    ],
  },
  {
    year: "1a",
    name: "Cytologie",
    courses: ["La membrane plasmique", "Le noyau", "La mitose"],
    exams: [
      { source: "Externat Alger", year: 2023, period: "P3" },
      { source: "Externat Alger", year: 2025, period: "P3" },
      { source: "Externat Blida", year: 2023, period: "P3" },
      { source: "Externat Blida", year: 2025, period: "P1" },
    ],
  },
  // ---------------- 3ème année ----------------
  {
    year: "3a",
    name: "Cardiologie",
    courses: ["Insuffisance cardiaque", "HTA", "Valvulopathies", "Sémiologie cardiaque"],
    exams: [
      { source: "Externat Alger", year: 2023, period: "P2", freeSample: true },
      { source: "Externat Alger", year: 2024, period: "P2" },
      { source: "Externat Oran", year: 2023, period: "P2" },
      { source: "Externat Oran", year: 2025, period: "P1" },
    ],
  },
  {
    year: "3a",
    name: "Pneumologie",
    courses: ["Asthme", "BPCO", "Pneumonies", "Épanchement pleural"],
    exams: [
      { source: "Externat Alger", year: 2022, period: "P3" },
      { source: "Externat Alger", year: 2024, period: "P3" },
      { source: "Externat Annaba", year: 2022, period: "P3" },
      { source: "Externat Annaba", year: 2024, period: "RATTRAPAGE" },
    ],
  },
  {
    year: "3a",
    name: "Gastro-entérologie",
    courses: ["Ulcère gastroduodénal", "Cirrhose", "Hépatites virales"],
    exams: [
      { source: "Externat Alger", year: 2021, period: "P4" },
      { source: "Externat Alger", year: 2023, period: "P4" },
      { source: "Externat Sétif", year: 2021, period: "P4" },
      { source: "Externat Sétif", year: 2023, period: "P4" },
    ],
  },
  // ---------------- 5ème année ----------------
  {
    year: "5a",
    name: "Pédiatrie",
    courses: ["Bronchiolite", "Diarrhée aiguë du nourrisson", "Déshydratation", "Vaccination"],
    exams: [
      { source: "Externat Alger", year: 2024, period: "P5", freeSample: true },
      { source: "Externat Alger", year: 2022, period: "P5" },
      { source: "Externat Tizi Ouzou", year: 2022, period: "P5" },
      { source: "Externat Tizi Ouzou", year: 2024, period: "P6" },
    ],
  },
  {
    year: "5a",
    name: "Gynéco-obstétrique",
    courses: ["Grossesse normale", "Pré-éclampsie", "Hémorragies du post-partum"],
    exams: [
      { source: "Externat Alger", year: 2023, period: "P1" },
      { source: "Externat Alger", year: 2025, period: "RATTRAPAGE" },
      { source: "Externat Batna", year: 2023, period: "P2" },
      { source: "Externat Batna", year: 2025, period: "P2" },
    ],
  },
  // ---------------- Résidanat ----------------
  {
    year: "residanat",
    name: "Urgences médicales",
    courses: ["Arrêt cardio-respiratoire", "État de choc", "Coma"],
    exams: [
      { source: "Externat Alger", year: 2023, period: "SYNTHESE", freeSample: true },
      { source: "Externat Alger", year: 2025, period: "SYNTHESE" },
      { source: "Externat Tlemcen", year: 2023, period: "SYNTHESE" },
      { source: "Externat Tlemcen", year: 2025, period: "SYNTHESE" },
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
