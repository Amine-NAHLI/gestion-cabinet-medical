export interface BiologicalTestItem {
  id: string;
  name: string;
  category: string;
  defaultInstructions?: string;
}

export interface RadiologicalTestItem {
  id: string;
  name: string;
  modality: string;
  target?: string;
  defaultIndication?: string;
}

export const STANDARD_BIOLOGICAL_TESTS: BiologicalTestItem[] = [
  // Bilans Sanguins Essentiels
  { id: "bilan_sanguin_complet", name: "Bilan sanguin complet (NFS + Plaquettes)", category: "Bilan Sanguin" },
  { id: "groupage_sanguin", name: "Groupage sanguin (ABO - Rhésus)", category: "Bilan Sanguin" },
  { id: "bilan_hepatique_complet", name: "Bilan hépatique complet (ASAT, ALAT, GGT, PAL, Bilirubine)", category: "Bilan Sanguin" },
  { id: "bilan_renal_complet", name: "Bilan rénal complet (Urée, Créatinine, DFG)", category: "Bilan Sanguin" },

  // Hématologie & Hémostase
  { id: "nfs", name: "NFS (Numération Formule Sanguine)", category: "Hématologie" },
  { id: "plaquettes", name: "Numération des Plaquettes", category: "Hématologie" },
  { id: "vs", name: "Vitesse de sédimentation (VS)", category: "Hématologie" },
  { id: "tp_inr", name: "TP / INR", category: "Hématologie", defaultInstructions: "Bilan d'hémostase" },
  { id: "tca", name: "TCA (Temps de Céphaline Activée)", category: "Hématologie" },
  { id: "ferritine", name: "Ferritinémie / Fer sérique", category: "Hématologie" },

  // Biochimie & Métabolisme
  { id: "glycemie_jeun", name: "Glycémie à jeun", category: "Biochimie", defaultInstructions: "À jeun strict 12h" },
  { id: "hba1c", name: "Hémoglobine glyquée (HbA1c)", category: "Biochimie" },
  { id: "creatinine", name: "Créatinine sérique + DFG / Clairance", category: "Biochimie" },
  { id: "uree", name: "Urée sanguine", category: "Biochimie" },
  { id: "ionogramme", name: "Ionogramme sanguin (Na+, K+, Cl-)", category: "Biochimie" },
  { id: "acide_urique", name: "Acide urique (Uricémie)", category: "Biochimie" },
  { id: "calcium", name: "Calcémie totale + Albuminémie", category: "Biochimie" },

  // Profil Lipidique
  { id: "bilan_lipidique", name: "Bilan lipidique complet (CT, HDL, LDL, TG)", category: "Lipides", defaultInstructions: "À jeun strict 12h" },
  { id: "cholesterol_total", name: "Cholestérol Total", category: "Lipides" },
  { id: "triglycerides", name: "Triglycérides", category: "Lipides" },

  // Bilan Hépatique
  { id: "transaminases", name: "Transaminases (ASAT / ALAT)", category: "Hépatique" },
  { id: "gamma_gt", name: "Gamma-GT", category: "Hépatique" },
  { id: "pal", name: "Phosphatases Alcalines (PAL)", category: "Hépatique" },
  { id: "bilirubine", name: "Bilirubine (Totale, Directe, Indirecte)", category: "Hépatique" },

  // Bilan Inflammatoire & Infectieux
  { id: "crp", name: "CRP (Protéine C-Réactive)", category: "Inflammation" },
  { id: "procalcitonine", name: "Procalcitonine", category: "Inflammation" },
  { id: "serologie_toxo_rub", name: "Sérologies Toxoplasmose & Rubéole", category: "Sérologie" },
  { id: "serologie_hepatites", name: "Sérologie Hépatites B et C", category: "Sérologie" },
  { id: "serologie_vih", name: "Sérologie VIH 1 et 2", category: "Sérologie" },

  // Bilan Hormonal & Thyroïdien
  { id: "tsh", name: "TSH ultra-sensible", category: "Endocrinologie" },
  { id: "ft4", name: "T4 libre (FT4)", category: "Endocrinologie" },
  { id: "beta_hcg", name: "Bêta-HCG plasmatique quantitative", category: "Endocrinologie" },
  { id: "vitamine_d", name: "25-OH Vitamine D", category: "Vitamines" },
  { id: "vitamine_b12", name: "Vitamine B12 & Folates", category: "Vitamines" },

  // Analyses Urinaires
  { id: "ecbu", name: "ECBU (Examen Cytobactériologique des Urines)", category: "Urinaire", defaultInstructions: "Recueil du matin, mi-jet" },
  { id: "proteinurie_24h", name: "Protéinurie des 24 heures", category: "Urinaire" },
  { id: "microalbuminurie", name: "Microalbuminurie sur échantillon", category: "Urinaire" },
];

