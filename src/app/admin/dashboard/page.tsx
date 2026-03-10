"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";

// Обновленный интерфейс (без файлов)
interface Certificate {
    id: string;
    fullName: string;      // ФИО человека
    certNumber: string;    // Номер сертификата
    issueDate: string;     // Дата получения
    maskedIIN: string;     // Маскированный ИИН
    createdAt: string;     // Дата добавления записи (опционально)
}

export default function AdminDashboard() {
    const router = useRouter();

    // Состояния формы
    const [iin, setIIN] = useState("");
    const [fullName, setFullName] = useState("");
    const [certNumber, setCertNumber] = useState("");
    const [issueDate, setIssueDate] = useState("");

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [submitSuccess, setSubmitSuccess] = useState("");

    // Состояния таблицы
    const [certs, setCerts] = useState<Certificate[]>([]);
    const [loadingList, setLoadingList] = useState(true);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Загрузка списка сертификатов
    const loadCerts = useCallback(async () => {
        setLoadingList(true);
        try {
            const res = await fetch("/api/admin/list");
            if (res.status === 401) {
                router.push("/admin");
                return;
            }
            if (!res.ok) return;
            const data = await res.json();
            setCerts(data.certificates ?? []);
        } catch {
            /* ignore */
        } finally {
            setLoadingList(false);
        }
    }, [router]);

    useEffect(() => {
        loadCerts();
    }, [loadCerts]);

    // Обработчик добавления сертификата
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const cleanIIN = iin.replace(/\D/g, "");
        if (cleanIIN.length !== 12) {
            setSubmitError("ИИН должен содержать 12 цифр.");
            return;
        }
        if (!fullName.trim() || !certNumber.trim() || !issueDate) {
            setSubmitError("Заполните все поля.");
            return;
        }

        setSubmitting(true);
        setSubmitError("");
        setSubmitSuccess("");

        try {
            // Отправляем обычный JSON вместо FormData, так как файлов больше нет
            const res = await fetch("/api/admin/add", { // Возможно, тебе нужно будет поменять этот URL
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    iin: cleanIIN,
                    fullName: fullName.trim(),
                    certNumber: certNumber.trim(),
                    issueDate: issueDate,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setSubmitError(data.error || "Ошибка при добавлении.");
                return;
            }

            setSubmitSuccess(`Сертификат №${certNumber} для ${fullName} успешно добавлен!`);
            
            // Очищаем форму
            setIIN("");
            setFullName("");
            setCertNumber("");
            setIssueDate("");

            await loadCerts();
        } catch {
            setSubmitError("Ошибка соединения с сервером.");
        } finally {
            setSubmitting(false);
        }
    };

    // Обработчик удаления
    const handleDelete = async (id: string) => {
        if (!confirm("Удалить этот сертификат? Это действие необратимо.")) return;

        setDeletingId(id);
        try {
            const res = await fetch(`/api/admin/delete/${id}`, { method: "DELETE" });
            if (!res.ok) {
                alert("Ошибка при удалении.");
                return;
            }
            setCerts((prev) => prev.filter((c) => c.id !== id));
        } catch {
            alert("Ошибка соединения.");
        } finally {
            setDeletingId(null);
        }
    };

    // Выход
    const handleLogout = async () => {
        await fetch("/api/admin/logout", { method: "POST" });
        router.push("/admin");
    };

    // Форматирование даты
    const formatDate = (dateStr: string) => {
        if (!dateStr) return "";
        try {
            return new Date(dateStr).toLocaleDateString("ru-KZ", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
            });
        } catch {
            return dateStr;
        }
    };

    return (
        <div className="admin-dashboard">
            <div className="admin-dashboard-inner">
                {/* Шапка */}
                <div className="admin-dashboard-header">
                    <h1 className="admin-dashboard-title">Панель администратора</h1>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <span className="admin-dashboard-user">APEC Certificates</span>
                        <button
                            id="logout-btn"
                            className="admin-btn-sm admin-btn-outline"
                            onClick={handleLogout}
                        >
                            Выйти
                        </button>
                    </div>
                </div>

                {/* Форма добавления */}
                <div className="admin-card">
                    <h2 className="admin-card-title">Добавить сертификат</h2>

                    {submitError && (
                        <div className="admin-error" role="alert">{submitError}</div>
                    )}
                    {submitSuccess && (
                        <div className="admin-success-msg" role="status">{submitSuccess}</div>
                    )}

                    <form onSubmit={handleSubmit} noValidate>
                        <div className="admin-upload-grid">
                            
                            <div className="admin-form-group">
                                <label className="admin-label" htmlFor="cert-iin">ИИН получателя</label>
                                <input
                                    id="cert-iin"
                                    type="text"
                                    inputMode="numeric"
                                    className="admin-input"
                                    placeholder="000000000000"
                                    value={iin}
                                    onChange={(e) => setIIN(e.target.value.replace(/\D/g, "").slice(0, 12))}
                                    disabled={submitting}
                                    maxLength={12}
                                    required
                                />
                            </div>

                            <div className="admin-form-group">
                                <label className="admin-label" htmlFor="cert-fullname">ФИО человека</label>
                                <input
                                    id="cert-fullname"
                                    type="text"
                                    className="admin-input"
                                    placeholder="Иванов Иван Иванович"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    disabled={submitting}
                                    required
                                />
                            </div>

                            <div className="admin-form-group">
                                <label className="admin-label" htmlFor="cert-number">Номер сертификата</label>
                                <input
                                    id="cert-number"
                                    type="text"
                                    className="admin-input"
                                    placeholder="Например: CERT-2026-123"
                                    value={certNumber}
                                    onChange={(e) => setCertNumber(e.target.value)}
                                    disabled={submitting}
                                    required
                                />
                            </div>

                            <div className="admin-form-group">
                                <label className="admin-label" htmlFor="cert-date">Дата получения</label>
                                <input
                                    id="cert-date"
                                    type="date"
                                    className="admin-input"
                                    value={issueDate}
                                    onChange={(e) => setIssueDate(e.target.value)}
                                    disabled={submitting}
                                    required
                                />
                            </div>

                        </div>

                        <button
                            type="submit"
                            className="admin-btn"
                            style={{ width: "auto", padding: "10px 28px", marginTop: "16px" }}
                            disabled={submitting}
                            aria-busy={submitting}
                        >
                            {submitting ? "Добавление..." : "Добавить запись"}
                        </button>
                    </form>
                </div>

                {/* Таблица сертификатов */}
                <div className="admin-card">
                    <h2 className="admin-card-title">
                        База сертификатов
                        <span className="admin-card-title-badge">{certs.length}</span>
                    </h2>

                    {loadingList ? (
                        <div className="empty-state">
                            <p className="empty-state-text">Загрузка...</p>
                        </div>
                    ) : certs.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-state-icon">📝</div>
                            <p className="empty-state-text">Список пуст</p>
                            <p className="empty-state-sub">Добавьте первый сертификат через форму выше</p>
                        </div>
                    ) : (
                        <div className="admin-table-wrap">
                            <table className="admin-table">
                                <thead>
                                    <tr>
                                        <th>ФИО</th>
                                        <th>ИИН</th>
                                        <th>№ Сертификата</th>
                                        <th>Дата получения</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {certs.map((cert) => (
                                        <tr key={cert.id}>
                                            <td style={{ fontWeight: 600 }}>{cert.fullName}</td>
                                            <td>
                                                <span className="table-iinbadge">{cert.maskedIIN}</span>
                                            </td>
                                            <td>{cert.certNumber}</td>
                                            <td style={{ color: "var(--admin-text-muted)", fontSize: 13, whiteSpace: "nowrap" }}>
                                                {formatDate(cert.issueDate)}
                                            </td>
                                            <td>
                                                <button
                                                    className="admin-btn-sm admin-btn-danger"
                                                    onClick={() => handleDelete(cert.id)}
                                                    disabled={deletingId === cert.id}
                                                >
                                                    {deletingId === cert.id ? "..." : "Удалить"}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}