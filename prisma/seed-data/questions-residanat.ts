import { caseQ, qcm, qcs, qroc, type SeedModuleContent } from "./types";

// ============================================================
// Résidanat: Urgences médicales
// ============================================================
const ACR = "Arrêt cardio-respiratoire";
const CHOC = "État de choc";
const COMA = "Coma";

const urgences: SeedModuleContent = {
  module: "Urgences médicales",
  questions: [
    qcs(ACR, "Chez l'adulte, la fréquence des compressions thoraciques est de :",
      ["100 à 120 par minute", "60 à 80 par minute", "140 à 160 par minute", "30 à 40 par minute", "200 par minute"], "A",
      "Des compressions efficaces : 100 à 120/min, 5 à 6 cm de profondeur, relâchement complet."),
    qcs(ACR, "Chez l'adulte, le rapport compressions/insufflations est de :", ["30:2", "15:2", "5:1", "30:5", "10:1"], "A",
      "Le rapport de 30 compressions pour 2 insufflations s'applique à l'adulte."),
    qcm(ACR, "Sont des rythmes choquables :",
      ["La fibrillation ventriculaire", "La tachycardie ventriculaire sans pouls", "L'asystolie", "L'activité électrique sans pouls", "La bradycardie sinusale"], "AB",
      "L'asystolie et l'activité électrique sans pouls ne sont pas choquables."),
    qcs(ACR, "Dans un arrêt cardiaque à rythme non choquable, le médicament à administrer dès que possible est :",
      ["L'adrénaline", "L'amiodarone", "L'atropine", "La lidocaïne", "Le gluconate de calcium"], "A",
      "L'adrénaline (1 mg IV) est donnée dès que possible puis toutes les 3 à 5 minutes."),
    qcm(ACR, "Les signes de l'arrêt cardio-respiratoire sont :",
      ["L'inconscience", "L'absence de respiration normale", "L'absence de pouls carotidien", "Une toux", "Une réponse aux ordres simples"], "ABC",
      "Devant une victime inconsciente qui ne respire pas normalement, on débute la réanimation sans attendre."),
    qroc(ACR, "Quelle profondeur de compression thoracique est recommandée chez l'adulte ?", "5 à 6 cm",
      "Des compressions trop superficielles sont inefficaces, trop profondes elles augmentent les lésions."),

    qcm(CHOC, "Sont des signes cliniques d'état de choc :",
      ["Une PA systolique < 90 mmHg", "Une tachycardie", "Des marbrures", "Une oligurie", "Une bradycardie avec peau chaude et rosée"], "ABCD",
      "Les marbrures et l'oligurie traduisent l'hypoperfusion des tissus."),
    qcs(CHOC, "Le traitement de première intention du choc anaphylactique est :",
      ["L'adrénaline par voie intramusculaire", "Les corticoïdes seuls", "Les antihistaminiques seuls", "La dopamine", "Le remplissage seul"], "A",
      "L'adrénaline IM est le traitement de référence ; corticoïdes et antihistaminiques ne viennent qu'en complément."),
    qcs(CHOC, "Le choc cardiogénique est dû à :",
      ["Une défaillance de la pompe cardiaque", "Une hypovolémie", "Une vasodilatation d'origine septique", "Une réaction anaphylactique", "Une hémorragie"], "A",
      "Le choc cardiogénique est un choc par baisse du débit cardiaque, le plus souvent après un infarctus étendu."),
    qcm(CHOC, "Le choc septique associe :",
      ["Une infection", "Une hypotension persistante malgré le remplissage", "Un besoin de vasopresseurs", "Une lactatémie > 2 mmol/L", "Une absence de foyer infectieux"], "ABCD",
      "Selon Sepsis-3, le choc septique est un sepsis avec vasopresseurs nécessaires et lactate > 2 mmol/L malgré le remplissage."),
    qcs(CHOC, "Le vasopresseur de référence du choc septique est :",
      ["La noradrénaline", "La dobutamine", "L'isoprénaline", "L'adrénaline par voie IM", "L'atropine"], "A",
      "La noradrénaline restaure la pression artérielle moyenne, avec un objectif ≥ 65 mmHg."),
    qroc(CHOC, "Quel marqueur biologique d'hypoperfusion tissulaire est dosé dans tout état de choc ?", "Le lactate (lactatémie)",
      "L'élévation du lactate reflète le métabolisme anaérobie ; sa décroissance témoigne de l'efficacité du traitement.",
      { draft: true }),

    qcs(COMA, "Le score de Glasgow varie de :", ["3 à 15", "0 à 10", "1 à 20", "0 à 15", "5 à 25"], "A",
      "Le score minimal est 3 (aucune réponse) et le maximal 15 (patient normal)."),
    qcm(COMA, "Le score de Glasgow évalue :",
      ["L'ouverture des yeux", "La réponse verbale", "La réponse motrice", "Le diamètre des pupilles", "La fréquence cardiaque"], "ABC",
      "Les pupilles sont examinées à part, car elles ne font pas partie du score."),
    qcs(COMA, "Devant tout coma, le premier examen biologique à réaliser au lit du patient est :",
      ["La glycémie capillaire", "La natrémie", "La gazométrie artérielle", "Le bilan hépatique", "La troponine"], "A",
      "Une hypoglycémie se corrige immédiatement et peut entraîner des lésions si elle n'est pas traitée."),
    qcm(COMA, "Sont des causes métaboliques de coma :",
      ["L'hypoglycémie", "L'hyponatrémie sévère", "L'encéphalopathie hépatique", "La migraine", "L'entorse de cheville"], "ABC",
      "Les comas métaboliques sont souvent réversibles s'ils sont corrigés à temps."),
    qcs(COMA, "Un score de Glasgow inférieur ou égal à 8 impose en règle :",
      ["La protection des voies aériennes (intubation)", "Un retour à domicile", "Une simple surveillance", "Une alimentation par voie orale", "Une ponction lombaire immédiate"], "A",
      "En dessous de 8, les réflexes de protection des voies aériennes sont menacés."),
    qroc(COMA, "Quelle vitamine faut-il administrer avant le glucose chez un patient alcoolique dans le coma ?", "La vitamine B1 (thiamine)",
      "Le glucose sans thiamine peut précipiter une encéphalopathie de Gayet-Wernicke."),
  ],
  cases: [
    {
      course: CHOC,
      exam: 1,
      statement:
        "Un homme de 30 ans est amené aux urgences après un accident de la voie publique. Il est pâle et agité ; PA 80/50 mmHg, FC 130/min, extrémités froides. L'abdomen est sensible avec une défense de l'hypochondre gauche.",
      questions: [
        caseQ("QCS", "Le type de choc le plus probable est :",
          ["Un choc hypovolémique hémorragique", "Un choc cardiogénique", "Un choc septique", "Un choc anaphylactique", "Un malaise vagal"], "A",
          "Traumatisme, pâleur, tachycardie et défense abdominale évoquent une hémorragie interne, par exemple splénique."),
        caseQ("QCM", "Les mesures immédiates comprennent :",
          ["Deux voies veineuses de gros calibre", "Un remplissage vasculaire", "Un groupage sanguin et la commande de culots globulaires",
            "Un diurétique de l'anse", "La dobutamine en première intention"], "ABC",
          "La priorité est de restaurer la volémie et de préparer la transfusion, en attendant l'hémostase."),
        caseQ("QCS", "Chez ce patient instable, l'examen d'imagerie à réaliser au lit est :",
          ["L'échographie FAST", "L'IRM abdominale", "La scintigraphie", "La coloscopie", "Le transit baryté"], "A",
          "La FAST recherche un épanchement péritonéal ou péricardique sans déplacer le patient."),
      ],
    },
  ],
};

export const QUESTIONS_RESIDANAT: SeedModuleContent[] = [urgences];
