import { Body, Controller, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { RegisterTenantDto } from "./dto/register-tenant.dto";
import { PublicService } from "./public.service";

@ApiTags("Public")
@Controller("public/tenants")
export class PublicController {
  constructor(private readonly service: PublicService) {}

  @Post("register")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async register(@Body() dto: RegisterTenantDto) {
    return {
      message: "Pendaftaran institusi berhasil dan menunggu persetujuan",
      data: await this.service.registerTenant(dto)
    };
  }
}
