import { PageTitle } from "../../components/UI";
import { renderPolicy } from "../../shared/legal";
import { supportEmail } from "../../shared/platform";

/** Política incluída no pacote: disponível também sem conexão. */
export function PrivacyPage() {
  const policy = renderPolicy(supportEmail);
  return (
    <>
      <PageTitle
        title={policy.title}
        description="Como cuidamos dos seus dados."
      />
      <article className="reading-article about">
        {policy.draft && (
          <p className="channel-bar" role="note">
            Rascunho em revisão. Este texto ainda não é a política vigente.
          </p>
        )}
        {policy.sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </section>
        ))}
      </article>
    </>
  );
}
