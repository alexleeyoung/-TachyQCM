import { caseQ, qcm, qcs, qroc, type SeedModuleContent } from "./types";

// ============================================================
// 5ème année: Pédiatrie
// ============================================================
const BRONCHIO = "Bronchiolite";
const DIARRH = "Diarrhée aiguë du nourrisson";
const DESHY = "Déshydratation";
const VACC = "Vaccination";

const pediatrie: SeedModuleContent = {
  module: "Pédiatrie",
  questions: [
    qcs(BRONCHIO, "Le virus le plus souvent responsable de la bronchiolite aiguë du nourrisson est :",
      ["Le virus respiratoire syncytial (VRS)", "Le virus de la grippe", "L'adénovirus", "Le rotavirus", "Le virus d'Epstein-Barr"], "A",
      "Le VRS est en cause dans la majorité des bronchiolites, lors d'épidémies hivernales."),
    qcm(BRONCHIO, "Sont des signes de gravité d'une bronchiolite :",
      ["Un âge inférieur à 6 semaines", "Des prises alimentaires inférieures à 50 % des apports habituels", "Des apnées",
        "Une SpO2 inférieure à 92 %", "Une rhinite isolée"], "ABCD",
      "Ces signes imposent une hospitalisation ; la rhinite isolée est banale."),
    qcs(BRONCHIO, "Le traitement de la bronchiolite non compliquée repose sur :",
      ["La désobstruction rhinopharyngée et le fractionnement de l'alimentation", "Les antibiotiques systématiques", "Les corticoïdes systématiques",
        "Les bronchodilatateurs systématiques", "Les antitussifs"], "A",
      "Le traitement est symptomatique ; antibiotiques, corticoïdes et bronchodilatateurs ne sont pas recommandés en routine."),
    qcm(BRONCHIO, "La bronchiolite aiguë :",
      ["Touche le nourrisson de moins de 2 ans", "Survient par épidémies hivernales", "Se transmet par les gouttelettes et les mains",
        "Est d'origine bactérienne", "Impose une radiographie thoracique systématique"], "ABC",
      "La bronchiolite est virale ; la radiographie n'est pas systématique dans les formes simples."),
    qroc(BRONCHIO, "Quel geste simple d'hygiène limite le plus la transmission de la bronchiolite ?", "Le lavage des mains",
      "Le virus survit sur les mains et les objets : le lavage des mains est la première mesure de prévention."),

    qcs(DIARRH, "La cause la plus fréquente de diarrhée aiguë du nourrisson est :",
      ["Virale (rotavirus)", "Bactérienne", "Parasitaire", "Allergique", "Médicamenteuse"], "A",
      "Les diarrhées aiguës du nourrisson sont surtout virales, le rotavirus en tête."),
    qcs(DIARRH, "Le traitement de base de la diarrhée aiguë du nourrisson est :",
      ["La solution de réhydratation orale (SRO)", "Les antibiotiques", "Le lopéramide", "Une diète hydrique prolongée", "L'arrêt définitif du lait"], "A",
      "La SRO prévient et corrige la déshydratation, principal danger de la diarrhée aiguë."),
    qcm(DIARRH, "En cas de diarrhée aiguë chez le nourrisson, il faut :",
      ["Poursuivre l'allaitement maternel", "Reprendre l'alimentation précocement", "Proposer de la SRO après chaque selle liquide",
        "Arrêter l'allaitement maternel", "Donner du lopéramide"], "ABC",
      "Le lopéramide est contre-indiqué chez le nourrisson, et l'allaitement ne doit pas être interrompu."),
    qcm(DIARRH, "Sont évocateurs d'une diarrhée bactérienne invasive :",
      ["Une fièvre élevée", "Des selles glairo-sanglantes", "Des douleurs abdominales", "Des selles aqueuses sans fièvre", "L'absence de signes généraux"], "ABC",
      "Les diarrhées invasives (Shigella, Salmonella, Campylobacter) donnent fièvre et selles glairo-sanglantes."),
    qroc(DIARRH, "Quel vaccin oral protège contre la principale cause de gastro-entérite virale du nourrisson ?", "Le vaccin contre le rotavirus",
      "Le vaccin anti-rotavirus réduit fortement les formes graves et les hospitalisations."),

    qcm(DESHY, "Sont des signes de déshydratation extracellulaire :",
      ["Un pli cutané persistant", "Des yeux creux", "Une fontanelle déprimée", "Une tachycardie", "Une fontanelle bombée"], "ABCD",
      "Une fontanelle bombée évoque plutôt une hypertension intracrânienne."),
    qcs(DESHY, "Chez le nourrisson, une perte de poids supérieure à 10 % définit une déshydratation :", ["Sévère", "Minime", "Modérée", "Absente", "Chronique"], "A",
      "Moins de 5 % : légère ; 5 à 10 % : modérée ; plus de 10 % : sévère."),
    qcs(DESHY, "Devant une déshydratation sévère avec signes de choc, le traitement initial est :",
      ["Un remplissage vasculaire par sérum salé isotonique (NaCl 0,9 %)", "La SRO au biberon", "De l'eau pure à volonté", "Un antidiarrhéique", "Du sérum glucosé à 5 % seul"], "A",
      "Le choc impose un remplissage rapide par voie veineuse ou intra-osseuse."),
    qcm(DESHY, "Sont des signes de déshydratation intracellulaire :",
      ["Une soif intense", "Une sécheresse des muqueuses", "Une fièvre", "Une hypernatrémie", "Une hyponatrémie"], "ABCD",
      "La déshydratation intracellulaire est liée à une hyperosmolarité, le plus souvent une hypernatrémie."),
    qroc(DESHY, "Comment calcule-t-on le pourcentage de déshydratation ?",
      "(Poids antérieur − poids actuel) / poids antérieur × 100",
      "La perte de poids est le meilleur indicateur de la sévérité de la déshydratation."),

    qcs(VACC, "Le BCG protège principalement contre :",
      ["Les formes graves de tuberculose de l'enfant", "La rougeole", "La poliomyélite", "La diphtérie", "La coqueluche"], "A",
      "Le BCG prévient surtout la méningite tuberculeuse et la miliaire du jeune enfant."),
    qcm(VACC, "Sont des vaccins vivants atténués :",
      ["Le vaccin ROR", "Le BCG", "Le vaccin polio oral", "Le vaccin antitétanique", "Le vaccin contre l'hépatite B"], "ABC",
      "Le vaccin antitétanique est une anatoxine et le vaccin contre l'hépatite B une protéine recombinante."),
    qcs(VACC, "Le vaccin ROR protège contre :",
      ["La rougeole, les oreillons et la rubéole", "La rage, les oreillons et la rubéole", "La rougeole, l'otite et la rhinite",
        "La rubéole, l'oreillon et la rickettsiose", "La rotavirose, les oreillons et la rougeole"], "A",
      "ROR : rougeole, oreillons, rubéole."),
    qcm(VACC, "Sont des contre-indications des vaccins vivants :",
      ["Une immunodépression sévère", "La grossesse", "Un rhume banal", "L'allaitement maternel du nourrisson vacciné", "Un antécédent de prématurité"], "AB",
      "Un rhume banal, l'allaitement ou la prématurité ne contre-indiquent pas la vaccination."),
    qroc(VACC, "Sur quoi repose le vaccin contre le tétanos ?", "L'anatoxine tétanique (toxine inactivée)",
      "L'anatoxine induit des anticorps neutralisant la toxine ; des rappels sont nécessaires tout au long de la vie."),
  ],
  cases: [
    {
      course: DESHY,
      exam: 1,
      statement:
        "Un nourrisson de 9 mois, qui pesait 9 kg il y a une semaine, présente depuis 48 heures une diarrhée liquide abondante et des vomissements. Il pèse aujourd'hui 8,1 kg. Il est somnolent, les yeux sont creux, le pli cutané persiste, les extrémités sont froides avec un temps de recoloration cutanée de 4 secondes.",
      questions: [
        caseQ("QCS", "Le pourcentage de déshydratation est de :", ["10 %", "5 %", "15 %", "20 %", "1 %"], "A",
          "(9 − 8,1) / 9 × 100 = 10 %."),
        caseQ("QCS", "La conduite à tenir immédiate est :",
          ["Un remplissage vasculaire par sérum salé isotonique (voie IV ou intra-osseuse)", "La SRO à domicile", "Un antibiotique oral",
            "Une surveillance simple", "Le lopéramide"], "A",
          "La somnolence, les extrémités froides et le temps de recoloration allongé sont des signes de choc."),
        caseQ("QCM", "Les examens biologiques utiles sont :",
          ["L'ionogramme sanguin", "L'urée et la créatinine", "La glycémie", "Une coproculture systématique dans toute diarrhée", "Un scanner abdominal"], "ABC",
          "Ils recherchent une dysnatrémie, une insuffisance rénale fonctionnelle et une hypoglycémie."),
      ],
    },
  ],
};

