import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { configureApp } from "./app.setup";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  configureApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle("EDSIS API")
    .setDescription("API fondasi platform pendidikan multi-institusi EDSIS")
    .setVersion("0.1.0")
    .addBearerAuth()
    .addCookieAuth("edsis_refresh")
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, swaggerConfig));

  await app.listen(config.get<number>("PORT", 4000));
}

void bootstrap();