export const STANDARD_RADIOLOGICAL_TESTS: RadiologicalTestItem[] = [
  // Échographie
  { id: "echo_abdo", name: "Échographie Abdominale", modality: "Échographie", defaultIndication: "À jeun depuis 6h" },
  { id: "echo_pelvienne", name: "Échographie Pelvienne", modality: "Échographie", defaultIndication: "Vessie pleine" },
  { id: "echo_abdo_pelvienne", name: "Échographie Abdomino-pelvienne", modality: "Échographie" },
  { id: "echo_renale", name: "Échographie Rénale et Vésicale", modality: "Échographie" },
  { id: "echo_thyroide", name: "Échographie Thyroïdienne et Cervicale", modality: "Échographie" },
  { id: "echo_mammaire", name: "Échographie Mammaire bilatérale", modality: "Échographie" },
  { id: "echo_parties_molles", name: "Échographie des Parties Molles", modality: "Échographie" },

  // Radiographie Conventionnelle
  { id: "rx_thorax_face", name: "Radiographie du Thorax (Face)", modality: "Radiographie" },
  { id: "rx_thorax_face_profil", name: "Radiographie du Thorax (Face + Profil)", modality: "Radiographie" },
  { id: "rx_rachis_cervical", name: "Radiographie du Rachis Cervical (F+P)", modality: "Radiographie" },
  { id: "rx_rachis_lombaire", name: "Radiographie du Rachis Lombaire (F+P)", modality: "Radiographie" },
  { id: "rx_bassin", name: "Radiographie du Bassin de face", modality: "Radiographie" },
  { id: "rx_genou", name: "Radiographie du Genou (F+P en charge)", modality: "Radiographie" },
  { id: "rx_cheville", name: "Radiographie de la Cheville (F+P)", modality: "Radiographie" },
  { id: "rx_asp", name: "Abdomen Sans Préparation (ASP)", modality: "Radiographie" },

  // Tomodensitométrie (Scanner / TDM)
  { id: "tdm_cerebral", name: "Scanner Cérébral (TDM)", modality: "Scanner (TDM)" },
  { id: "tdm_tap", name: "Scanner Thoraco-Abdomino-Pelvien (TAP)", modality: "Scanner (TDM)", defaultIndication: "Avec injection de produit de contraste" },
  { id: "tdm_thoracique", name: "Scanner Thoracique haute résolution", modality: "Scanner (TDM)" },
  { id: "tdm_rachis_lombaire", name: "Scanner du Rachis Lombaire", modality: "Scanner (TDM)" },
  { id: "tdm_sinus", name: "Scanner des Sinus de la face", modality: "Scanner (TDM)" },

  // IRM
  { id: "irm_cerebrale", name: "IRM Cérébrale", modality: "IRM" },
  { id: "irm_rachis_lombaire", name: "IRM du Rachis Lombaire", modality: "IRM" },
  { id: "irm_rachis_cervical", name: "IRM du Rachis Cervical", modality: "IRM" },
  { id: "irm_genou", name: "IRM du Genou", modality: "IRM" },
  { id: "irm_epaule", name: "IRM de l'Épaule", modality: "IRM" },
  { id: "irm_pelvienne", name: "IRM Pelvienne", modality: "IRM" },

  // Explorations Fonctionnelles & Cardiologiques
  { id: "ecg", name: "Électrocardiogramme (ECG 12 dérivations)", modality: "Exploration" },
  { id: "ett", name: "Échocardiographie Doppler Transthoracique (ETT)", modality: "Exploration" },
  { id: "doppler_mi", name: "Écho-Doppler Veineux des Membres Inférieurs", modality: "Exploration" },
  { id: "doppler_tsa", name: "Écho-Doppler des Troncs Supra-Aortiques (TSA)", modality: "Exploration" },
];
