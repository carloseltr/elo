import policy from "./privacy.json";

export type PolicySection = { title: string; paragraphs: string[] };
const labels: Record<string, string> = {
  RESPONSAVEL: "nome e CNPJ/CPF do responsável",
  CONTATO: "e-mail de suporte",
  PRESTADORES: "hospedagem e provedor de e-mail",
  RETENCAO_BACKUP: "prazo das cópias de segurança",
  POLITICA_MENORES: "regra para menores de idade",
};

/** Itens que impedem a publicação da política (e o build de produção dos apps). */
export function policyProblems(contact: string | null | undefined) {
  const values = policy.values as Record<string, string | null>;
  const missing = Object.keys(values)
    .filter((k) => !values[k])
    .map((k) => labels[k] || k);
  if (!contact) missing.push(labels.CONTATO);
  return [
    ...(policy.approved ? [] : ["texto ainda não aprovado pelo responsável"]),
    ...missing.map((m) => "falta definir: " + m),
  ];
}

export function renderPolicy(contact: string | null | undefined) {
  const values: Record<string, string | null> = {
    ...(policy.values as Record<string, string | null>),
    CONTATO: contact || null,
    VERSAO: policy.version,
  };
  const fill = (text: string) =>
    text.replace(
      /\{\{([A-Z_]+)\}\}/g,
      (_, key: string) => values[key] || `[a definir: ${labels[key] || key}]`,
    );
  return {
    title: policy.title,
    draft: policyProblems(contact).length > 0,
    sections: (policy.sections as PolicySection[]).map((s) => ({
      title: s.title,
      paragraphs: s.paragraphs.map(fill),
    })),
  };
}
