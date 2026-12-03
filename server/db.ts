import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { lookupCatalogItem } from "./library/catalog";
export function openDb(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  if (
    !db
      .prepare("PRAGMA table_info(prayers)")
      .all()
      .some((column) => column.name === "moderated_at")
  )
    db.exec("ALTER TABLE prayers ADD COLUMN moderated_at TEXT");
  migrate(db);
  return db;
}
export type DB = ReturnType<typeof openDb>;
/** Migrações idempotentes controladas por PRAGMA user_version. */
function migrate(db: DatabaseSync) {
  const version = Number(
    (db.prepare("PRAGMA user_version").get() as { user_version: number })
      .user_version,
  );
  if (version < 1) {
    db.exec("BEGIN");
    try {
      // Sessões passam a ser guardadas como hash: as antigas (texto puro) deixam de valer.
      db.exec("DELETE FROM auth_sessions");
      const columns = db.prepare("PRAGMA table_info(users)").all();
      if (!columns.some((c) => c.name === "email"))
        db.exec("ALTER TABLE users ADD COLUMN email TEXT");
      if (!columns.some((c) => c.name === "created_at"))
        db.exec("ALTER TABLE users ADD COLUMN created_at TEXT");
      db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email)");
      db.exec("PRAGMA user_version=1");
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  if (version < 2) {
    db.exec("BEGIN");
    try {
      // Conta comercial da igreja. Igrejas existentes continuam ativas e fora do diretório.
      const columns = db.prepare("PRAGMA table_info(churches)").all();
      const add = (name: string, sql: string) => {
        if (!columns.some((c) => c.name === name))
          db.exec("ALTER TABLE churches ADD COLUMN " + sql);
      };
      add("status", "status TEXT NOT NULL DEFAULT 'active'");
      add("trial_ends_at", "trial_ends_at INTEGER");
      add("plan", "plan TEXT");
      add("listed", "listed INTEGER NOT NULL DEFAULT 0");
      add("created_by", "created_by TEXT");
      add("created_at", "created_at TEXT");
      db.exec("PRAGMA user_version=2");
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  if (version < 3) {
    db.exec("BEGIN");
    try {
      // Cobrança (Stripe) e interessados captados pelo site.
      const columns = db.prepare("PRAGMA table_info(churches)").all();
      for (const name of ["stripe_customer_id", "stripe_subscription_id"])
        if (!columns.some((c) => c.name === name))
          db.exec(`ALTER TABLE churches ADD COLUMN ${name} TEXT`);
      db.exec(
        "CREATE TABLE IF NOT EXISTS billing_events (id TEXT PRIMARY KEY, type TEXT NOT NULL, received_at TEXT NOT NULL)",
      );
      db.exec(
        "CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, church TEXT NOT NULL, city TEXT NOT NULL, size TEXT, message TEXT, created_at TEXT NOT NULL, handled INTEGER NOT NULL DEFAULT 0)",
      );
      db.exec("PRAGMA user_version=3");
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}
export function seedDb(db: DB) {
  // Igrejas fictícias da demonstração aparecem no diretório.
  const listDemo = () =>
    db
      .prepare(
        "UPDATE churches SET listed=1,status='active' WHERE id IN ('esperanca','caminho')",
      )
      .run();
  if (db.prepare("SELECT id FROM churches LIMIT 1").get()) {
    listDemo();
    return;
  }
  const churches = [
    {
      id: "esperanca",
      name: "Comunidade Esperança",
      city: "São Paulo, SP",
      description: "Um lugar para pertencer. Uma fé para viver.",
      initials: "CE",
    },
    {
      id: "caminho",
      name: "Igreja do Caminho",
      city: "Campinas, SP",
      description: "Juntos no caminho da fé.",
      initials: "IC",
    },
  ];
  for (const c of churches)
    db.prepare("INSERT INTO churches (id,data) VALUES (?,?)").run(
      c.id,
      JSON.stringify(c),
    );
  for (const [id, name] of [
    ["admin", "Pr. André Lima"],
    ["operator", "Marina Costa"],
    ["member", "Lucas Oliveira"],
    ["guest", "Visitante de exemplo"],
    ["other", "Ana Ribeiro"],
    ["leader", "Rafael Santos"],
  ])
    db.prepare("INSERT INTO users (id,display_name) VALUES (?,?)").run(
      id,
      name,
    );
  for (const [id, church, roles, prayer] of [
    ["admin", "esperanca", ["admin", "operator", "editor", "member"], 1],
    ["operator", "esperanca", ["operator", "member"], 0],
    ["member", "esperanca", ["member"], 0],
    ["leader", "esperanca", ["group_leader", "member"], 0],
    ["other", "caminho", ["admin", "member"], 1],
  ] as [string, string, string[], number][])
    db.prepare("INSERT INTO memberships VALUES (?,?,?,?,?)").run(
      id,
      church,
      "approved",
      JSON.stringify(roles),
      prayer,
    );
  db.prepare("INSERT INTO worship VALUES (?,?,?,?,?,?,?,?)").run(
    "culto-esperanca",
    "esperanca",
    "ELO123",
    "Culto de celebração",
    "live",
    0,
    "admin",
    JSON.stringify(lookupCatalogItem("joao-15-5")),
  );
  const content = [
    {
      id: "estudo-permanecer",
      kind: "studies",
      title: "O que significa permanecer em Jesus?",
      category: "Estudo bíblico",
      reference: "João 15:1–8",
      body: "Jesus usa a imagem da videira e dos ramos para falar de uma vida ligada a ele. O ramo não produz fruto sozinho: precisa permanecer unido à videira.\n\nPermanecer envolve ouvir a Palavra, cultivar a oração e praticar o amor nas relações diárias. Isso não é uma competição por desempenho espiritual, mas um convite à dependência e à constância.\n\nLeia João 15:1–8 na sua Bíblia. Observe quem é a videira, quem são os ramos e qual é o papel do Pai. Depois, anote: que hábito pode ajudar você a cultivar essa relação nesta semana?\n\nConverse com a liderança da sua igreja sobre dúvidas de interpretação. Este comentário original de demonstração não substitui o texto bíblico.",
      author: "Equipe editorial · exemplo",
      status: "published",
    },
    {
      id: "devocional-presenca",
      kind: "studies",
      title: "Comece o dia com presença",
      category: "Devocional",
      reference: "Salmos 46:10",
      body: "Antes de iniciar suas tarefas, reserve alguns minutos para silenciar e orar. Leia Salmos 46 na sua Bíblia e observe como o texto descreve Deus como refúgio.\n\nReflita: o que tem ocupado seus pensamentos? Apresente a Deus uma preocupação e escolha uma atitude concreta de confiança para hoje.\n\nOração sugerida: Senhor, ajuda-me a reconhecer tua presença e a agir com sabedoria e amor. Amém.\n\nReflexão original criada para a demonstração.",
      author: "Equipe editorial · exemplo",
      status: "published",
    },
    {
      id: "plano-recomecar",
      kind: "plans",
      title: "Uma fé para todos os dias",
      category: "Plano de leitura",
      body: "Três encontros com a Palavra para levar a fé à vida cotidiana.",
      author: "Equipe editorial · exemplo",
      status: "published",
      days: [
        {
          title: "Permanecer",
          reference: "João 15:1–8",
          body: "Leia a passagem na sua Bíblia. Qual imagem Jesus usa para explicar a relação com os discípulos? Reserve um momento de oração e escreva uma prática que deseja cultivar.",
        },
        {
          title: "Confiar",
          reference: "Salmos 46",
          body: "Leia o salmo. Observe as imagens de proteção e presença. Apresente uma preocupação em oração e procure uma atitude de cuidado com alguém.",
        },
        {
          title: "Praticar",
          reference: "Tiago 1:19–27",
          body: "Leia a passagem e reflita sobre ouvir e praticar. Escolha uma ação concreta de serviço para hoje e converse sobre o aprendizado com seu grupo.",
        },
      ],
    },
    {
      id: "aviso-acolhimento",
      kind: "announcements",
      title: "Há um lugar para você aqui",
      body: "Procure a equipe de acolhimento depois do culto para conhecer nossos grupos e caminhar com a comunidade.",
      category: "Comunidade",
      author: "Secretaria · exemplo",
      status: "published",
    },
    {
      id: "evento-encontro",
      kind: "events",
      title: "Encontro de jovens",
      body: "Uma noite de conversa, louvor e conexão. Traga um amigo e venha fazer parte.",
      date: "2026-11-28",
      time: "19:30",
      location: "Salão da comunidade",
      category: "Jovens",
      author: "Equipe de jovens · exemplo",
      status: "published",
    },
    {
      id: "evento-estudo",
      kind: "events",
      title: "Bíblia à mesa",
      body: "Um encontro para ler, perguntar e aprender juntos. Aberto a quem está começando e a quem já caminha há anos.",
      date: "2026-12-02",
      time: "20:00",
      location: "Sala de encontros",
      category: "Estudo",
      author: "Equipe de ensino · exemplo",
      status: "published",
    },
    {
      id: "grupo-juntos",
      kind: "groups",
      title: "Juntos no caminho",
      body: "Um grupo pequeno para compartilhar a semana e aprender com a Palavra.",
      date: "2026-11-25",
      time: "20:00",
      location: "Sala de encontros",
      leaderId: "leader",
      category: "Adultos",
      author: "Comunidade Esperança",
      status: "published",
    },
    {
      id: "ministerio-acolher",
      kind: "ministries",
      title: "Acolhimento",
      body: "Receber, ouvir e ajudar cada pessoa a encontrar seu lugar.",
      members: ["leader"],
      author: "Comunidade Esperança",
      status: "published",
    },
    {
      id: "equipe-midia",
      kind: "teams",
      title: "Mídia e culto",
      body: "Equipe responsável pelo acompanhamento do culto.",
      members: ["operator"],
      author: "Comunidade Esperança",
      status: "published",
    },
  ];
  for (const c of content)
    db.prepare("INSERT INTO content VALUES (?,?,?,?)").run(
      c.id,
      "esperanca",
      c.kind,
      JSON.stringify({
        ...c,
        churchId: "esperanca",
        createdAt: new Date().toISOString(),
      }),
    );
  listDemo();
}
