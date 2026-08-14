import { UnauthorizedException } from "@nestjs/common";
import * as argon2 from "argon2";
import { AuthService } from "./auth.service";

describe("AuthService", () => {
  const config = {
    getOrThrow: (key: string) => `${key}-with-at-least-thirty-two-characters`,
    get: (_key: string, fallback: string) => fallback
  };

  it("menolak login dengan password salah tanpa mengembalikan detail sensitif", async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "user-1",
          email: "admin@example.com",
          passwordHash: await argon2.hash("Correct123"),
          status: "ACTIVE",
          deletedAt: null
        })
      },
      loginHistory: { create: jest.fn().mockResolvedValue({}) }
    };
    const audit = { record: jest.fn().mockResolvedValue({}) };
    const service = new AuthService(
      prisma as never,
      {} as never,
      config as never,
      audit as never,
      { enqueuePasswordResetEmail: jest.fn() } as never
    );
    await expect(
      service.login({ email: "admin@example.com", password: "Wrong123" }, {})
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.loginHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ success: false }) })
    );
  });

  it("merotasi refresh token dan menolak token lama saat digunakan kembali", async () => {
    const oldToken = "old-refresh-token";
    let storedHash = await argon2.hash(oldToken);
    const session = {
      id: "session-1",
      userId: "user-1",
      refreshTokenHash: storedHash,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: "user-1",
        email: "admin@example.com",
        isSuperAdmin: false
      }
    };
    const prisma = {
      userSession: {
        findUnique: jest.fn().mockImplementation(() =>
          Promise.resolve({ ...session, refreshTokenHash: storedHash })
        ),
        update: jest.fn().mockImplementation(({ data }) => {
          storedHash = data.refreshTokenHash;
          return Promise.resolve({});
        })
      },
      platformUserRole: { findMany: jest.fn().mockResolvedValue([]) }
    };
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: "user-1",
        sessionId: "session-1",
        email: "admin@example.com",
        isSuperAdmin: false
      }),
      signAsync: jest
        .fn()
        .mockResolvedValueOnce("new-access-token")
        .mockResolvedValueOnce("new-refresh-token")
    };
    const service = new AuthService(
      prisma as never,
      jwt as never,
      config as never,
      { record: jest.fn() } as never,
      { enqueuePasswordResetEmail: jest.fn() } as never
    );
    await expect(service.refresh(oldToken)).resolves.toEqual({
      accessToken: "new-access-token",
      refreshToken: "new-refresh-token"
    });
    await expect(service.refresh(oldToken)).rejects.toThrow(UnauthorizedException);
  });

  it("mencabut sesi milik user dan membuat audit log", async () => {
    const prisma = {
      userSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: "session-1",
          userId: "user-1"
        }),
        update: jest.fn().mockResolvedValue({})
      }
    };
    const audit = { record: jest.fn().mockResolvedValue({}) };
    const service = new AuthService(
      prisma as never,
      {} as never,
      config as never,
      audit as never,
      { enqueuePasswordResetEmail: jest.fn() } as never
    );

    await service.revokeSession("user-1", "session-1");

    expect(prisma.userSession.update).toHaveBeenCalledWith({
      where: { id: "session-1" },
      data: { revokedAt: expect.any(Date) }
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "AUTH_SESSION_REVOKED" })
    );
  });

  it("membuat token reset ter-hash dan mengirim email reset", async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "user-1",
          email: "user@example.com",
          fullName: "User EDSIS"
        })
      },
      passwordResetToken: {
        create: jest.fn().mockResolvedValue({})
      }
    };
    const audit = { record: jest.fn().mockResolvedValue({}) };
    const emailQueue = { enqueuePasswordResetEmail: jest.fn().mockResolvedValue({}) };
    const service = new AuthService(
      prisma as never,
      {} as never,
      {
        ...config,
        getOrThrow: (key: string) =>
          key === "APP_URL"
            ? "http://localhost:3001"
            : `${key}-with-at-least-thirty-two-characters`
      } as never,
      audit as never,
      emailQueue as never
    );

    await service.forgotPassword("user@example.com");

    expect(prisma.passwordResetToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date)
      })
    });
    expect(emailQueue.enqueuePasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient: "user@example.com",
        resetUrl: expect.stringContaining("/reset-password?token=")
      })
    );
  });
});
