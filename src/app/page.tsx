"use client";

import { useState, useRef } from "react";

// НОВЫЙ ВАРИАНТ
interface Certificate {
  id: string;
  fullName: string;
  certNumber: string;
  issueDate: string; // или Date, если у тебя там объект даты
}

export default function UserPage() {
  const [iin, setIIN] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [certificates, setCertificates] = useState<Certificate[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleIINChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Пропускаем только цифры, макс 12 символов
    const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
    setIIN(digits);
    if (error) setError("");
    if (certificates) setCertificates(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (iin.length !== 12) {
      setError("ИИН должен содержать ровно 12 цифр.");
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

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Произошла ошибка. Попробуйте позже.");
        return;
      }

      setCertificates(data.certificates);
    } catch {
      setError("Ошибка соединения. Проверьте подключение к интернету.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (certId: string, certName: string) => {
    try {
      const res = await fetch(`/api/certificate/download/${certId}`);
      if (!res.ok) {
        setError("Не удалось скачать файл. Попробуйте позже.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = certName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Ошибка при скачивании файла.");
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString("ru-KZ", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="user-page">
      {/* Бейдж */}
      <div className="user-badge">
        <span className="user-badge-dot" />
        Официальный портал APEC PetroTechnic
      </div>

      {/* Заголовок */}
      <h1 className="user-title">
        Проверьте ваш<br />сертификат
      </h1>

      <p className="user-subtitle">
        Введите ваш ИИН и проверьте ваш сертификат на действительность
      </p>

      {/* Карточка с формой */}
      <div className="user-card">
        <form onSubmit={handleSubmit} noValidate>
          <label className="form-label" htmlFor="iin-input">
            Ваш ИИН
          </label>

          <div className="form-input-wrap">
            <input
              ref={inputRef}
              id="iin-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              className="form-input"
              placeholder="000000000000"
              value={iin}
              onChange={handleIINChange}
              disabled={loading}
              maxLength={12}
              aria-label="Введите ИИН"
              aria-describedby="iin-hint"
            />
            <span className="form-input-counter">{iin.length}/12</span>
          </div>

          <button
            id="lookup-btn"
            type="submit"
            className="btn-primary"
            disabled={loading || iin.length !== 12}
            aria-busy={loading}
          >
            <span className="btn-primary-shimmer" />
            {loading ? (
              <><span className="spinner" aria-hidden="true" />Поиск...</>
            ) : (
              "Проверить сертификат"
            )}
          </button>

          <p id="iin-hint" className="form-hint">
            ИИН — 12-значный номер из вашего удостоверения личности
          </p>
        </form>

        {/* Ошибка */}
        {error && (
          <div className="status-error" role="alert">
            <span className="status-error-icon" aria-hidden="true">⚠</span>
            <span className="status-error-text">{error}</span>
          </div>
        )}

        {/* Результаты */}
        {certificates !== null && certificates.length > 0 && (
          <div className="status-success" role="region" aria-label="Найденные сертификаты">
            <p className="cert-list-title">
              Найдено {certificates.length === 1 ? "сертификатов: 1" : `сертификатов: ${certificates.length}`}
            </p>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "16px" }}>
              {certificates.map((cert) => (
                <div key={cert.id} className="cert-item" style={{ cursor: "default", alignItems: "flex-start" }}>
                  <div className="cert-item-info" style={{ width: "100%" }}>
                    
                    {/* Номер сертификата */}
                    <div className="cert-item-name" style={{ fontSize: "1.1rem", marginBottom: "8px" }}>
                      Сертификат № {cert.certNumber}
                    </div>
                    
                    {/* Данные владельца */}
                    <div style={{ fontSize: "15px", lineHeight: "1.5" }}>
                      <div>
                        <span style={{ color: "var(--text-muted, #666)" }}>ФИО: </span>
                        <strong>{cert.fullName}</strong>
                      </div>
                      <div>
                        <span style={{ color: "var(--text-muted, #666)" }}>Дата получения: </span>
                        <span>{formatDate(cert.issueDate)}</span>
                      </div>
                    </div>

                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
