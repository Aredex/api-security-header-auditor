import { FIXTURES } from '../fixtures';

interface FixtureSelectorProps {
  selectedId: string;
  onSelect: (id: string) => void;
}

export function FixtureSelector({ selectedId, onSelect }: FixtureSelectorProps) {
  const selected = FIXTURES.find((f) => f.id === selectedId);
  return (
    <div className="field">
      <label className="field__label" htmlFor="fixture-select">
        Escenario de ejemplo
      </label>
      <select
        id="fixture-select"
        className="field__control"
        value={selectedId}
        onChange={(event) => onSelect(event.target.value)}
      >
        {FIXTURES.map((fixture) => (
          <option key={fixture.id} value={fixture.id}>
            {fixture.label}
          </option>
        ))}
      </select>
      {selected ? <p className="field__hint">{selected.description}</p> : null}
    </div>
  );
}
