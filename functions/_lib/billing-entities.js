// Our own legal entities that can appear as "Bill to" on a partner's invoice.
// Picked by the partner's `organization` tag (set by admin): ShuttleDirect
// partners are billed to ShuttleDirect's legal entity, Mozio partners show
// only the name "Mozio" (no address / tax id yet), everyone else falls back
// to the platform itself.
export const ENTITIES = {
  ShuttleDirect: {
    key: "ShuttleDirect",
    name: "ShuttleDirect",
    brand: "#c0392b",
    legal: "Viajes Alameda, S.A.",
    lines: ["Eusebi Sempere, 13, Local 1", "03003 Alicante, Spain", "VAT / NIF: A03078318"],
  },
  Mozio: {
    key: "Mozio",
    name: "Mozio",
    brand: "#1c4ed8",
    legal: "Mozio",
    lines: [],
  },
  PartnerRelay: {
    key: "PartnerRelay",
    name: "PartnerRelay",
    brand: "#1a6fd1",
    legal: "PartnerRelay",
    lines: [],
  },
};

// organization wins; billing_company (older invoices / admin field) is the fallback.
export function entityKeyFor(partner) {
  const org = partner && partner.organization;
  if (org && ENTITIES[org]) return org;
  const bc = partner && partner.billing_company;
  if (bc && ENTITIES[bc]) return bc;
  return "PartnerRelay";
}

export function entityByKey(key) {
  return ENTITIES[key] || ENTITIES.PartnerRelay;
}
