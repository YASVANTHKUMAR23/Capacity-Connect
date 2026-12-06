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

  it('encrypts and decrypts tokens with AES-256-GCM and computes PKCE S256', () => {
    const encrypted = cryptoService.encrypt('secret-opaque-token');
    expect(encrypted).not.toContain('secret-opaque-token');
    expect(cryptoService.decrypt(encrypted)).toBe('secret-opaque-token');

    const verifier = 'sample_verifier_string_12345678901234567890123';
    const challenge = cryptoService.computePkceS256Challenge(verifier);
    expect(challenge).toBe(
      crypto.createHash('sha256').update(verifier).digest('base64url'),
    );
  });

  it('initiates OIDC authorization using discovery metadata with state, nonce, and PKCE S256', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        issuer: 'http://localhost:3001',
        authorization_endpoint: 'http://localhost:3001/oidc/auth',
        token_endpoint: 'http://localhost:3001/oidc/token',
        jwks_uri: 'http://localhost:3001/oidc/jwks',
        code_challenge_methods_supported: ['S256'],
      }),
    } as any);

    const res = await oidcService.initiateAuthorization('user-1');
    const url = new URL(res.authorizationUrl);

    expect(url.origin + url.pathname).toBe('http://localhost:3001/oidc/auth');
    expect(url.searchParams.get('client_id')).toBe('capacity-connect');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('nonce')).toBeTruthy();
    expect(prisma.digiLockerAuthTransaction.create).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid or reused state on callback', async () => {
    prisma.digiLockerAuthTransaction.findUnique.mockResolvedValueOnce(null);

    const res = await oidcService.handleCallback({
      code: 'abc',
      state: 'invalid-state',
    });
    expect(res.outcome).toBe('error');
    expect(res.redirectTo).toContain('digilocker=error');
  });

  it('handles consent denial (access_denied) cleanly', async () => {
    prisma.digiLockerAuthTransaction.findUnique.mockResolvedValueOnce({
      id: 'tx-1',
      userId: 'user-1',
      stateHash: cryptoService.sha256Hex('st-deny'),
      nonce: 'nn-1',
      codeVerifierEncrypted: cryptoService.encrypt('verifier'),
      redirectUri: 'http://localhost:3000/api/v1/integrations/digilocker/callback',
      scopes: 'openid documents:issued:read',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });

    const res = await oidcService.handleCallback({
      state: 'st-deny',
      error: 'access_denied',
      errorDescription: 'User denied consent',
    });
    expect(res.outcome).toBe('denied');
    expect(res.redirectTo).toContain('digilocker=denied');
  });

  it('validates RS256 ID token signature, issuer, audience, expiry, and nonce', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = await exportJWK(publicKey);
    jwk.kid = 'test-key-1';
    jwk.use = 'sig';
    jwk.alg = 'RS256';

    jest
      .spyOn(oidcService as any, 'getJwksResolver')
      .mockReturnValue(async () => publicKey);

    const discovery = {
      issuer: 'http://localhost:3001',
      authorization_endpoint: 'http://localhost:3001/oidc/auth',
      token_endpoint: 'http://localhost:3001/oidc/token',
      jwks_uri: 'http://localhost:3001/oidc/jwks',
    };

    const validJwt = await new SignJWT({
      nonce: 'expected-nonce',
      name: 'Aarav Sharma',
      email: 'aarav@demo.local',
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setSubject('dl-sub-1')
      .setIssuer('http://localhost:3001')
      .setAudience('capacity-connect')
      .setExpirationTime('10m')
      .sign(privateKey);

    const verified = await oidcService.verifyIdToken(
      validJwt,
      discovery,
      'expected-nonce',
    );
    expect(verified.sub).toBe('dl-sub-1');

    // Wrong nonce must fail
    await expect(
      oidcService.verifyIdToken(validJwt, discovery, 'wrong-nonce'),
    ).rejects.toThrow('nonce');

    // Wrong issuer must fail
    await expect(
      oidcService.verifyIdToken(
        validJwt,
        { ...discovery, issuer: 'http://evil-issuer.local' },
        'expected-nonce',
      ),
    ).rejects.toThrow();

    // Expired ID token must fail
    const expiredJwt = await new SignJWT({ nonce: 'expected-nonce' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setSubject('dl-sub-1')
      .setIssuer('http://localhost:3001')
      .setAudience('capacity-connect')
      .setExpirationTime(Math.floor(Date.now() / 1000) - 300)
      .sign(privateKey);

    await expect(
      oidcService.verifyIdToken(expiredJwt, discovery, 'expected-nonce'),
    ).rejects.toThrow();
  });

  it('rejects token usage when consent is revoked or expired and revokes tokens on disconnect', async () => {
    prisma.digiLockerConnection.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      status: DigiLockerConnectionStatus.CONSENT_REVOKED,
      consentStatus: 'REVOKED',
      revokedAt: new Date(),
      accessTokenEncrypted: cryptoService.encrypt('tok-1'),
    });

    await expect(oidcService.getValidAccessToken('user-1')).rejects.toThrow(
      'not connected or consent has been revoked',
    );

    // Disconnect revokes and clears encrypted tokens
    prisma.digiLockerConnection.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      status: DigiLockerConnectionStatus.CONNECTED,
      consentStatus: 'GRANTED',
      accessTokenEncrypted: cryptoService.encrypt('tok-1'),
      refreshTokenEncrypted: null,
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
        }),
      }),
    );
  });
});
