import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Role } from '../../common/interfaces/auth.interface';
import { DigiLockerOidcService } from './digilocker-oidc.service';
import { DigiLockerService } from './digilocker.service';
import {
  ConnectDigiLockerDto,
  DigiLockerCallbackQueryDto,
  VerifyDigiLockerDocumentDto,
} from './dto/digilocker.dto';

@Controller('integrations/digilocker')
export class DigiLockerController {
  constructor(
    private readonly oidcService: DigiLockerOidcService,
    private readonly digiLockerService: DigiLockerService,
  ) {}

  @Post('connect')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async connect(
    @CurrentUser('userId') userId: string,
    @Body() _dto: ConnectDigiLockerDto,
  ) {
    const result = await this.oidcService.initiateAuthorization(userId);
    return {
      success: true,
      data: result,
    };
  }

  @Get('callback')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async callback(
    @Query() query: DigiLockerCallbackQueryDto,
    @Res() res: Response,
  ) {
    const result = await this.oidcService.handleCallback({
      code: query.code,
      state: query.state,
      error: query.error,
      errorDescription: query.error_description,
    });
    return res.redirect(result.redirectTo);
  }

  @Get('status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE)
  async getStatus(@CurrentUser('userId') userId: string) {
    return {
      success: true,
      data: await this.digiLockerService.getStatus(userId),
    };
  }

  @Get('documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE)
  async getDocuments(
    @CurrentUser('userId') userId: string,
    @Query('refresh') refresh?: string,
  ) {
    const shouldRefresh = refresh !== 'false';
    return {
      success: true,
      data: await this.digiLockerService.getDocuments(userId, shouldRefresh),
    };
  }

  @Post('documents/:documentId/select')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE)
  @HttpCode(HttpStatus.OK)
  async selectDocument(
    @CurrentUser('userId') userId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return {
      success: true,
      data: await this.digiLockerService.selectDocument(userId, documentId),
    };
  }

  @Post('documents/:documentId/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async verifyDocument(
    @CurrentUser('userId') userId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() dto: VerifyDigiLockerDocumentDto,
  ) {
    return {
      success: true,
      data: await this.digiLockerService.verifyDocument(
        userId,
        documentId,
        dto?.evidenceId,
      ),
    };
  }

  @Post('disconnect')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE)
  @HttpCode(HttpStatus.OK)
  async disconnect(@CurrentUser('userId') userId: string) {
    await this.oidcService.disconnect(userId);
    return {
      success: true,
      message: 'DigiLocker disconnected and tokens revoked.',
    };
  }

  @Get('verification/:reportId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE, Role.ADMIN)
  async getVerificationReport(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: Role,
    @Param('reportId', ParseUUIDPipe) reportId: string,
  ) {
    return {
      success: true,
      data: await this.digiLockerService.getVerificationReport(
        userId,
        role as any,
        reportId,
      ),
    };
  }

  @Get('documents/:documentId/pdf')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE, Role.ADMIN)
  async downloadDocumentPdf(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: Role,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.digiLockerService.getDocumentPdfBuffer(
      userId,
      role as any,
      documentId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    return res.send(buffer);
  }

  @Get('documents/:documentId/xml')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TRAINEE, Role.ADMIN)
  async downloadDocumentXml(
    @CurrentUser('userId') userId: string,
    @CurrentUser('role') role: Role,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res() res: Response,
  ) {
    const xml = await this.digiLockerService.getDocumentXml(
      userId,
      role as any,
      documentId,
    );
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return res.send(xml);
  }
}
