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

  async runTask<T = any>(task: AnalysisTask, payload: Record<string, any>): Promise<T> {
    const scriptPath = this.resolveScriptPath();
    const pythonCmd = process.env.PYTHON_BIN || 'python';
    const input = JSON.stringify({ task, payload });

    return new Promise<T>((resolvePromise, rejectPromise) => {
      const child = spawn(pythonCmd, [scriptPath], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString('utf8');
      });
      child.on('error', (err) => {
        this.logger.error(`Python analysis spawn failed for ${task}: ${err.message}`);
        rejectPromise(err);
      });
      child.on('close', (code) => {
        if (code !== 0) {
          this.logger.error(`Python analysis exited with ${code} for ${task}: ${stderr}`);
          rejectPromise(new Error(stderr || `Python analysis failed with exit code ${code}`));
          return;
        }
        try {
          resolvePromise(JSON.parse(stdout) as T);
        } catch (err: any) {
          this.logger.error(`Invalid JSON from analysis/${task}: ${stdout}`);
          rejectPromise(new Error(`Invalid JSON output from analysis script: ${err?.message}`));
        }
      });

      child.stdin.write(input);
      child.stdin.end();
    });
  }
}
