import { IsOptional, IsString, IsUUID } from 'class-validator';

export class ConnectDigiLockerDto {
  @IsOptional()
  @IsString()
  evidenceId?: string;
}

export class VerifyDigiLockerDocumentDto {
  @IsOptional()
  @IsUUID()
  evidenceId?: string;
}

export class DigiLockerCallbackQueryDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  error?: string;

  @IsOptional()
  @IsString()
  error_description?: string;
}
