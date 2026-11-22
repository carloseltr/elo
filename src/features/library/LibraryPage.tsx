import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, BookOpen, Music2 } from "lucide-react";
import { useData, api } from "../../shared/api";
import type { WorshipItem } from "../../shared/contracts";
import { useSession } from "../../app/SessionProvider";
import { Reader } from "./Reader";
import { PageTitle, LoadState, Empty } from "../../components/UI";
export function LibraryPage() {
  const { worshipCode } = useSession();
  const [params] = useSearchParams(),
    [query, setQuery] = useState(params.get("q") || ""),
    [filter, setFilter] = useState<"scripture" | "hymn">(
      (params.get("q") || "").toLowerCase().startsWith("harpa")
        ? "hymn"
        : "scripture",
    ),
    [selected, setSelected] = useState<WorshipItem | null>(null);
  const items = useData<WorshipItem[]>(
    "/library/search?q=" +
      encodeURIComponent(query || (filter === "hymn" ? "harpa" : "joao 15")),
    [],
  );
  useEffect(() => {
    if (params.get("item"))
      api<WorshipItem>("/library/items/" + params.get("item"))
        .then((item) => {
          setSelected(item);
          setFilter(item.kind);
        })
        .catch(() => setSelected(null));
  }, [params]);
  useEffect(() => {
    if (!params.get("item") && params.get("q")) {
      const exact = items.data.find(
        (item) => item.reference === params.get("q"),
      );
      if (exact) {
        setSelected(exact);
        setFilter(exact.kind);
      }
    }
  }, [items.data, params]);
  return (
    <>
      <PageTitle
        title="A Palavra, perto de você."
        description="Leia com calma. Guarde o que toca o coração."
        action={
          (params.get("from") || worshipCode) && (
            <Link
              className="btn secondary"
              to={"/culto/" + (params.get("from") || worshipCode)}
            >
              Voltar ao culto ao vivo
            </Link>
          )
        }
      />
      <div className="library-layout">
        <aside className="library-browser">
          <div className="segmented">
            <button
              className={filter === "scripture" ? "active" : ""}
              onClick={() => {
                setFilter("scripture");
                setQuery("");
              }}
            >
              <BookOpen size={17} />
              Bíblia
            </button>
            <button
              className={filter === "hymn" ? "active" : ""}
              onClick={() => {
                setFilter("hymn");
                setQuery("");
              }}
            >
              <Music2 size={17} />
              Harpa
            </button>
          </div>
          <label className="search-field">
            <Search size={18} />
            <input
              aria-label="Buscar passagem ou hino"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                filter === "hymn"
                  ? "Número ou título do hino"
                  : "Ex.: João 15 ou Salmos 23"
              }
            />
          </label>
          <p className="catalog-note">
            {filter === "hymn"
              ? "5 referências. Letras ainda não licenciadas."
              : "Seleção demonstrativa: João 3 e 15, Salmos 23 e 46, Mateus 6 e Tiago 1."}
          </p>
          <LoadState
            loading={items.loading}
            error={items.error}
            retry={items.reload}
          />
          <div className="catalog-items">
            {items.data
              .filter((i) => i.kind === filter)
              .map((i) => (
                <button
                  key={i.id}
                  className={selected?.id === i.id ? "selected" : ""}
                  onClick={() => setSelected(i)}
                >
                  <span>
                    {i.kind === "hymn" ? (
                      <Music2 size={17} />
                    ) : (
                      <BookOpen size={17} />
                    )}
                  </span>
                  <strong>{i.reference}</strong>
                </button>
              ))}
          </div>
          {!items.loading &&
            !items.data.filter((i) => i.kind === filter).length && (
              <Empty title="Não está nesta seleção">
                Tente uma referência entre os capítulos disponíveis.
              </Empty>
            )}
        </aside>
        <div>
          {selected ? (
            <Reader item={selected} />
          ) : (
            <div className="reader-welcome">
              <BookOpen size={42} strokeWidth={1.3} />
              <h2>Um encontro com a Palavra.</h2>
              <p>Selecione uma passagem ao lado para começar sua leitura.</p>
              <div className="quick-references">
                {["João 15", "Salmos 23", "Mateus 6"].map((label, i) => (
                  <button
                    className="btn secondary"
                    key={label}
                    onClick={() =>
                      api<WorshipItem>(
                        "/library/items/" +
                          ["joao-15", "salmos-23", "mateus-6"][i],
                      ).then(setSelected)
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
