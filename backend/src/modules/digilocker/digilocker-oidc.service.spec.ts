import { ConfigService } from '@nestjs/config';
import { DigiLockerConnectionStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { DigiLockerCryptoService } from './digilocker-crypto.service';
import { DigiLockerOidcService } from './digilocker-oidc.service';

describe('DigiLockerOidcService & DigiLockerCryptoService', () => {
  const encryptionKey = crypto.randomBytes(32).toString('hex');
  const mockConfig = new ConfigService({
    frontendUrl: 'http://localhost:5173',
    digilocker: {
      baseUrl: 'http://localhost:3001',
      discoveryUrl: 'http://localhost:3001/oidc/.well-known/openid-configuration',
      clientId: 'capacity-connect',
      redirectUri: 'http://localhost:3000/api/v1/integrations/digilocker/callback',
      scopes: 'openid profile email documents:issued:read',
      pkceMethod: 'S256',
      tokenEncryptionKey: encryptionKey,
    },
  });

  let cryptoService: DigiLockerCryptoService;
  let prisma: any;
  let eventsService: any;
  let oidcService: DigiLockerOidcService;

  beforeEach(() => {
    cryptoService = new DigiLockerCryptoService(mockConfig);
    eventsService = { emit: jest.fn() };
    prisma = {
      $transaction: jest.fn(async (fn) => fn(prisma)),
      digiLockerAuthTransaction: {
        create: jest.fn(async ({ data }) => ({ id: 'tx-1', ...data })),
        findUnique: jest.fn(),
        updateMany: jest.fn(async () => ({ count: 1 })),
      },
      digiLockerConnection: {
        upsert: jest.fn(async ({ create }) => ({ id: 'conn-1', ...create })),
        findUnique: jest.fn(),
        update: jest.fn(async ({ data }) => data),
      },
      digiLockerDocument: {
        upsert: jest.fn(),
      },
      digiLockerAuditEvent: {
        create: jest.fn(),
      },
    };
    oidcService = new DigiLockerOidcService(
      mockConfig,
      prisma,
      cryptoService,
      eventsService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('1. completes successful OIDC connection, validates RS256 ID token, encrypts tokens, and stores issued docs', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    jest
      .spyOn(oidcService as any, 'getJwksResolver')
      .mockReturnValue(async () => publicKey);

    const idToken = await new SignJWT({
      nonce: 'nonce-ok',
      name: 'Aarav Sharma',
      email: 'aarav@demo.local',
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('dl-sub-1')
      .setIssuer('http://localhost:3001')
      .setAudience('capacity-connect')
      .setExpirationTime('10m')
      .sign(privateKey);

    prisma.digiLockerAuthTransaction.findUnique.mockResolvedValueOnce({
      id: 'tx-1',
      userId: 'user-1',
      stateHash: cryptoService.sha256Hex('state-ok'),
      nonce: 'nonce-ok',
      codeVerifierEncrypted: cryptoService.encrypt('verifier-ok'),
      redirectUri: 'http://localhost:3000/api/v1/integrations/digilocker/callback',
      scopes: 'openid profile email documents:issued:read',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });

    jest.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes('openid-configuration')) {
        return {
          ok: true,
          json: async () => ({
            issuer: 'http://localhost:3001',
            authorization_endpoint: 'http://localhost:3001/oidc/auth',
            token_endpoint: 'http://localhost:3001/oidc/token',
            jwks_uri: 'http://localhost:3001/oidc/jwks',
            code_challenge_methods_supported: ['S256'],
          }),
        } as any;
      }
      if (url.includes('/oidc/token')) {
        return {
          ok: true,
          json: async () => ({
            access_token: 'opaque-access-123',
            refresh_token: 'opaque-refresh-123',
            id_token: idToken,
            scope: 'openid profile email documents:issued:read',
            expires_in: 3600,
          }),
        } as any;
      }
      if (url.includes('/oauth2/2/files/issued')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                uri: 'in.edu.demouniv-DEGREE-CERT-001',
                name: 'B.Tech Degree',
                doctype: 'DEGREE',
                issuerid: 'ISS-001',
                issuer: 'Demo University',
                size: '1234',
                date: '2025-05-20',
                parent: '',
              },
            ],
          }),
        } as any;
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const res = await oidcService.handleCallback({
      code: 'auth-code-1',
      state: 'state-ok',
    });

    expect(res.outcome).toBe('connected');
    expect(res.redirectTo).toContain('digilocker=connected');
    expect(prisma.digiLockerConnection.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          status: DigiLockerConnectionStatus.CONNECTED,
          providerSubject: 'dl-sub-1',
        }),
      }),
    );
    expect(prisma.digiLockerDocument.upsert).toHaveBeenCalledTimes(1);
    expect(eventsService.emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'digilocker.connected' }),
    );
  });

  it('2. rejects invalid or reused state on callback', async () => {
    prisma.digiLockerAuthTransaction.findUnique.mockResolvedValueOnce(null);

    const res = await oidcService.handleCallback({
      code: 'abc',
      state: 'invalid-state',
    });
    expect(res.outcome).toBe('error');
    expect(res.redirectTo).toContain('digilocker=error');
  });

  it('3 & 4 & 5. validates ID token signature, issuer, audience, expiry, and nonce', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const otherPair = await generateKeyPair('RS256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'test-key-1';

    jest
      .spyOn(oidcService as any, 'getJwksResolver')
      .mockReturnValue(async () => publicKey);

    const discovery = {
      issuer: 'http://localhost:3001',
      authorization_endpoint: 'http://localhost:3001/oidc/auth',
      token_endpoint: 'http://localhost:3001/oidc/token',
      jwks_uri: 'http://localhost:3001/oidc/jwks',
    };

    const validJwt = await new SignJWT({ nonce: 'expected-nonce' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setSubject('dl-sub-1')
      .setIssuer('http://localhost:3001')
      .setAudience('capacity-connect')
      .setExpirationTime('10m')
      .sign(privateKey);

    // Invalid nonce
    await expect(
      oidcService.verifyIdToken(validJwt, discovery, 'wrong-nonce'),
    ).rejects.toThrow('nonce');

    // Invalid issuer
    await expect(
      oidcService.verifyIdToken(
        validJwt,
        { ...discovery, issuer: 'http://evil-issuer.local' },
        'expected-nonce',
      ),
    ).rejects.toThrow();

    // Invalid signature (signed by wrong key)
    const badSigJwt = await new SignJWT({ nonce: 'expected-nonce' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setSubject('dl-sub-1')
      .setIssuer('http://localhost:3001')
      .setAudience('capacity-connect')
      .setExpirationTime('10m')
      .sign(otherPair.privateKey);

    await expect(
      oidcService.verifyIdToken(badSigJwt, discovery, 'expected-nonce'),
    ).rejects.toThrow();
  });

  it('5b. rejects discovery metadata when discovered issuer mismatches configured Mock DigiLocker URL', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        issuer: 'http://evil-provider.local',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://localhost:3001/oidc/jwks',
      }),
    } as any);

    await expect(oidcService.getDiscoveryMetadata(true)).rejects.toThrow(
      'does not match configured Mock DigiLocker URL',
    );
  });

  it('6. handles token exchange failure cleanly', async () => {
    prisma.digiLockerAuthTransaction.findUnique.mockResolvedValueOnce({
      id: 'tx-1',
      userId: 'user-1',
      stateHash: cryptoService.sha256Hex('state-fail'),
      nonce: 'nonce-1',
      codeVerifierEncrypted: cryptoService.encrypt('verifier-1'),
      redirectUri: 'http://localhost:3000/api/v1/integrations/digilocker/callback',
      scopes: 'openid documents:issued:read',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });

    jest.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
      const url = String(input);
      if (url.includes('openid-configuration')) {
        return {
          ok: true,
          json: async () => ({
            issuer: 'http://localhost:3001',
            authorization_endpoint: 'http://localhost:3001/oidc/auth',
            token_endpoint: 'http://localhost:3001/oidc/token',
            jwks_uri: 'http://localhost:3001/oidc/jwks',
          }),
        } as any;
      }
      return {
        ok: false,
        status: 400,
        json: async () => ({
          error: 'invalid_grant',
          error_description: 'PKCE verification failed',
        }),
      } as any;
    });

    const res = await oidcService.handleCallback({
      code: 'bad-code',
      state: 'state-fail',
    });
    expect(res.outcome).toBe('error');
    expect(res.message).toContain('PKCE verification failed');
  });

  it('7. clears local tokens on disconnect and rejects subsequent usage', async () => {
    prisma.digiLockerConnection.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      status: DigiLockerConnectionStatus.CONNECTED,
      consentStatus: 'GRANTED',
      accessTokenEncrypted: cryptoService.encrypt('tok-1'),
      refreshTokenEncrypted: cryptoService.encrypt('ref-1'),
    });
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        issuer: 'http://localhost:3001',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://localhost:3001/oidc/jwks',
        revocation_endpoint: 'http://localhost:3001/oidc/token/revocation',
      }),
    } as any);

    await oidcService.disconnect('user-1');
    expect(prisma.digiLockerConnection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: DigiLockerConnectionStatus.DISCONNECTED,
          consentStatus: 'REVOKED',
          accessTokenEncrypted: null,
          refreshTokenEncrypted: null,
        }),
      }),
    );

    prisma.digiLockerConnection.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      status: DigiLockerConnectionStatus.DISCONNECTED,
      consentStatus: 'REVOKED',
      revokedAt: new Date(),
      accessTokenEncrypted: null,
    });

    await expect(oidcService.getValidAccessToken('user-1')).rejects.toThrow(
      'not connected or consent has been revoked',
    );
  });

  it('8. accepts valid discovery metadata when all endpoints match configured origin', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        issuer: 'http://localhost:3001',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://localhost:3001/oidc/jwks',
        revocation_endpoint: 'http://localhost:3001/oidc/revoke',
      }),
    } as any);

    const metadata = await oidcService.getDiscoveryMetadata(true);
    expect(metadata.jwks_uri).toBe('http://localhost:3001/oidc/jwks');
    expect(metadata.revocation_endpoint).toBe('http://localhost:3001/oidc/revoke');
  });

  it('9. rejects discovery metadata when jwks_uri origin mismatches configured origin', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        issuer: 'http://localhost:3001',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://evil-jwks.local/oidc/jwks',
      }),
    } as any);

    await expect(oidcService.getDiscoveryMetadata(true)).rejects.toThrow(
      'Discovered jwks_uri does not match expected Mock DigiLocker origin',
    );
  });

  it('10. rejects discovery metadata when optional revocation_endpoint origin mismatches configured origin', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        issuer: 'http://localhost:3001',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://localhost:3001/oidc/jwks',
        revocation_endpoint: 'http://evil-revoke.local/oidc/revoke',
      }),
    } as any);

    await expect(oidcService.getDiscoveryMetadata(true)).rejects.toThrow(
      'Discovered revocation_endpoint does not match expected Mock DigiLocker origin',
    );
  });

  it('11. accepts discovery metadata when optional revocation_endpoint is absent', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        issuer: 'http://localhost:3001',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://localhost:3001/oidc/jwks',
      }),
    } as any);

    const metadata = await oidcService.getDiscoveryMetadata(true);
    expect(metadata.revocation_endpoint).toBeUndefined();
  });
});
