export const TRADE_ROLES = [
  ["importer", "Importer"],
  ["exporter", "Exporter"],
  ["cha", "CHA/Custom Brokers"],
  ["distributor", "Distributor/Wholesaler"],
  ["manufacturer", "Manufacturer"],
  ["trader", "Trader/Export Merchant"],
  ["farmer", "Farmer"],
  ["student", "Student/Learner"],
];

const OLD = { wholesaler: "distributor" };

// Stored value for a saved role; empty when it is not one of the current categories.
export const roleValue = (r) => {
  const v = String(r || "").trim().toLowerCase();
  const k = OLD[v] || v;
  return TRADE_ROLES.some(([x]) => x === k) ? k : "";
};

export const roleLabel = (r) => (TRADE_ROLES.find(([v]) => v === roleValue(r)) || [])[1] || r || "";
