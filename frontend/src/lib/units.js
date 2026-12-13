export const UNITS = [
  ["unit", "Unit / Piece"], ["kg", "Kilogram (KG)"], ["mt", "Metric Ton (MT)"], ["ton", "Ton"],
  ["lb", "Pound (LB)"], ["qtl", "Quintal (100 KG)"], ["ltr", "Litre"], ["cbm", "Cubic Meter (CBM)"],
  ["dozen", "Dozen"], ["carton", "Carton"], ["box", "Box"], ["bag", "Bag / Sack"], ["pallet", "Pallet"],
  ["fcl20", "Container 20ft (FCL)"], ["fcl40", "Container 40ft (FCL)"],
];
export const unitLabel = (v) => (UNITS.find(([k]) => k === v) || [v, v])[1];
