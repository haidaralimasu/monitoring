import mongoose, { Schema, Document } from 'mongoose';

export interface IError extends Document {
  message: string;
  stack?: string;
  url: string;
  timestamp: Date;
  type: 'runtime' | 'unhandled-rejection' | 'network' | '404' | 'wallet' | 'async';
  fingerprint: string;
  ip: string;
  sessionId?: string;
  metadata: {
    browser?: string;
    os?: string;
    device?: string;
    userAgent?: string;
    screenResolution?: string;
    language?: string;
    [key: string]: unknown;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ErrorSchema = new Schema<IError>(
  {
    message: { type: String, required: true, index: true },
    stack: { type: String },
    url: { type: String, required: true },
    timestamp: { type: Date, required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['runtime', 'unhandled-rejection', 'network', '404', 'wallet', 'async'],
    },
    fingerprint: { type: String, required: true, index: true },
    ip: { type: String, required: true },
    sessionId: { type: String },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for deduplication queries
ErrorSchema.index({ fingerprint: 1, createdAt: -1 });

// TTL index — automatically delete errors older than 90 days
ErrorSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const ErrorModel = mongoose.model<IError>('Error', ErrorSchema);
