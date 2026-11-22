import { Routes, Route, Link } from "react-router-dom";
import { AppShell } from "./app/AppShell";
import { HomePage } from "./features/home/HomePage";
import { LivePage } from "./features/worship/LivePage";
import { OperatorPage } from "./features/worship/OperatorPage";
import { LibraryPage } from "./features/library/LibraryPage";
import { LearningPage, StudyPage } from "./features/learning/LearningPage";
import { PersonalPage } from "./features/personal/PersonalPage";
import { PrayerPage } from "./features/personal/PrayerPage";
import {
  CommunityPage,
  CommunityDetail,
} from "./features/community/CommunityPage";
import { AdminPage } from "./features/admin/AdminPage";
import { Empty, PageTitle } from "./components/UI";
export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="culto" element={<LivePage />} />
        <Route path="culto/:code" element={<LivePage />} />
        <Route path="biblia" element={<LibraryPage />} />
        <Route path="aprender" element={<LearningPage />} />
        <Route path="aprender/:id" element={<StudyPage />} />
        <Route path="comunidade" element={<CommunityPage />} />
        <Route path="comunidade/:id" element={<CommunityDetail />} />
        <Route path="oracao" element={<PrayerPage />} />
        <Route path="meu-espaco" element={<PersonalPage />} />
        <Route path="painel/culto" element={<OperatorPage />} />
        <Route path="painel" element={<AdminPage />} />
        <Route path="sobre" element={<AboutPage />} />
        <Route
          path="*"
          element={
            <Empty title="Este caminho não foi encontrado">
              <Link to="/">Voltar ao início</Link>
            </Empty>
          }
        />
      </Route>
    </Routes>
  );
}
function AboutPage() {
  return (
    <>
      <PageTitle
        title="Uma igreja conectada pela fé."
        description="Sobre esta demonstração do Elo."
      />
      <article className="reading-article about">
        <h2>Um produto em construção</h2>
        <p>
          O Elo reúne acompanhamento do culto, aprendizado e vida em comunidade.
          As igrejas, os perfis e os encontros apresentados aqui são fictícios.
          O cadastro público e a publicação para igrejas reais não estão
          habilitados.
        </p>
        <h2>O que funciona nesta demonstração</h2>
        <p>
          Os perfis demonstrativos têm sessões separadas. O servidor salva os
          dados e envia as passagens do culto para outros clientes conectados.
          Anotações, progresso de leitura, inscrições, pedidos de oração e
          permissões são persistidos em banco local.
        </p>
        <h2>Bíblia e Harpa</h2>
        <p>
          Catálogo parcial: João 3 e 15, Salmos 23 e 46, Mateus 6 e Tiago 1. Os
          números e títulos de cinco hinos da Harpa podem ser selecionados, mas
          as letras não foram incluídas por falta de licença confirmada.
        </p>
        <p>
          Todas as Escrituras em português citadas são da Bíblia Livre (BLIVRE),
          © 2018 Diego Santos, Mario Sérgio e Marco Teles, versão de fevereiro
          de 2018. Licença Creative Commons Atribuição 4.0. Removemos a marcação
          de formatação USFM, sem modernizar o texto.
        </p>
        <p>
          <a
            href="https://ebible.org/porbr2018/copyright.htm"
            target="_blank"
            rel="noreferrer"
          >
            Fonte e créditos da Bíblia Livre
          </a>{" "}
          ·{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            Licença CC BY 4.0
          </a>
        </p>
        <h2>Conteúdos de ensino</h2>
        <p>
          Os estudos e devocionais são comentários originais de demonstração.
          Não substituem a leitura bíblica nem o acompanhamento da liderança da
          igreja. Não há respostas teológicas geradas por IA neste aplicativo.
        </p>
        <h2>Conexão e instalação</h2>
        <p>
          O culto em tempo real exige internet ou conexão ao mesmo servidor. O
          conteúdo público armazenado pode ser consultado sem rede depois do
          primeiro acesso. Dados privados não são armazenados no cache offline.
        </p>
        <h2>Imagem</h2>
        <p>
          Fotografia de comunidade:{" "}
          <a
            href="https://images.unsplash.com/photo-1507692049790-de58290a4334"
            target="_blank"
            rel="noreferrer"
          >
            Unsplash
          </a>
          . Demonstração sem vínculo com as pessoas ou instituições retratadas.
        </p>
      </article>
    </>
  );
}
