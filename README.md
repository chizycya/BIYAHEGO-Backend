# BiyaheGo API

Backend of the BiyaheGo transportation booking system (NestJS, Prisma, MySQL, JWT, Swagger).

## First-time setup

1. Install Node.js (LTS) and MySQL, and make sure MySQL is running.
2. Install the packages: `npm install`
3. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `JWT_SECRET`.
4. Create the empty database (use the name in `DATABASE_URL`), for example in MySQL:
   `CREATE DATABASE biyahego CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
5. Create the tables: `npx prisma migrate dev --name init_16_table_erd`
6. Add the required data (roles, statuses, discounts, an admin account): `npx prisma db seed`
7. Optional demo data from the frontend sample (4 routes with trips for tomorrow): `npm run seed:demo`
8. Start the API: `npm run start:dev`

The API runs at `http://localhost:3000/api` and the interactive documentation (Swagger) at
`http://localhost:3000/api/docs`.

## Useful commands

| Command | What it does |
|---|---|
| `npm run start:dev` | Starts the API and restarts it when you save a file |
| `npx prisma studio` | Opens a page to look at the database tables |
| `npx prisma generate` | Rebuilds the Prisma client after `schema.prisma` changes |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests (use a fake database, so MySQL is not needed) |

## How the code is organized

- `prisma/schema.prisma`: the 16-table database design
- `src/<name>/`: one folder per feature (controller = routes, service = rules, dto = allowed input)
- `src/common/`: login guard, role guard, error filter and other shared pieces
- Every route needs a login unless it is marked `@Public()`. Admin-only routes use `@Roles('admin')`.
