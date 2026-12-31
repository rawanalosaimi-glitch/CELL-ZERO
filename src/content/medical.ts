/**
 * What each mission is about in real medicine. Every patient is invented. General education only: not advice, and not a
 * treatment plan. Game levels are not cancer stages or grades. Sources are listed in docs/SCIENTIFIC_VALIDATION.md.
 */
export interface Briefing {
  cancer: string;
  patient: string;
  /** Stage or grade, only where the disease uses one. */
  stage: string;
  severity: string;
  about: string;
  symptoms: string;
  risks: string;
  spread: string;
  treatment: string;
  role: string;
  /** Healthy tissue the player is asked to protect. */
  protect: string;
  nova: string;
}
export const BRIEFINGS: Record<string, Briefing> = {
  skin: {
    cancer: 'Squamous cell carcinoma of the skin',
    patient: 'Patient 01, age 71, a retired gardener',
    stage: 'Early stage, on the forehead',
    severity: 'Usually curable when found early',
    about: 'A growth that starts in the flat cells at the surface of the skin.',
    symptoms: 'A scaly red patch, a sore that does not heal, or a raised growth that may bleed.',
    risks: 'Years of sun or tanning-bed light, fair skin, older age and a weakened immune system.',
    spread: 'Most stay in the skin. Some reach nearby lymph nodes.',
    treatment: 'Surgery is the most common treatment.',
    role: 'Radiation can be used when surgery is not suitable, or after it. Electron beams are one option, because they stop close to the surface.',
    protect: 'Healthy skin around the growth',
    nova: 'Photon beams pass through everything in a line. Fire where only violet is in the way.',
  },
  lung: {
    cancer: 'Non-small cell lung cancer',
    patient: 'Patient 02, age 66, a former bus driver',
    stage: 'Stage I, not suitable for an operation',
    severity: 'Serious. Early treatment matters',
    about: 'The most common group of lung cancers. This one is small and still in one place.',
    symptoms: 'A cough that does not go away, coughing blood, chest pain or shortness of breath. Early on there may be none.',
    risks: 'Smoking is the main one. Also second-hand smoke, radon and asbestos.',
    spread: 'To lymph nodes in the chest, then to places such as the brain, bones and liver.',
    treatment: 'Surgery, radiation, chemotherapy, targeted drugs and immunotherapy, depending on stage.',
    role: 'Precise, high-dose radiation in a few sessions is an established choice when an early tumor cannot be operated on. The tumor moves with every breath, so the team tracks that motion.',
    protect: 'Clusters of healthy lung cells',
    nova: 'The tunnel breathes. Watch the rhythm, then shoot.',
  },
  brain: {
    cancer: 'Glioblastoma',
    patient: 'Patient 03, age 58, a music teacher',
    stage: 'Grade 4. Brain tumors are graded, not staged',
    severity: 'Very serious',
    about: 'A fast-growing tumor that starts in the supporting cells of the brain.',
    symptoms: 'Headaches, seizures, and changes in memory, speech or personality.',
    risks: 'Usually no known cause. Earlier radiation to the head and some rare inherited conditions raise the risk.',
    spread: 'It grows into nearby brain tissue. It rarely leaves the brain and spine.',
    treatment: 'Surgery to remove as much as is safe, then radiation together with chemotherapy.',
    role: 'Radiation after surgery is part of standard care. Some regions, such as the brainstem and optic nerves, must be kept below strict limits.',
    protect: 'Healthy brain cells beside the tumor',
    nova: 'BRAGG slows down and stops. Put the peak on the target and little goes beyond it.',
  },
  liver: {
    cancer: 'Hepatocellular carcinoma',
    patient: 'Patient 04, age 62, a chef',
    stage: 'One tumor, with a scarred liver',
    severity: 'Serious. Liver function decides what is possible',
    about: 'The most common cancer that starts in the liver, often in a liver that is already damaged.',
    symptoms: 'Often none at first. Later, pain on the right side, weight loss, or yellow skin and eyes.',
    risks: 'Long-term hepatitis B or C, heavy alcohol use, fatty liver disease and cirrhosis.',
    spread: 'Within the liver and its blood vessels, then to the lungs, bones or lymph nodes.',
    treatment: 'Surgery, transplant, heat ablation, treatment through the blood vessels, or drugs.',
    role: 'Focused radiation, including proton therapy, can be used when surgery or ablation is not suitable. The rest of the liver must be spared.',
    protect: 'The healthy part of the liver',
    nova: 'Dark cores resist most beams. Heavy ions lose less of their effect there.',
  },
  bone: {
    cancer: 'Chordoma of the sacrum',
    patient: 'Patient 05, age 54, an architect',
    stage: 'One tumor, at the base of the spine',
    severity: 'Serious. Slow growing, but it often returns in the same place',
    about: 'A rare tumor that grows in the bones of the spine and the base of the skull.',
    symptoms: 'Lasting pain, numbness or weakness, depending on the nerves nearby.',
    risks: 'Mostly unknown. A few families carry an inherited risk.',
    spread: 'Mostly into nearby bone and tissue. It can spread later, for example to the lungs.',
    treatment: 'Surgery is the main treatment, often with radiation.',
    role: 'It needs a high dose next to sensitive nerves. Proton and carbon beams are used for it in specialized centers.',
    protect: 'Nerves and bone marrow',
    nova: 'Bone is dense, so a beam stops sooner. Your ship raises the energy to reach the same place.',
  },
  pancreas: {
    cancer: 'Pancreatic adenocarcinoma',
    patient: 'Patient S1, age 64, a ferry captain',
    stage: 'Borderline resectable: touching a nearby blood vessel',
    severity: 'Very serious',
    about: 'A tumor that starts in the ducts of the pancreas, deep in the belly, with the stomach and bowel close by.',
    symptoms: 'Often none early on. Later, yellow skin and eyes, belly or back pain and weight loss.',
    risks: 'Smoking, obesity, long-term diabetes, chronic pancreatitis and family history.',
    spread: 'To nearby vessels and lymph nodes, then often to the liver.',
    treatment: 'Surgery when it is possible, with chemotherapy before or after it.',
    role: 'Radiation is sometimes added to chemotherapy before an operation. It is not used for every patient, and the bowel beside the tumor limits the dose.',
    protect: 'Healthy pancreas, stomach and bowel',
    nova: 'Hit the same target together. Beams from two directions meet in the tumor and spare the way in.',
  },
  heart: {
    cancer: 'Thymoma, beside the heart',
    patient: 'Patient 06, age 49, a swimming coach',
    stage: 'Locally advanced, removed by surgery',
    severity: 'Serious, but often slow growing',
    about: 'A rare tumor of the thymus, a small organ in front of the heart. The heart is the healthy organ at risk.',
    symptoms: 'Often none. Sometimes chest pain, cough or muscle weakness.',
    risks: 'No clear cause is known. It is linked with some immune conditions, such as myasthenia gravis.',
    spread: 'Into nearby tissue and the lining of the lungs.',
    treatment: 'Surgery is the main treatment.',
    role: 'Radiation may follow surgery when the tumor had grown beyond the thymus. The aim is to keep the dose to the heart and lungs low.',
    protect: 'The heart itself',
    nova: 'Everything moves on the beat. Fire between beats.',
  },
  lymph: {
    cancer: 'Hodgkin lymphoma',
    patient: 'Patient 07, age 27, a student',
    stage: 'Stage II, in the neck and chest',
    severity: 'Often curable',
    about: 'A cancer of white blood cells in the lymphatic system.',
    symptoms: 'Painless swollen nodes, fever, heavy night sweats and weight loss.',
    risks: 'Past Epstein-Barr virus infection, family history and a weakened immune system.',
    spread: 'Usually from one group of lymph nodes to the next.',
    treatment: 'Chemotherapy is the main treatment, sometimes with radiation or immunotherapy.',
    role: 'After chemotherapy, a moderate dose may be given only to the nodes that were involved.',
    protect: 'Healthy nodes and vessels',
    nova: 'Many small targets, close together. A wide, short beam does this well.',
  },
  origin: {
    cancer: 'Cancer that has spread to several organs',
    patient: 'Patient 08, age 60. The rest of the file is sealed',
    stage: 'Stage IV',
    severity: 'Very serious',
    about: 'Cells that left the first tumor and started new ones elsewhere. CELL ZERO itself is fiction.',
    symptoms: 'They depend on the organs involved.',
    risks: 'They depend on where the cancer began.',
    spread: 'Through the blood and the lymphatic system.',
    treatment: 'Treatment that reaches the whole body: chemotherapy, hormone therapy, targeted drugs or immunotherapy.',
    role: 'Radiation is often used to relieve symptoms such as bone pain. In some patients with only a few tumors it may be aimed at each of them.',
    protect: 'Everything that is still healthy',
    nova: 'You will need everything you have learned.',
  },
};

