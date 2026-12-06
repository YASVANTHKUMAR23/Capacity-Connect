import { Module } from '@nestjs/common';
import { DigiLockerController } from './digilocker.controller';
import { DigiLockerCryptoService } from './digilocker-crypto.service';
import { DigiLockerOidcService } from './digilocker-oidc.service';
import { DigiLockerVerificationService } from './digilocker-verification.service';
import { DigiLockerService } from './digilocker.service';

@Module({
  controllers: [DigiLockerController],
  providers: [
    DigiLockerCryptoService,
    DigiLockerOidcService,
    DigiLockerVerificationService,
    DigiLockerService,
  ],
  exports: [
    DigiLockerCryptoService,
    DigiLockerOidcService,
    DigiLockerVerificationService,
    DigiLockerService,
  ],
})
export class DigiLockerModule {}
