"use client";

import { useRef, useState } from "react";

interface Certificate {
  id: string;
  fullName: string;
  certNumber: string;
  issueDate: string;
}

// Структура ИИН: дата рождения (6) · век и пол (1) · номер (4) · контрольная цифра (1)
const IIN_GROUPS = [
  { start: 0, size: 6 },
  { start: 6, size: 1 },
  { start: 7, size: 4 },
  { start: 11, size: 1 },
];

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export default function CheckPage() {
  const [iin, setIIN] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [certificates, setCertificates] = useState<Certificate[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIIN(e.target.value.replace(/\D/g, "").slice(0, 12));
    setError("");
    setCertificates(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (iin.length !== 12) {
      setError("ИИН состоит из 12 цифр. Проверьте номер.");
      inputRef.current?.focus();
      return;
    }

    setLoading(true);
    setError("");
    setCertificates(null);

    try {
      const res = await fetch("/api/certificate/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ iin }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Не удалось выполнить проверку. Попробуйте позже.");
        return;
      }
      setCertificates(data.certificates);
    } catch {
      setError("Нет соединения с сервером. Проверьте интернет и повторите.");
    } finally {
      setLoading(false);
    }
  };

  const groups = IIN_GROUPS.map(({ start, size }) =>
    Array.from({ length: size }, (_, i) => start + i < iin.length)
  );

  return (
    <div className="check">
      <section className="check-intro">
        <h1 className="check-title">Проверка сертификата</h1>
        <p className="check-lead">
          Введите ИИН владельца, чтобы увидеть сертификаты, выданные учебным центром
          APEC PetroTechnic, их номера и даты выдачи.
        </p>
      </section>

      <form className="check-form" onSubmit={handleSubmit} noValidate>
        <label className="field-label" htmlFor="iin-input">ИИН</label>
        <input
          ref={inputRef}
          id="iin-input"
          className="iin-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          placeholder="000000000000"
          value={iin}
          onChange={handleChange}
          disabled={loading}
          maxLength={12}
          aria-describedby="iin-hint"
          aria-invalid={Boolean(error)}
        />
        <div className="iin-meter" aria-hidden="true">
          {groups.map((cells, gi) => (
            <span className="iin-meter-group" key={gi}>
              {cells.map((filled, ci) => (
                <span key={ci} className={filled ? "iin-meter-cell is-filled" : "iin-meter-cell"} />
              ))}
            </span>
          ))}
        </div>
        <p id="iin-hint" className="field-hint">
          12 цифр, как в удостоверении личности. Введено: {iin.length} из 12
        </p>

        <button type="submit" className="btn btn-primary btn-lg" disabled={loading || iin.length !== 12}>
          {loading ? <><span className="spinner" aria-hidden="true" />Проверяем…</> : "Проверить"}
        </button>
      </form>

      <div aria-live="polite">
        {error && (
          <div className="notice notice-error" role="alert">{error}</div>
        )}

        {certificates && certificates.length > 0 && (
          <section className="results">
            <h2 className="results-title">
              {certificates.length === 1 ? "Найден 1 сертификат" : `Найдено сертификатов: ${certificates.length}`}
            </h2>
            <ul className="cert-list">
              {certificates.map((cert) => (
                <li key={cert.id} className="cert">
                  <div className="cert-head">
                    <span className="cert-number">№ {cert.certNumber}</span>
                    <span className="cert-status">
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Подтверждён
                    </span>
                  </div>
                  <dl className="cert-data">
                    <div>
                      <dt>Владелец</dt>
                      <dd>{cert.fullName}</dd>
                    </div>
                    <div>
                      <dt>Дата выдачи</dt>
                      <dd>{formatDate(cert.issueDate)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
