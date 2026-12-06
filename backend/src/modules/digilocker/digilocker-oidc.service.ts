import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DigiLockerConnectionStatus } from '@prisma/client';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { PrismaService } from '../../database/prisma.service';
import { EventsService } from '../events/events.service';
import { DigiLockerCryptoService } from './digilocker-crypto.service';

export interface OidcDiscoveryMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  revocation_endpoint?: string;
  code_challenge_methods_supported?: string[];
  scopes_supported?: string[];
}

export interface IssuedFileItem {
  name: string;
  type: string;
  size: string;
  date: string;
  parent: string;
  mime?: string[];
  uri: string;
  doctype: string;
  description?: string;
  issuerid: string;
  issuer: string;
  certificateId?: string;
  status?: string;
}

@Injectable()
export class DigiLockerOidcService {
  private readonly logger = new Logger(DigiLockerOidcService.name);
  private cachedDiscovery: {
    metadata: OidcDiscoveryMetadata;
    fetchedAt: number;
  } | null = null;
  private jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly crypto: DigiLockerCryptoService,
    private readonly eventsService: EventsService,
  ) {}

  private getConfig() {
    const baseUrl =
      this.configService.get<string>('digilocker.baseUrl') ||
      'http://localhost:3001';
    const discoveryUrl =
      this.configService.get<string>('digilocker.discoveryUrl') ||
      `${baseUrl}/oidc/.well-known/openid-configuration`;
    const clientId =
      this.configService.get<string>('digilocker.clientId') ||
      'capacity-connect';
    const clientSecret = this.configService.get<string>(
      'digilocker.clientSecret',
    );
    const redirectUri =
      this.configService.get<string>('digilocker.redirectUri') ||
      'http://localhost:3000/api/v1/integrations/digilocker/callback';
    const scopes =
      this.configService.get<string>('digilocker.scopes') ||
      'openid profile email documents:issued:read';
    const pkceMethod =
      this.configService.get<string>('digilocker.pkceMethod') || 'S256';
    const frontendUrl =
      this.configService.get<string>('frontendUrl') || 'http://localhost:5173';

    return {
      baseUrl,
      discoveryUrl,
      clientId,
      clientSecret,
      redirectUri,
      scopes,
      pkceMethod,
      frontendUrl,
    };
  }

  private validateRedirectUri(uri: string): string {
    const { redirectUri } = this.getConfig();
    if (!uri || uri !== redirectUri) {
      throw new BadRequestException(
        'Redirect URI does not match the registered Capacity Connect callback allowlist.',
      );
    }
    return uri;
  }

  async getDiscoveryMetadata(forceRefresh = false): Promise<OidcDiscoveryMetadata> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.cachedDiscovery &&
      now - this.cachedDiscovery.fetchedAt < 5 * 60 * 1000
    ) {
      return this.cachedDiscovery.metadata;
    }

    const { baseUrl, discoveryUrl } = this.getConfig();
    let res: Response;
    try {
      res = await fetch(discoveryUrl, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err: any) {
      this.logger.error(`Failed to reach DigiLocker discovery endpoint: ${err?.message}`);
      throw new BadRequestException(
        'Unable to reach Mock DigiLocker discovery endpoint.',
      );
    }

    if (!res.ok) {
      throw new BadRequestException(
        `Mock DigiLocker discovery returned HTTP ${res.status}.`,
      );
    }

    let metadata: OidcDiscoveryMetadata;
    try {
      metadata = (await res.json()) as OidcDiscoveryMetadata;
    } catch {
      throw new BadRequestException(
        'Mock DigiLocker discovery returned invalid JSON metadata.',
      );
    }

    if (
      !metadata?.issuer ||
      !metadata.authorization_endpoint ||
      !metadata.token_endpoint ||
      !metadata.jwks_uri
    ) {
      throw new BadRequestException(
        'Mock DigiLocker discovery metadata is missing required OIDC endpoints.',
      );
    }

    const discoveredIssuer = metadata.issuer.replace(/\/+$/, '');
    const expectedIssuer = baseUrl.replace(/\/+$/, '');
    if (discoveredIssuer !== expectedIssuer) {
      throw new BadRequestException(
        `Discovered OIDC issuer '${discoveredIssuer}' does not match configured Mock DigiLocker URL '${expectedIssuer}'.`,
      );
    }

    const expectedOrigin = new URL(expectedIssuer).origin;
    const endpointsToValidate: Array<[string, string]> = [
      ['authorization_endpoint', metadata.authorization_endpoint],
      ['token_endpoint', metadata.token_endpoint],
      ['jwks_uri', metadata.jwks_uri],
    ];
    if (metadata.revocation_endpoint) {
      endpointsToValidate.push([
        'revocation_endpoint',
        metadata.revocation_endpoint,
      ]);
    }

    for (const [name, endpointUrl] of endpointsToValidate) {
      let endpointOrigin: string;
      try {
        endpointOrigin = new URL(endpointUrl).origin;
      } catch {
        throw new BadRequestException(
          `Discovered ${name} is not a valid URL.`,
        );
      }
      if (endpointOrigin !== expectedOrigin) {
        throw new BadRequestException(
          `Discovered ${name} does not match expected Mock DigiLocker origin.`,
        );
      }
    }

    if (
      metadata.code_challenge_methods_supported &&
      !metadata.code_challenge_methods_supported.includes('S256')
    ) {
      throw new BadRequestException(
        'Mock DigiLocker provider does not advertise PKCE S256 support.',
      );
    }

    this.cachedDiscovery = { metadata, fetchedAt: now };
    return metadata;
  }

  protected getJwksResolver(jwksUri: string) {
    let resolver = this.jwksCache.get(jwksUri);
    if (!resolver) {
      resolver = createRemoteJWKSet(new URL(jwksUri));
      this.jwksCache.set(jwksUri, resolver);
    }
    return resolver;
  }

  async verifyIdToken(
    idToken: string,
    discovery: OidcDiscoveryMetadata,
    expectedNonce: string,
  ): Promise<Record<string, any>> {
    const { clientId } = this.getConfig();
    const jwks = this.getJwksResolver(discovery.jwks_uri);
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer: discovery.issuer,
      audience: clientId,
    });

    if (!payload.sub || typeof payload.sub !== 'string') {
      throw new UnauthorizedException('ID token is missing subject (sub) claim.');
    }
    if (payload.nonce !== expectedNonce) {
      throw new UnauthorizedException('ID token nonce validation failed.');
    }

    return payload as Record<string, any>;
  }

  async initiateAuthorization(userId: string): Promise<{
    authorizationUrl: string;
    transactionId: string;
  }> {
    const config = this.getConfig();
    const redirectUri = this.validateRedirectUri(config.redirectUri);
    const discovery = await this.getDiscoveryMetadata();

    const state = this.crypto.generateRandomToken(32);
    const stateHash = this.crypto.sha256Hex(state);
    const nonce = this.crypto.generateRandomToken(32);
    const codeVerifier = this.crypto.generateRandomToken(48);
    const codeChallenge = this.crypto.computePkceS256Challenge(codeVerifier);
    const codeVerifierEncrypted = this.crypto.encrypt(codeVerifier);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const tx = await this.prisma.$transaction(async (prisma) => {
      const createdTx = await prisma.digiLockerAuthTransaction.create({
        data: {
          userId,
          stateHash,
          nonce,
          codeVerifierEncrypted,
          redirectUri,
          scopes: config.scopes,
          expiresAt,
        },
      });

      await prisma.digiLockerConnection.upsert({
        where: { userId },
        create: {
          userId,
          status: DigiLockerConnectionStatus.CONNECTING,
          consentStatus: 'PENDING',
          lastError: null,
        },
        update: {
          status: DigiLockerConnectionStatus.CONNECTING,
          consentStatus: 'PENDING',
          lastError: null,
        },
      });

      await prisma.digiLockerAuditEvent.create({
        data: {
          userId,
          action: 'AUTHORIZATION_INITIATED',
          status: 'PENDING',
          details: { transactionId: createdTx.id, scopes: config.scopes },
        },
      });

      return createdTx;
    });

    const authUrl = new URL(discovery.authorization_endpoint);
    authUrl.searchParams.set('client_id', config.clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', config.scopes);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('nonce', nonce);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    return {
      authorizationUrl: authUrl.toString(),
      transactionId: tx.id,
    };
  }

  async handleCallback(params: {
    code?: string;
    state?: string;
    error?: string;
    errorDescription?: string;
  }): Promise<{
    outcome: 'connected' | 'denied' | 'error';
    redirectTo: string;
    userId?: string;
    message?: string;
  }> {
    const config = this.getConfig();
    const buildFrontendRedirect = (status: string, reason?: string) => {
      const url = new URL('/trainee-setup', config.frontendUrl);
      url.searchParams.set('digilocker', status);
      if (reason) {
        url.searchParams.set('reason', reason);
      }
      return url.toString();
    };

    if (!params.state) {
      return {
        outcome: 'error',
        redirectTo: buildFrontendRedirect('error', 'Missing OAuth state parameter.'),
        message: 'Missing OAuth state parameter.',
      };
    }

    const stateHash = this.crypto.sha256Hex(params.state);
    const now = new Date();

    // Atomic one-time transaction lookup & consumption
    const tx = await this.prisma.$transaction(async (prisma) => {
      const found = await prisma.digiLockerAuthTransaction.findUnique({
        where: { stateHash },
      });
      if (!found || found.usedAt || found.expiresAt <= now) {
        return null;
      }
      const updated = await prisma.digiLockerAuthTransaction.updateMany({
        where: { id: found.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (updated.count !== 1) {
        return null;
      }
      return found;
    });

    if (!tx) {
      return {
        outcome: 'error',
        redirectTo: buildFrontendRedirect(
          'error',
          'Authorization state is invalid, expired, or already used.',
        ),
        message: 'Authorization state is invalid, expired, or already used.',
      };
    }

    if (params.error) {
      const isDenied = params.error === 'access_denied';
      const errMsg = params.errorDescription || params.error;
      await this.prisma.$transaction(async (prisma) => {
        await prisma.digiLockerConnection.upsert({
          where: { userId: tx.userId },
          create: {
            userId: tx.userId,
            status: isDenied
              ? DigiLockerConnectionStatus.CONSENT_REVOKED
              : DigiLockerConnectionStatus.ERROR,
            consentStatus: isDenied ? 'DENIED' : 'ERROR',
            lastError: errMsg,
          },
          update: {
            status: isDenied
              ? DigiLockerConnectionStatus.CONSENT_REVOKED
              : DigiLockerConnectionStatus.ERROR,
            consentStatus: isDenied ? 'DENIED' : 'ERROR',
            lastError: errMsg,
          },
        });
        await prisma.digiLockerAuditEvent.create({
          data: {
            userId: tx.userId,
            action: isDenied ? 'CONSENT_DENIED' : 'AUTHORIZATION_ERROR',
            status: 'FAILED',
            details: { error: params.error, description: errMsg },
          },
        });
      });

      return {
        outcome: isDenied ? 'denied' : 'error',
        userId: tx.userId,
        redirectTo: buildFrontendRedirect(isDenied ? 'denied' : 'error', errMsg),
        message: errMsg,
      };
    }

    if (!params.code) {
      await this.recordCallbackError(tx.userId, 'Missing authorization code.');
      return {
        outcome: 'error',
        userId: tx.userId,
        redirectTo: buildFrontendRedirect('error', 'Missing authorization code.'),
        message: 'Missing authorization code.',
      };
    }

    try {
      this.validateRedirectUri(tx.redirectUri);
      const discovery = await this.getDiscoveryMetadata();
      const codeVerifier = this.crypto.decrypt(tx.codeVerifierEncrypted);

      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: tx.redirectUri,
        client_id: config.clientId,
        code_verifier: codeVerifier,
      });
      if (config.clientSecret) {
        form.set('client_secret', config.clientSecret);
      }

      const tokenRes = await fetch(discovery.token_endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(10_000),
      });

      const tokenJson = (await tokenRes.json().catch(() => ({}))) as Record<
        string,
        any
      >;

      if (!tokenRes.ok || !tokenJson.access_token || !tokenJson.id_token) {
        const msg =
          tokenJson.error_description ||
          tokenJson.error ||
          `Token exchange failed (HTTP ${tokenRes.status}).`;
        await this.recordCallbackError(tx.userId, msg);
        return {
          outcome: 'error',
          userId: tx.userId,
          redirectTo: buildFrontendRedirect('error', msg),
          message: msg,
        };
      }

      const idClaims = await this.verifyIdToken(
        tokenJson.id_token,
        discovery,
        tx.nonce,
      );

      const grantedScopes = String(tokenJson.scope || tx.scopes);
      if (!grantedScopes.split(/\s+/).includes('documents:issued:read')) {
        const msg =
          'DigiLocker consent did not grant documents:issued:read permission.';
        await this.recordCallbackError(tx.userId, msg);
        return {
          outcome: 'error',
          userId: tx.userId,
          redirectTo: buildFrontendRedirect('error', msg),
          message: msg,
        };
      }

      const expiresInSec = Number(tokenJson.expires_in || 3600);
      const tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000);
      const accessTokenEncrypted = this.crypto.encrypt(tokenJson.access_token);
      const refreshTokenEncrypted = tokenJson.refresh_token
        ? this.crypto.encrypt(tokenJson.refresh_token)
        : null;

      const issuedItems = await this.fetchIssuedDocumentsFromProvider(
        tokenJson.access_token,
      );

      await this.prisma.$transaction(async (prisma) => {
        const connection = await prisma.digiLockerConnection.upsert({
          where: { userId: tx.userId },
          create: {
            userId: tx.userId,
            status: DigiLockerConnectionStatus.CONNECTED,
            providerSubject: String(idClaims.sub),
            providerName: idClaims.name ? String(idClaims.name) : null,
            providerEmail: idClaims.email ? String(idClaims.email) : null,
            grantedScopes,
            consentStatus: 'GRANTED',
            accessTokenEncrypted,
            refreshTokenEncrypted,
            idTokenClaims: idClaims,
            tokenExpiresAt,
            lastError: null,
            connectedAt: new Date(),
            revokedAt: null,
          },
          update: {
            status: DigiLockerConnectionStatus.CONNECTED,
            providerSubject: String(idClaims.sub),
            providerName: idClaims.name ? String(idClaims.name) : null,
            providerEmail: idClaims.email ? String(idClaims.email) : null,
            grantedScopes,
            consentStatus: 'GRANTED',
            accessTokenEncrypted,
            refreshTokenEncrypted,
            idTokenClaims: idClaims,
            tokenExpiresAt,
            lastError: null,
            connectedAt: new Date(),
            revokedAt: null,
          },
        });

        await this.upsertDocumentsTx(prisma, tx.userId, connection.id, issuedItems);

        await prisma.digiLockerAuditEvent.create({
          data: {
            userId: tx.userId,
            action: 'CONNECTION_ESTABLISHED',
            status: 'SUCCESS',
            details: {
              providerSubject: idClaims.sub,
              documentsCount: issuedItems.length,
              scopes: grantedScopes,
            },
          },
        });
      });

      this.eventsService.emit({
        type: 'digilocker.connected',
        entityId: tx.userId,
        targetUserIds: [tx.userId],
        targetRoles: ['ADMIN'],
      });

      return {
        outcome: 'connected',
        userId: tx.userId,
        redirectTo: buildFrontendRedirect('connected'),
      };
    } catch (err: any) {
      const msg = err?.message || 'DigiLocker OIDC validation failed.';
      this.logger.warn(`DigiLocker callback failed for user ${tx.userId}: ${msg}`);
      await this.recordCallbackError(tx.userId, msg);
      return {
        outcome: 'error',
        userId: tx.userId,
        redirectTo: buildFrontendRedirect('error', msg),
        message: msg,
      };
    }
  }

  private async recordCallbackError(userId: string, message: string) {
    await this.prisma.$transaction(async (prisma) => {
      await prisma.digiLockerConnection.upsert({
        where: { userId },
        create: {
          userId,
          status: DigiLockerConnectionStatus.ERROR,
          consentStatus: 'ERROR',
          lastError: message,
        },
        update: {
          status: DigiLockerConnectionStatus.ERROR,
          consentStatus: 'ERROR',
          lastError: message,
        },
      });
      await prisma.digiLockerAuditEvent.create({
        data: {
          userId,
          action: 'OIDC_CALLBACK_ERROR',
          status: 'FAILED',
          details: { message },
        },
      });
    });
  }

  async fetchIssuedDocumentsFromProvider(
    accessToken: string,
  ): Promise<IssuedFileItem[]> {
    const { baseUrl } = this.getConfig();
    const url = new URL('/oauth2/2/files/issued', baseUrl);
    url.searchParams.set('limit', '100');

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 401 || res.status === 403) {
      throw new UnauthorizedException(
        'DigiLocker access token is invalid, expired, or lacks required scope.',
      );
    }
    if (!res.ok) {
      throw new BadRequestException(
        `Failed to fetch issued documents from Mock DigiLocker (HTTP ${res.status}).`,
      );
    }

    const body = (await res.json()) as { items?: IssuedFileItem[] };
    return Array.isArray(body.items) ? body.items : [];
  }

  private async upsertDocumentsTx(
    prisma: any,
    userId: string,
    connectionId: string,
    items: IssuedFileItem[],
  ) {
    for (const item of items) {
      await prisma.digiLockerDocument.upsert({
        where: {
          userId_providerUri: {
            userId,
            providerUri: item.uri,
          },
        },
        create: {
          userId,
          connectionId,
          providerUri: item.uri,
          certificateId: item.certificateId || null,
          name: item.name,
          doctype: item.doctype,
          description: item.description || null,
          issuerId: item.issuerid,
          issuerName: item.issuer,
          issueDate: item.date || null,
          providerStatus: item.status || 'ISSUED',
          mimeTypes: Array.isArray(item.mime) ? item.mime : [],
          fileSize: item.size ? String(item.size) : null,
        },
        update: {
          connectionId,
          certificateId: item.certificateId || null,
          name: item.name,
          doctype: item.doctype,
          description: item.description || null,
          issuerId: item.issuerid,
          issuerName: item.issuer,
          issueDate: item.date || null,
          providerStatus: item.status || 'ISSUED',
          mimeTypes: Array.isArray(item.mime) ? item.mime : [],
          fileSize: item.size ? String(item.size) : null,
        },
      });
    }
  }

  async syncIssuedDocuments(userId: string) {
    const { accessToken, connection } = await this.getValidAccessToken(userId);
    const items = await this.fetchIssuedDocumentsFromProvider(accessToken);
    await this.prisma.$transaction(async (prisma) => {
      await this.upsertDocumentsTx(prisma, userId, connection.id, items);
    });
    return this.prisma.digiLockerDocument.findMany({
      where: { userId },
      orderBy: [{ isSelected: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async getValidAccessToken(userId: string): Promise<{
    accessToken: string;
    connection: any;
  }> {
    const connection = await this.prisma.digiLockerConnection.findUnique({
      where: { userId },
    });

    if (
      !connection ||
      connection.status !== DigiLockerConnectionStatus.CONNECTED ||
      connection.consentStatus !== 'GRANTED' ||
      connection.revokedAt ||
      !connection.accessTokenEncrypted
    ) {
      throw new UnauthorizedException(
        'DigiLocker is not connected or consent has been revoked.',
      );
    }

    const now = new Date();
    const isExpired =
      connection.tokenExpiresAt &&
      connection.tokenExpiresAt.getTime() <= now.getTime() + 15_000;

    if (!isExpired) {
      return {
        accessToken: this.crypto.decrypt(connection.accessTokenEncrypted),
        connection,
      };
    }

    // Attempt refresh if supported and refresh_token is stored
    if (connection.refreshTokenEncrypted) {
      try {
        const discovery = await this.getDiscoveryMetadata();
        const config = this.getConfig();
        const refreshToken = this.crypto.decrypt(connection.refreshTokenEncrypted);
        const form = new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: config.clientId,
        });
        if (config.clientSecret) {
          form.set('client_secret', config.clientSecret);
        }

        const res = await fetch(discovery.token_endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
          signal: AbortSignal.timeout(10_000),
        });
        if (res.ok) {
          const json = (await res.json()) as Record<string, any>;
          if (json.access_token) {
            const newExpires = new Date(
              Date.now() + Number(json.expires_in || 3600) * 1000,
            );
            const updated = await this.prisma.digiLockerConnection.update({
              where: { userId },
              data: {
                accessTokenEncrypted: this.crypto.encrypt(json.access_token),
                refreshTokenEncrypted: json.refresh_token
                  ? this.crypto.encrypt(json.refresh_token)
                  : connection.refreshTokenEncrypted,
                tokenExpiresAt: newExpires,
              },
            });
            return {
              accessToken: json.access_token,
              connection: updated,
            };
          }
        }
      } catch (err: any) {
        this.logger.warn(`DigiLocker refresh failed for user ${userId}: ${err?.message}`);
      }
    }

    await this.prisma.digiLockerConnection.update({
      where: { userId },
      data: {
        status: DigiLockerConnectionStatus.AUTHENTICATION_REQUIRED,
        accessTokenEncrypted: null,
        refreshTokenEncrypted: null,
        lastError: 'DigiLocker access token expired. Please reconnect.',
      },
    });
    throw new UnauthorizedException(
      'DigiLocker access token has expired. Please reconnect your DigiLocker account.',
    );
  }

  async disconnect(userId: string): Promise<void> {
    const connection = await this.prisma.digiLockerConnection.findUnique({
      where: { userId },
    });
    if (!connection) {
      return;
    }

    // Attempt provider-side revocation if endpoint is advertised
    try {
      const discovery = await this.getDiscoveryMetadata();
      const config = this.getConfig();
      if (discovery.revocation_endpoint) {
        for (const [encrypted, hint] of [
          [connection.accessTokenEncrypted, 'access_token'],
          [connection.refreshTokenEncrypted, 'refresh_token'],
        ] as const) {
          if (!encrypted) continue;
          const raw = this.crypto.decrypt(encrypted);
          const form = new URLSearchParams({
            token: raw,
            token_type_hint: hint,
            client_id: config.clientId,
          });
          if (config.clientSecret) {
            form.set('client_secret', config.clientSecret);
          }
          await fetch(discovery.revocation_endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
            signal: AbortSignal.timeout(10_000),
          }).catch(() => undefined);
        }
      }
    } catch {
      // Proceed with local revocation/cleanup even if provider is unreachable
    }

    await this.prisma.$transaction(async (prisma) => {
      await prisma.digiLockerConnection.update({
        where: { userId },
        data: {
          status: DigiLockerConnectionStatus.DISCONNECTED,
          consentStatus: 'REVOKED',
          accessTokenEncrypted: null,
          refreshTokenEncrypted: null,
          revokedAt: new Date(),
          lastError: null,
        },
      });
      await prisma.digiLockerAuditEvent.create({
        data: {
          userId,
          action: 'CONNECTION_DISCONNECTED',
          status: 'SUCCESS',
        },
      });
    });

    this.eventsService.emit({
      type: 'digilocker.disconnected',
      entityId: userId,
      targetUserIds: [userId],
      targetRoles: ['ADMIN'],
    });
  }
}