export interface Entry {
  title: string;
  /** Real physics or medicine. */
  real: string;
  /** What the game does with it. */
  game: string;
}
export const CODEX: readonly Entry[] = [
  {
    title: 'Photon beams',
    real: 'High-energy X-rays. The dose rises just under the skin, then falls slowly with depth. Some always comes out the far side.',
    game: 'HELIOS hits everything in line, and weakens with depth.',
  },
  {
    title: 'Electron beams',
    real: 'They give a high dose near the surface, then the dose falls quickly and ends within a few centimeters.',
    game: 'ARC is wide and strong up close, and does nothing far away.',
  },
  {
    title: 'Proton beams',
    real: 'They release most of their energy near the end of their path: the Bragg peak. Very little goes beyond. One peak is narrow, so a real tumor needs many of them side by side.',
    game: 'BRAGG passes gently and bursts at the target. You can move the peak by hand.',
  },
  {
    title: 'Carbon ions',
    real: 'A sharper peak and more damage per unit of dose there. The nucleus can break up, which leaves a small tail of dose behind the peak.',
    game: 'HADRON is slow, heavy and the best against dark cores. Its tail is in the calculation too.',
  },
  {
    title: 'LET and RBE',
    real: 'LET is the energy a particle leaves per unit of path. RBE compares its biological effect with photons at the same dose. For protons, 1.1 is commonly used. For carbon it changes with depth and tissue.',
    game: 'Both belong to the particle. No upgrade changes them.',
  },
  {
    title: 'Range uncertainty',
    real: 'Nobody knows exactly where a particle stops inside a body. Teams add a safety margin, usually a few millimeters.',
    game: 'Dose Vision marks the end of the range as a band, not a line.',
  },
  {
    title: 'Low-oxygen tumors',
    real: 'Cells short of oxygen are harder to kill with radiation. The effect is smaller for carbon ions than for photons.',
    game: 'Dark ones resist every beam. HADRON loses the least.',
  },
  {
    title: 'Fractions',
    real: 'Treatment is usually split into many small sessions, so that healthy cells have time to repair.',
    game: 'Healthy cells slowly recover if you stop hitting them.',
  },
  {
    title: 'Organs at risk',
    real: 'Healthy organs near the target have dose limits. A plan has to respect them, even if the tumor then gets less.',
    game: 'Gold cells. Lose too many and the mission fails, whatever the tumor looks like.',
  },
  {
    title: 'Moving targets',
    real: 'Tumors in the lung or liver move with breathing. Teams measure that motion, track it, or treat only in part of the breath.',
    game: 'The Lung breathes and pushes your ship. Focus slows time so you can follow.',
  },
  {
    title: 'What is invented',
    real: 'Radiotherapy machines stand outside the body. Nobody shrinks, and there are no tumor monsters.',
    game: 'Ships, bosses, Overcharge, Radiation Power Score and credits are fiction. RPS is not a dose and has no unit.',
  },
];
