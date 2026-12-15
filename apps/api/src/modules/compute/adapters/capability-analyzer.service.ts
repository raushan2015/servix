// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeApplicationAdapter, LogicalWorkloadInput } from './adapter.types.js';
import { analyzeWorkloadCapabilities } from './capability-analyzer.js';

export { analyzeWorkloadCapabilities };

@Injectable()
export class ComputeCapabilityAnalyzer {
  analyze(spec: LogicalWorkloadInput, adapter?: ComputeApplicationAdapter) {
    return analyzeWorkloadCapabilities(spec, adapter);
  }
}
