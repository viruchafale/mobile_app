import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { env } from '../config/env';
import { getDb } from '../db';
import { AppError } from '../middleware/errorHandler';
import {
  InfluencingFactor,
  PredictionHorizon,
  TrafficPredictionRecord,
} from '../models/trafficTypes';

interface PythonPredictionResult {
  model_name: string;
  model_version: string;
  is_simulated: boolean;
  training_data_source: string;
  prediction_timestamp: string;
  distance_km: number;
  primary_prediction: PredictionHorizon;
  horizons: PredictionHorizon[];
  influencing_factors: InfluencingFactor[];
  model_metrics?: Record<string, unknown>;
}

interface PendingCall {
  resolve: (val: PythonPredictionResult) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

class PythonMlWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private readyPromise: Promise<void> | null = null;
  private pending = new Map<string, PendingCall>();

  private start(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    const scriptPath = path.join(env.mlDir, 'src', 'predict.py');
    const modelsDir = path.join(env.mlDir, 'models');

    this.readyPromise = new Promise<void>((resolve, reject) => {
      const proc = spawn(env.pythonBin, [scriptPath, '--serve', '--models-dir', modelsDir], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.proc = proc;

      let readyResolved = false;
      const rl = readline.createInterface({ input: proc.stdout });

      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const msg = JSON.parse(trimmed);
          if (!readyResolved && msg.status === 'ready') {
            readyResolved = true;
            resolve();
            return;
          }
          if (msg.request_id && this.pending.has(msg.request_id)) {
            const entry = this.pending.get(msg.request_id)!;
            this.pending.delete(msg.request_id);
            clearTimeout(entry.timer);
            if (msg.ok) {
              entry.resolve(msg.result);
            } else {
              entry.reject(new Error(msg.error || 'ML worker prediction failed'));
            }
          }
        } catch (err) {
          console.error('[MLWorker] Invalid JSON output:', trimmed, err);
        }
      });

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString().trim();
        if (text) console.warn('[MLWorker stderr]', text);
      });

      proc.on('exit', (code) => {
        this.proc = null;
        this.readyPromise = null;
        if (!readyResolved) {
          reject(new Error(`ML worker exited before ready (code ${code})`));
        }
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error(`ML worker exited unexpectedly (code ${code})`));
          this.pending.delete(id);
        }
      });
    });

    return this.readyPromise;
  }

  async predict(payload: Record<string, unknown>): Promise<PythonPredictionResult> {
    await this.start();
    if (!this.proc || !this.proc.stdin.writable) {
      throw new Error('ML worker stdin is not writable');
    }

    const requestId = crypto.randomUUID();
    return new Promise<PythonPredictionResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error('ML inference timed out after 10s'));
      }, 10000);

      this.pending.set(requestId, { resolve, reject, timer });
      this.proc!.stdin.write(JSON.stringify({ request_id: requestId, payload }) + '\n');
    });
  }

  stop(): void {
    if (this.proc) {
      this.proc.kill();
      this.proc = null;
      this.readyPromise = null;
    }
  }
}

export class PredictionService {
  private worker = new PythonMlWorker();

  getModelMetadata(): Record<string, unknown> | null {
    const metaPath = path.join(env.mlDir, 'models', 'metadata.json');
    if (!fs.existsSync(metaPath)) return null;
    try {
      return JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    } catch {
      return null;
    }
  }

  async syncModelRegistry(): Promise<void> {
    const meta = this.getModelMetadata();
    if (meta) {
      await getDb().registerModelMetadata(meta);
    }
  }

  private buildDeterministicExplanation(
    originName: string,
    destinationName: string,
    mlResult: PythonPredictionResult
  ): string {
    const p = mlResult.primary_prediction;
    const topFactors = mlResult.influencing_factors
      .map((f) => f.detail)
      .slice(0, 2)
      .join('; ');
    const provenance = mlResult.is_simulated
      ? 'Based on the XGBoost model trained on synthetic Delhi NCR traffic patterns'
      : 'Based on historical Delhi NCR traffic observations';

    return `${provenance}, travel from ${originName} to ${destinationName} is forecast as ${p.predicted_category.toUpperCase()} congestion (score ${p.predicted_congestion_score}/100, ~${p.predicted_speed_kmh} km/h). Estimated duration is ${p.estimated_duration_min} min (+${p.expected_delay_min} min delay). Key drivers: ${topFactors}.`;
  }

