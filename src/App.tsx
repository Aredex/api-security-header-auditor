import { useCallback, useRef, useState } from 'react';
import { happyPathFixture, getFixtureById } from './fixtures';
import { AuditError, parseRawHttpResponse, validateAuditInput } from './domain';
import type {
  AuditErrorDetail,
  AuditOutputEnvelope,
  HttpResponseSample,
  ResourceContext,
} from './domain/types';
import { exportReport } from './domain/export';
import type { ExportFormat } from './domain/export';
import { tryRemoteRuleset } from './adapter/optional-adapter';
import { AuditWorkerClient, createBrowserWorkerFactory } from './worker/worker-client';
import type { RunHandle } from './worker/worker-client';
import { downloadTextFile } from './lib/download';
import { Hero } from './ui/Hero';
import { FixtureSelector } from './ui/FixtureSelector';
import { InputForm } from './ui/InputForm';
import { ResultPanel } from './ui/ResultPanel';
import type { ExecutionState } from './ui/ResultPanel';
import { HowItWorks } from './ui/HowItWorks';
import { Footer } from './ui/Footer';

const ERROR_SUMMARY_ID = 'audit-error-summary';

function App() {
  const [scenarioId, setScenarioId] = useState(happyPathFixture.id);
  const [rawText, setRawText] = useState(happyPathFixture.rawResponseText);
  const [resourceContext, setResourceContext] = useState<ResourceContext>(
    happyPathFixture.resourceContext,
  );

  const [executionState, setExecutionState] = useState<ExecutionState>('idle');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<AuditOutputEnvelope | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<AuditErrorDetail[]>([]);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('markdown');

  const workerClientRef = useRef<AuditWorkerClient | null>(null);
  const currentHandleRef = useRef<RunHandle | null>(null);
  const lastSampleRef = useRef<HttpResponseSample | null>(null);

  const resetResult = useCallback(() => {
    setExecutionState('idle');
    setResult(null);
    setErrorMessage(null);
    setErrorDetails([]);
    setProgress(0);
  }, []);

  const handleSelectFixture = useCallback(
    (id: string) => {
      const fixture = getFixtureById(id);
      if (!fixture) return;
      setScenarioId(fixture.id);
      setRawText(fixture.rawResponseText);
      setResourceContext(fixture.resourceContext);
      resetResult();
    },
    [resetResult],
  );

  const handleRunScenario = useCallback(async () => {
    resetResult();
    setExecutionState('processing');

    let sample: HttpResponseSample;
    try {
      const parsed = parseRawHttpResponse(rawText);
      sample = {
        statusCode: parsed.statusCode ?? 200,
        headers: parsed.headers,
        resourceContext,
      };
      const envelope = validateAuditInput({
        schemaVersion: '1.0.0',
        scenarioId,
        payload: sample,
        options: { deterministic: true },
      });
      sample = envelope.payload;
    } catch (err) {
      setExecutionState('error');
      if (err instanceof AuditError) {
        setErrorMessage(err.message);
        setErrorDetails(err.details);
      } else {
        setErrorMessage('Fallo no clasificado al validar la entrada.');
      }
      return;
    }

    lastSampleRef.current = sample;

    // El adaptador remoto opcional está desactivado por defecto (kill switch);
    // esta llamada siempre resuelve `null` y el motor determinista continúa.
    await tryRemoteRuleset();

    workerClientRef.current ??= new AuditWorkerClient(createBrowserWorkerFactory());
    const handle = workerClientRef.current.run(sample, scenarioId, (fraction) =>
      setProgress(fraction),
    );
    currentHandleRef.current = handle;

    try {
      const output = await handle.promise;
      setResult(output);
      setExecutionState('completed');
    } catch (err) {
      if (err instanceof AuditError && err.code === 'RUN_CANCELLED') {
        setExecutionState('cancelled');
        return;
      }
      setExecutionState('error');
      if (err instanceof AuditError) {
        setErrorMessage(err.message);
        setErrorDetails(err.details);
      } else {
        setErrorMessage('Fallo no clasificado durante el análisis.');
      }
    } finally {
      currentHandleRef.current = null;
    }
  }, [rawText, resourceContext, scenarioId, resetResult]);

  const handleCancel = useCallback(() => {
    currentHandleRef.current?.cancel();
  }, []);

  // Wrapper síncrono para manejadores JSX (onClick/onSubmit esperan `void`,
  // no una Promise); el error se gestiona íntegramente dentro de handleRunScenario.
  const runScenario = useCallback(() => {
    void handleRunScenario();
  }, [handleRunScenario]);

  const handleExport = useCallback(() => {
    if (!result || !lastSampleRef.current) return;
    const report = exportReport(result, lastSampleRef.current, exportFormat);
    downloadTextFile(report.filename, report.content, report.mimeType);
  }, [result, exportFormat]);

  const handleClearLocalData = useCallback(() => {
    setRawText('');
    setResourceContext({ resourceType: 'html-page', sensitivity: 'public' });
    lastSampleRef.current = null;
    resetResult();
  }, [resetResult]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Saltar al contenido
      </a>
      <Hero onRunPrimaryCta={runScenario} />
      <main id="main" tabIndex={-1}>
        <section className="workbench" aria-labelledby="workbench-heading">
          <h2 id="workbench-heading" className="visually-hidden">
            Mesa de trabajo
          </h2>
          <div className="workbench__input">
            <FixtureSelector selectedId={scenarioId} onSelect={handleSelectFixture} />
            <InputForm
              rawText={rawText}
              onRawTextChange={setRawText}
              resourceContext={resourceContext}
              onResourceContextChange={setResourceContext}
              onSubmit={runScenario}
              onCancel={handleCancel}
              isProcessing={executionState === 'processing'}
              errorSummaryId={executionState === 'error' ? ERROR_SUMMARY_ID : undefined}
            />
          </div>
          <ResultPanel
            state={executionState}
            progress={progress}
            result={result}
            errorMessage={errorMessage}
            errorDetails={errorDetails}
            exportFormat={exportFormat}
            onExportFormatChange={setExportFormat}
            onExport={handleExport}
            onClearLocalData={handleClearLocalData}
            errorSummaryId={ERROR_SUMMARY_ID}
          />
        </section>
        <HowItWorks />
      </main>
      <Footer />
    </div>
  );
}

export default App;
