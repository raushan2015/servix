// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type {
  AdapterInspectionResult,
  ComputeApplicationAdapter,
  LogicalWorkloadInput,
} from './adapter.types.js';
import { ImageProcessingAdapter } from './image-processing.adapter.js';
import { DatasetProcessingAdapter } from './dataset-processing.adapter.js';
import { MediaProcessingAdapter } from './media-processing.adapter.js';
import { ScientificProcessingAdapter } from './scientific-processing.adapter.js';
import { FileProcessingAdapter } from './file-processing.adapter.js';

@Injectable()
export class ComputeAdapterRegistryService {
  private readonly adapters = new Map<string, ComputeApplicationAdapter>();
  constructor() {
    this.registerAdapter(new ImageProcessingAdapter());
    this.registerAdapter(new DatasetProcessingAdapter());
    this.registerAdapter(new MediaProcessingAdapter());
    this.registerAdapter(new ScientificProcessingAdapter());
    this.registerAdapter(new FileProcessingAdapter());
  }
  registerAdapter(adapter: ComputeApplicationAdapter) {
    if (!adapter.adapterId || !adapter.version || this.adapters.has(adapter.adapterId))
      throw new Error('Invalid or duplicate adapter ' + adapter.adapterId);
    this.adapters.set(adapter.adapterId, adapter);
  }
  getAdapter(id: string, version?: string) {
    const adapter = this.adapters.get(id);
    return version === undefined || adapter?.version === version ? adapter : undefined;
  }
  listAdapters() {
    return [...this.adapters.values()];
  }
  resolveForWorkload(spec: LogicalWorkloadInput) {
    if (spec.adapterId) return this.getAdapter(spec.adapterId, spec.adapterVersion);
    const candidates = this.listAdapters().filter(
      (a) =>
        spec.category &&
        a.supportedCategories.includes(spec.category) &&
        spec.operation &&
        a.supportedOperations.includes(spec.operation) &&
        (!spec.adapterVersion || a.version === spec.adapterVersion),
    );
    return candidates.length === 1 ? candidates[0] : undefined;
  }
  inspectWorkload(spec: LogicalWorkloadInput): AdapterInspectionResult {
    return (
      this.resolveForWorkload(spec)?.inspectWorkload(spec) ?? {
        compatible: false,
        capabilities: ['local_only'],
        unitCount: 0,
        reasons: ['No unambiguous compatible adapter'],
      }
    );
  }
}
