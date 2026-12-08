import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { resolve } from 'path';

export type AnalysisTask =
  | 'trainer_information'
  | 'trainer_feedback'
  | 'trainee_competency'
  | 'match_trainee'
  | 'score_compatibility';

const DEFAULT_TIMEOUT_MS = 15000;
const MAX_STDOUT_BYTES = 2 * 1024 * 1024;
const MAX_STDERR_BYTES = 64 * 1024;

@Injectable()
export class CompetencyPythonBridge {
  private readonly logger = new Logger(CompetencyPythonBridge.name);

  private resolveScriptPath(): string {
    const candidates = [
      resolve(process.cwd(), 'analysis', 'run_analysis.py'),
      resolve(process.cwd(), '..', 'analysis', 'run_analysis.py'),
      resolve(__dirname, '..', '..', '..', '..', 'analysis', 'run_analysis.py'),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) return candidate;
    }
    throw new Error(`Unable to locate analysis/run_analysis.py from ${process.cwd()}`);
  }

  async runTask<T = unknown>(task: AnalysisTask, payload: Record<string, any>): Promise<T> {
    const scriptPath = this.resolveScriptPath();
    const pythonCmd = process.env.PYTHON_BIN || 'python';
    const timeoutMs = Number(process.env.PYTHON_ANALYSIS_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
    const input = JSON.stringify({ task, payload });

    return new Promise<T>((resolvePromise, rejectPromise) => {
      const child = spawn(pythonCmd, [scriptPath], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let settled = false;
      let stdout = '';
      let stderr = '';
      let stdoutBytes = 0;
      let stderrBytes = 0;

      const finish = (err: Error | null, result?: T) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) rejectPromise(err);
        else resolvePromise(result as T);
      };

      const timer = setTimeout(() => {
        try {
          child.kill('SIGTERM');
        } catch {
          // ignore kill failure
        }
        this.logger.error(`Python analysis timed out after ${timeoutMs}ms for ${task}`);
        finish(new Error(`Python analysis timed out after ${timeoutMs}ms for ${task}`));
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        stdoutBytes += chunk.length;
        if (stdoutBytes > MAX_STDOUT_BYTES) {
          try {
            child.kill('SIGTERM');
          } catch {
            // ignore
          }
          finish(new Error(`Python analysis output exceeded ${MAX_STDOUT_BYTES} bytes for ${task}`));
          return;
        }
        stdout += chunk.toString('utf8');
      });

      child.stderr.on('data', (chunk: Buffer) => {
        if (stderrBytes < MAX_STDERR_BYTES) {
          const remaining = MAX_STDERR_BYTES - stderrBytes;
          const slice = chunk.subarray(0, remaining);
          stderrBytes += slice.length;
          stderr += slice.toString('utf8');
        }
      });

      child.on('error', (err) => {
        this.logger.error(`Python analysis spawn failed for ${task}: ${err.message}`);
        finish(new Error(`Python analysis process failed to start: ${err.message}`));
      });

      child.on('close', (code) => {
        if (settled) return;
        if (code !== 0) {
          const safeStderr = stderr.slice(0, 512).trim();
          this.logger.error(`Python analysis exited with ${code} for ${task}: ${safeStderr}`);
          finish(new Error(safeStderr || `Python analysis failed with exit code ${code}`));
          return;
        }
        try {
          const parsed = JSON.parse(stdout);
          if (!parsed || typeof parsed !== 'object') {
            throw new Error('Expected JSON object output');
          }
          finish(null, parsed as T);
        } catch (err: any) {
          this.logger.error(`Invalid JSON from analysis/${task}`);
          finish(new Error(`Invalid JSON output from analysis script: ${err?.message || 'parse error'}`));
        }
      });

      child.stdin.write(input);
      child.stdin.end();
    });
  }
}
