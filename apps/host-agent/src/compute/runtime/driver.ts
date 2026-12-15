// Author: RAUSHAN KUMAR CHAUDHARY
import type { InputArtifact, OutputArtifact } from '../isolation/artifacts.js';
import type { CleanupVerificationResult, ManagedWorkloadExecutor } from './registry.js';

export interface WorkloadSpec {
  allocationId: string;
  reservationId?: string;
  leaseExpiresAt?: number;
  leaseSeq?: number;
  expectedConfigRevision?: number;
  servicePort?: number;
  bindHostPort?: number;
  image: string;
  imageDigest?: string;
  command?: string[];
  arguments?: string[];
  env?: Record<string, string>;
  networkAccess?: 'none' | 'restricted_egress';
  selfOrigin?: boolean;
  cpuMillicores: number;
  memoryBytes: number;
  maxStorageBytes: number;
  diskReadBps?: number | null;
  diskWriteBps?: number | null;
  pidsLimit: number;
  maxDurationSec: number;
  maxLogBytes: number;
  inputs?: InputArtifact[];
}

export interface ComputeRuntimeDriver extends ManagedWorkloadExecutor {
  validate(spec: unknown): WorkloadSpec;
  prepare(spec: unknown): Promise<{ allocationId: string; state: string }>;
  start(id: string): Promise<{ allocationId: string; state: string; hostPort?: number }>;
  getStatus(id: string): Promise<{ allocationId: string; state: string; exitCode?: number; hostPort?: number }>;
  readLogs(id: string, tail?: number): Promise<{ logs: string }>;
  cancel(id: string): Promise<CleanupVerificationResult>;
  terminate(id: string): Promise<CleanupVerificationResult>;
  collectResults(id: string, opts?: { includeContent?: boolean; maxBytes?: number }): Promise<{ files: OutputArtifact[] }>;
  inspectResources(id: string): Promise<unknown>;
  cleanup(id: string): Promise<CleanupVerificationResult>;
  reconcile(approvedRoots: string[]): Promise<CleanupVerificationResult[]>;
}
