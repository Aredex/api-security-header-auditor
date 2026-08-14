interface HeroProps {
  onRunPrimaryCta: () => void;
}

export function Hero({ onRunPrimaryCta }: HeroProps) {
  return (
    <header className="hero">
      <div className="hero__top">
        <p className="hero__eyebrow">API Security Header Auditor</p>
        <a className="hero__privacy-link" href="#privacidad">
          Privacidad
        </a>
      </div>
      <h1 className="hero__title">Haz visible lo que normalmente falla en silencio.</h1>
      <p className="hero__lede">
        Pega una respuesta HTTP ficticia, declara el tipo de recurso y su sensibilidad, y recibe
        hallazgos priorizados con contexto — no un veredicto de &ldquo;seguro&rdquo; o
        &ldquo;inseguro&rdquo;.
      </p>
      <p className="hero__privacy" id="privacidad">
        Usa el ejemplo incluido o carga datos propios. El modo local no los envía a ningún servidor:
        todo el análisis ocurre en tu navegador.
      </p>
      <button type="button" className="button button--primary" onClick={onRunPrimaryCta}>
        Ejecutar escenario
      </button>
    </header>
  );
}
