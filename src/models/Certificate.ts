import mongoose, { Schema, Document, Model } from "mongoose";

// 1. Обновляем интерфейс: убираем файлы, добавляем ФИО, номер и дату
export interface ICertificate extends Document {
    iinHash: string;       // SHA-256 хэш ИИН
    maskedIIN: string;     // Маскированный ИИН (последние 4 цифры)
    fullName: string;      // ФИО человека
    certNumber: string;    // Номер сертификата
    issueDate: Date;       // Дата получения сертификата
    createdAt: Date;       // Дата добавления записи в базу
}

// 2. Обновляем схему Mongoose
const CertificateSchema = new Schema<ICertificate>(
    {
        iinHash: {
            type: String,
            required: true,
            index: true,
        },
        maskedIIN: {
            type: String,
            required: true,
        },
        fullName: {
            type: String,
            required: true,
            maxlength: 300, // Защита от слишком длинных строк
        },
        certNumber: {
            type: String,
            required: true,
            maxlength: 100,
        },
        issueDate: {
            type: Date,
            required: true,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        // Не возвращаем __v
        versionKey: false,
    }
);

// 3. Экспортируем модель
const Certificate: Model<ICertificate> =
    mongoose.models.Certificate ||
    mongoose.model<ICertificate>("Certificate", CertificateSchema);

export default Certificate;