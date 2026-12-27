import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // same default as src/db.js
    url: process.env.DATABASE_URL ?? 'file:./dev.db',
  },
});