  private async maybeGenerateGeminiExplanation(
    originName: string,
    destinationName: string,
    mlResult: PythonPredictionResult
  ): Promise<string | null> {
    if (!env.geminiApiKey) return null;
    try {
      const p = mlResult.primary_prediction;
      const prompt = [
        'You are a concise transportation analyst explaining a pre-computed XGBoost traffic prediction.',
        'Do NOT invent or modify any numbers or claim live sensor certainty.',
        `Route: ${originName} to ${destinationName} (${mlResult.distance_km} km).`,
        `Model output: ${p.predicted_category} congestion, score ${p.predicted_congestion_score}/100, avg speed ${p.predicted_speed_kmh} km/h, ETA ${p.estimated_duration_min} min, expected delay ${p.expected_delay_min} min, confidence ${Math.round(p.confidence_score * 100)}%.`,
        `Factors: ${mlResult.influencing_factors.map((f) => `${f.factor}: ${f.detail}`).join(' | ')}.`,
        `Data provenance: ${mlResult.is_simulated ? 'Experimental synthetic Delhi NCR simulation' : mlResult.training_data_source}.`,
        'Write a clear 2-sentence commuter advisory.',
      ].join('\n');

      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 140 },
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text || null;
    } catch {
      return null;
    }
  }

  async runRawInference(payload: Record<string, unknown>): Promise<PythonPredictionResult> {
    return this.worker.predict(payload);
  }

  async createPrediction(input: {
    originName: string;
    originLat: number;
    originLng: number;
    destinationName: string;
    destinationLat: number;
    destinationLng: number;
    departureTime: string;
    weatherSeverity?: number;
    hasIncident?: boolean;
    horizons?: number[];
  }): Promise<TrafficPredictionRecord> {
    // Check if any active incident is near origin or destination
    const activeIncidents = await getDb().listIncidents({ status: 'active' });
    const nearbyIncident = activeIncidents.some(
      (inc) =>
        (Math.abs(inc.latitude - input.originLat) < 0.02 &&
          Math.abs(inc.longitude - input.originLng) < 0.02) ||
        (Math.abs(inc.latitude - input.destinationLat) < 0.02 &&
          Math.abs(inc.longitude - input.destinationLng) < 0.02)
    );

    const mlResult = await this.worker.predict({
      origin_lat: input.originLat,
      origin_lng: input.originLng,
      destination_lat: input.destinationLat,
      destination_lng: input.destinationLng,
      departure_time: input.departureTime,
      weather_severity: input.weatherSeverity,
      has_incident: input.hasIncident ?? nearbyIncident,
      horizons: input.horizons ?? [0, 30, 60, 90],
    });

    const aiExplanation = await this.maybeGenerateGeminiExplanation(
      input.originName,
      input.destinationName,
      mlResult
    );
    const explanation =
      aiExplanation ||
      this.buildDeterministicExplanation(
        input.originName,
        input.destinationName,
        mlResult
      );

    const primary = mlResult.primary_prediction;
    const saved = await getDb().savePrediction({
      originName: input.originName,
      originLat: input.originLat,
      originLng: input.originLng,
      destinationName: input.destinationName,
      destinationLat: input.destinationLat,
      destinationLng: input.destinationLng,
      departureTime: input.departureTime,
      distanceKm: mlResult.distance_km,
      predictedSpeedKmh: primary.predicted_speed_kmh,
      predictedCongestionScore: primary.predicted_congestion_score,
      predictedCategory: primary.predicted_category,
      estimatedDurationMin: primary.estimated_duration_min,
      expectedDelayMin: primary.expected_delay_min,
      confidenceScore: primary.confidence_score,
      horizons: mlResult.horizons,
      influencingFactors: mlResult.influencing_factors,
      explanation,
      modelName: mlResult.model_name,
      modelVersion: mlResult.model_version,
      trainingDataSource: mlResult.training_data_source,
      isSimulated: mlResult.is_simulated,
      predictionTimestamp: mlResult.prediction_timestamp,
      modelMetrics: mlResult.model_metrics,
    });

    return saved;
  }

  async getPredictionById(id: string): Promise<TrafficPredictionRecord> {
    const pred = await getDb().getPredictionById(id);
    if (!pred) {
      throw new AppError(`Prediction "${id}" not found`, 404, 'PREDICTION_NOT_FOUND');
    }
    return pred;
  }

  shutdown(): void {
    this.worker.stop();
  }
}

export const predictionService = new PredictionService();
