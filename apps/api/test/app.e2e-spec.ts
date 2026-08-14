import { type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import * as argon2 from "argon2";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import {
  type E2eDatabase,
  setupE2eDatabase
} from "./helpers/e2e-database";

describe("EDSIS API (e2e)", () => {
  let app: INestApplication;
  let database: E2eDatabase;
  let tenantAdminToken: string;
  const tenantSlug = "e2e-school";

  beforeAll(async () => {
    database = await setupE2eDatabase();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    await seedTenantUserFixture();
    tenantAdminToken = await login("tenant.admin@example.com", "TenantAdmin123");
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await database.cleanup();
  });

  it("mengecek health endpoint dengan response envelope", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/health")
      .expect(200);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: true,
        message: "Layanan EDSIS berjalan",
        data: expect.objectContaining({ status: "ok" })
      })
    );
  });

  it("mengecek readiness dan metrics endpoint", async () => {
    const ready = await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(200);

    expect(ready.body.data).toEqual(
      expect.objectContaining({
        status: "ready",
        checks: { database: "ok", redis: "ok" }
      })
    );

    const metrics = await request(app.getHttpServer())
      .get("/api/v1/metrics")
      .expect(200);

    expect(metrics.text).toContain("edsis_http_requests_total");
  });

  it("menolak login invalid dengan response generik", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "e2e.admin@example.com", password: "Wrong123" })
      .expect(401);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        message: "Email atau password tidak valid"
      })
    );
  });

  it("login, membaca profil, dan refresh token", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "e2e.admin@example.com", password: "E2eAdmin123" })
      .expect(200);

    expect(login.body.data.accessToken).toEqual(expect.any(String));
    expect(login.headers["set-cookie"]).toBeDefined();

    const accessToken = login.body.data.accessToken as string;
    const cookies = login.headers["set-cookie"] as string[];

    const profile = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    expect(profile.body.data).toEqual(
      expect.objectContaining({
        email: "e2e.admin@example.com",
        fullName: "Admin E2E"
      })
    );

    const refresh = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookies)
      .send({})
      .expect(200);

    expect(refresh.body.data.accessToken).toEqual(expect.any(String));
  });

  it("mengembalikan detail validasi field saat tambah pengguna tenant gagal", async () => {
    const response = await request(app.getHttpServer())
      .post("/api/v1/tenant/users")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({
        fullName: "",
        email: "email-salah",
        phone: "123",
        password: "abc",
        roleCodes: []
      })
      .expect(400);

    expect(response.body).toEqual(
      expect.objectContaining({
        success: false,
        message: "Data belum dapat disimpan. Periksa kembali kolom yang ditandai.",
        error: expect.objectContaining({
          code: "VALIDATION_ERROR",
          details: expect.arrayContaining([
            expect.objectContaining({
              field: "fullName",
              message: "Nama lengkap wajib diisi."
            }),
            expect.objectContaining({
              field: "email",
              message: "Format email tidak valid. Contoh: nama@institusi.ac.id"
            }),
            expect.objectContaining({
              field: "phone",
              message:
                "Nomor telepon tidak valid. Gunakan format 08xxxxxxxxxx atau +628xxxxxxxxxx."
            }),
            expect.objectContaining({
              field: "password",
              message: "Password minimal terdiri dari 8 karakter."
            }),
            expect.objectContaining({
              field: "roleCodes",
              message: "Pilih minimal satu role untuk pengguna."
            })
          ])
        })
      })
    );
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|Prisma|stack|constraint/i);
  });

  it("menampilkan pesan email duplikat dan role invalid yang ramah", async () => {
    const role = await database.prisma.role.findUniqueOrThrow({
      where: {
        tenantId_code: {
          tenantId: await tenantId(),
          code: "PESERTA"
        }
      }
    });
    expect(role.code).toBe("PESERTA");

    await request(app.getHttpServer())
      .post("/api/v1/tenant/users")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({
        fullName: "Peserta Baru",
        email: "tenant.duplicate@example.com",
        phone: "",
        password: "UserPass123",
        roleCodes: ["PESERTA"]
      })
      .expect(201);

    const duplicate = await request(app.getHttpServer())
      .post("/api/v1/tenant/users")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({
        fullName: "Peserta Baru",
        email: "tenant.duplicate@example.com",
        phone: "",
        password: "UserPass123",
        roleCodes: ["PESERTA"]
      })
      .expect(409);

    expect(duplicate.body.error.details).toEqual([
      expect.objectContaining({
        field: "email",
        message: "Email ini sudah terdaftar. Gunakan email lain."
      })
    ]);

    const invalidRole = await request(app.getHttpServer())
      .post("/api/v1/tenant/users")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({
        fullName: "Role Salah",
        email: "tenant.invalid-role@example.com",
        phone: "",
        password: "UserPass123",
        roleCodes: ["ROLE_TIDAK_ADA"]
      })
      .expect(400);

    expect(invalidRole.body.error.details).toEqual([
      expect.objectContaining({
        field: "roleCodes",
        message:
          "Role yang dipilih tidak tersedia. Muat ulang halaman dan pilih kembali role."
      })
    ]);
  });

  it("menolak role platform dan tetap menerima telepon kosong pada create/edit valid", async () => {
    const forbidden = await request(app.getHttpServer())
      .post("/api/v1/tenant/users")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({
        fullName: "Super Admin Palsu",
        email: "tenant.superadmin@example.com",
        phone: "",
        password: "UserPass123",
        roleCodes: ["SUPER_ADMIN"]
      })
      .expect(403);

    expect(forbidden.body.error.details).toEqual([
      expect.objectContaining({
        field: "roleCodes",
        message: "Anda tidak memiliki kewenangan untuk memberikan role platform."
      })
    ]);

    const created = await request(app.getHttpServer())
      .post("/api/v1/tenant/users")
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({
        fullName: "Edit Valid",
        email: "tenant.edit-valid@example.com",
        phone: "",
        password: "UserPass123",
        roleCodes: ["PESERTA"]
      })
      .expect(201);

    const userId = created.body.data.userId as string;
    await request(app.getHttpServer())
      .patch(`/api/v1/tenant/users/${userId}`)
      .set("Authorization", `Bearer ${tenantAdminToken}`)
      .set("x-tenant-slug", tenantSlug)
      .send({ fullName: "Edit Valid Updated", phone: "" })
      .expect(200);
  });

  async function login(email: string, password: string) {
    const response = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    return response.body.data.accessToken as string;
  }

  async function tenantId() {
    const tenant = await database.prisma.tenant.findUniqueOrThrow({
      where: { slug: tenantSlug },
      select: { id: true }
    });
    return tenant.id;
  }

  async function seedTenantUserFixture() {
    const tenantPermissions = await database.prisma.permission.createManyAndReturn({
      data: [
        "tenant.dashboard.view",
        "tenant.users.view",
        "tenant.users.create",
        "tenant.users.update",
        "tenant.users.delete",
        "tenant.roles.view",
        "tenant.roles.manage"
      ].map((code) => ({ code, scope: "tenant", description: code })),
      skipDuplicates: true
    });
    const tenant = await database.prisma.tenant.create({
      data: {
        name: "E2E School",
        slug: tenantSlug,
        institutionType: "SCHOOL",
        email: "tenant.admin@example.com",
        status: "ACTIVE",
        settings: { create: {} }
      }
    });
    const adminRole = await database.prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: "Administrator Institusi",
        code: "ADMIN_INSTITUSI",
        isSystem: true,
        permissions: {
          create: tenantPermissions.map(({ id }) => ({ permissionId: id }))
        }
      }
    });
    await database.prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: "Peserta",
        code: "PESERTA",
        isSystem: true,
        permissions: {
          create: tenantPermissions
            .filter(({ code }) => code === "tenant.dashboard.view")
            .map(({ id }) => ({ permissionId: id }))
        }
      }
    });
    const admin = await database.prisma.user.create({
      data: {
        email: "tenant.admin@example.com",
        fullName: "Tenant Admin",
        passwordHash: await argon2.hash("TenantAdmin123"),
        status: "ACTIVE"
      }
    });
    await database.prisma.tenantMembership.create({
      data: {
        tenantId: tenant.id,
        userId: admin.id,
        roles: { create: { roleId: adminRole.id } }
      }
    });
  }
});