// ============================================================
// 5ème année: Gynéco-obstétrique
// ============================================================
const GROSS = "Grossesse normale";
const PREE = "Pré-éclampsie";
const HPP = "Hémorragies du post-partum";

const gyneco: SeedModuleContent = {
  module: "Gynéco-obstétrique",
  questions: [
    qcs(GROSS, "La durée moyenne d'une grossesse est de :",
      ["40 à 41 semaines d'aménorrhée", "36 semaines d'aménorrhée", "32 semaines d'aménorrhée", "45 semaines d'aménorrhée", "44 semaines d'aménorrhée"], "A",
      "Le terme se calcule en semaines d'aménorrhée à partir de la date des dernières règles."),
    qcm(GROSS, "Sont des signes sympathiques de grossesse :",
      ["Les nausées", "Une tension mammaire", "Une pollakiurie", "Des métrorragies abondantes", "Une fièvre"], "ABC",
      "Des métrorragies abondantes ou une fièvre sont des signes anormaux qui doivent faire consulter."),
    qcs(GROSS, "Le dosage qui permet le diagnostic biologique de grossesse est celui :",
      ["Des β-hCG", "De la FSH", "De la TSH", "De la prolactine", "De la progestérone"], "A",
      "L'hCG est sécrétée par le trophoblaste ; son dosage plasmatique est très sensible."),
    qcm(GROSS, "Pendant la grossesse, sont recommandés :",
      ["L'acide folique en période périconceptionnelle", "Le fer en cas d'anémie", "La vitamine A à forte dose", "L'isotrétinoïne", "Une consommation modérée d'alcool"], "AB",
      "La vitamine A à forte dose et l'isotrétinoïne sont tératogènes ; l'alcool est à proscrire."),
    qcs(GROSS, "La première échographie de dépistage est réalisée entre :",
      ["11 et 13 SA + 6 jours", "4 et 6 SA", "20 et 22 SA", "30 et 32 SA", "38 et 40 SA"], "A",
      "Elle date la grossesse, précise le nombre d'embryons et mesure la clarté nucale."),
    qroc(GROSS, "À partir de quelle date compte-t-on les semaines d'aménorrhée ?", "La date des dernières règles (DDR)",
      "Les semaines d'aménorrhée se comptent à partir du premier jour des dernières règles.",
      { exam: 0, deleted: true }),

    qcm(PREE, "La pré-éclampsie est définie par :",
      ["Une HTA ≥ 140/90 mmHg apparue après 20 SA", "Une protéinurie ≥ 0,3 g/24 h", "Une survenue avant 12 SA", "Une hypotension artérielle", "Une glycosurie isolée"], "AB",
      "La pré-éclampsie associe une HTA gravidique et une protéinurie significative après 20 SA."),
    qcm(PREE, "Les complications de la pré-éclampsie comprennent :",
      ["L'éclampsie", "Le HELLP syndrome", "L'hématome rétroplacentaire", "Le retard de croissance intra-utérin", "La macrosomie fœtale"], "ABCD",
      "L'insuffisance placentaire de la pré-éclampsie entraîne un retard de croissance, pas une macrosomie."),
    qcs(PREE, "Le traitement préventif de la crise d'éclampsie est :",
      ["Le sulfate de magnésium", "Le furosémide", "L'aspirine à forte dose", "Les IEC", "Le paracétamol"], "A",
      "Le sulfate de magnésium prévient et traite les convulsions de l'éclampsie, sous surveillance des réflexes et de la diurèse."),
    qcs(PREE, "Le seul traitement curatif de la pré-éclampsie est :",
      ["L'arrêt de la grossesse (naissance et délivrance)", "Les antihypertenseurs", "Le repos strict", "Le régime sans sel", "Les diurétiques"], "A",
      "Les antihypertenseurs préviennent les complications maternelles mais ne guérissent pas la maladie."),
    qcm(PREE, "Sont des signes de gravité d'une pré-éclampsie :",
      ["Des céphalées intenses", "Des troubles visuels", "Une barre épigastrique", "Une PA systolique ≥ 160 mmHg", "Des œdèmes isolés des chevilles"], "ABCD",
      "Les œdèmes déclives isolés sont fréquents au cours d'une grossesse normale."),
    qroc(PREE, "Quel syndrome associe hémolyse, cytolyse hépatique et thrombopénie ?", "Le HELLP syndrome",
      "HELLP : Hemolysis, Elevated Liver enzymes, Low Platelets.",
      { draft: true }),

    qcs(HPP, "L'hémorragie du post-partum est définie par une perte sanguine, dans les 24 heures suivant l'accouchement, d'au moins :",
      ["500 mL", "100 mL", "200 mL", "50 mL", "3000 mL"], "A",
      "Au-delà de 1000 mL, on parle d'hémorragie du post-partum sévère."),
    qcs(HPP, "La cause la plus fréquente d'hémorragie du post-partum est :",
      ["L'atonie utérine", "La rupture utérine", "L'inversion utérine", "Une coagulopathie congénitale", "Le placenta accreta"], "A",
      "L'atonie utérine est en cause dans la grande majorité des hémorragies du post-partum."),
    qcm(HPP, "Sont des facteurs de risque d'atonie utérine :",
      ["La grossesse multiple", "La macrosomie", "L'hydramnios", "Le travail prolongé", "Le petit poids de naissance"], "ABCD",
      "La surdistension utérine et l'épuisement du muscle utérin favorisent l'atonie."),
    qcs(HPP, "L'utérotonique de première intention dans l'hémorragie du post-partum est :",
      ["L'ocytocine", "Le sulfate de magnésium", "La nifédipine", "Le salbutamol", "La progestérone"], "A",
      "L'ocytocine renforce la contraction utérine ; la nifédipine et le salbutamol sont au contraire tocolytiques."),
    qcm(HPP, "La prise en charge initiale d'une hémorragie du post-partum comprend :",
      ["L'appel de l'équipe (obstétricien, anesthésiste)", "Une voie veineuse de bon calibre", "La délivrance artificielle ou la révision utérine",
        "Le massage utérin", "Une attente d'une heure avant d'agir"], "ABCD",
      "La prise en charge est une course contre la montre, menée en équipe."),
    qroc(HPP, "Quel antifibrinolytique est recommandé précocement dans l'hémorragie du post-partum ?", "L'acide tranexamique",
      "Administré précocement, l'acide tranexamique réduit la mortalité par hémorragie du post-partum."),
  ],
  cases: [
    {
      course: PREE,
      exam: 2,
      statement:
        "Une primigeste de 24 ans, à 34 SA, consulte pour des céphalées intenses et des phosphènes. PA 170/110 mmHg, protéinurie à la bandelette à 2 croix, réflexes ostéotendineux vifs et diffusés.",
      questions: [
        caseQ("QCS", "Le diagnostic le plus probable est :",
          ["Une pré-éclampsie sévère", "Une HTA gravidique simple", "Une migraine", "Un diabète gestationnel", "Une infection urinaire"], "A",
          "HTA ≥ 160/110 mmHg avec protéinurie et signes neurologiques : pré-éclampsie sévère."),
        caseQ("QCM", "La prise en charge comprend :",
          ["Une hospitalisation", "Un antihypertenseur par voie IV (nicardipine ou labétalol)", "Du sulfate de magnésium", "Un IEC par voie orale", "Un retour à domicile avec contrôle dans un mois"], "ABC",
          "Les IEC sont contre-indiqués pendant la grossesse."),
        caseQ("QCS", "La complication neurologique redoutée est :",
          ["L'éclampsie", "La sclérose en plaques", "La maladie de Parkinson", "La myasthénie", "Le syndrome du canal carpien"], "A",
          "Céphalées, phosphènes et réflexes vifs annoncent une crise d'éclampsie."),
      ],
    },
  ],
};

export const QUESTIONS_5A: SeedModuleContent[] = [pediatrie, gyneco];
