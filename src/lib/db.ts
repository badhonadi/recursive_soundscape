// ============================================================
// MONGODB CONNECTION & MODELS
// ============================================================

import mongoose, { Schema, Document, Model } from 'mongoose';

// ---- Connection ----

const MONGODB_URI = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/recursive-soundscapes';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cache: MongooseCache = global.mongooseCache ?? { conn: null, promise: null };
if (!global.mongooseCache) global.mongooseCache = cache;

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(MONGODB_URI, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 10000,
        maxPoolSize: 10,
        minPoolSize: 1,
      })
      .then(m => {
        console.log('✅ MongoDB connected');
        return m;
      })
      .catch(err => {
        cache.promise = null;
        throw err;
      });
  }

  try {
    cache.conn = await cache.promise;
    return cache.conn;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
}

// ---- Schemas ----

export interface IComposition extends Document {
  title: string;
  algorithm: string;
  recursionParameters: {
    depth: number;
    branchingFactor: number;
    seed: number;
    complexity: number;
    variation: number;
    angle: number;
  };
  musicalParameters: {
    key: string;
    scale: string;
    tempo: number;
    duration: number;
    ambientFrequency: number;
  };
  visualizationSettings: {
    colorScheme: string;
    showParticles: boolean;
    animationSpeed: number;
  };
  audioMetadata: {
    totalNotes: number;
    maxDepth: number;
    nodeCount: number;
  };
  sessionId: string;
  createdAt: Date;
  updatedAt: Date;
}

const CompositionSchema = new Schema<IComposition>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    algorithm: { type: String, required: true },
    recursionParameters: {
      depth: { type: Number, required: true, min: 1, max: 15 },
      branchingFactor: { type: Number, required: true, min: 2, max: 6 },
      seed: { type: Number, required: true },
      complexity: { type: Number, required: true, min: 0, max: 1 },
      variation: { type: Number, required: true, min: 0, max: 1 },
      angle: { type: Number, required: true },
    },
    musicalParameters: {
      key: { type: String, required: true },
      scale: { type: String, required: true },
      tempo: { type: Number, required: true, min: 40, max: 200 },
      duration: { type: Number, required: true },
      ambientFrequency: { type: Number },
    },
    visualizationSettings: {
      colorScheme: { type: String, default: 'aurora' },
      showParticles: { type: Boolean, default: true },
      animationSpeed: { type: Number, default: 1 },
    },
    audioMetadata: {
      totalNotes: { type: Number },
      maxDepth: { type: Number },
      nodeCount: { type: Number },
    },
    sessionId: { type: String, required: true, index: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

CompositionSchema.index({ sessionId: 1, createdAt: -1 });
CompositionSchema.index({ algorithm: 1 });

// Prevent model recompilation in Next.js hot reload
export const Composition: Model<IComposition> =
  mongoose.models?.Composition ?? mongoose.model<IComposition>('Composition', CompositionSchema);
