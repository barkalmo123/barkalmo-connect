# Barkalmo Connect

**One Account. One World. Connected.**

Barkalmo Connect is an independent, native-first social networking platform for web, Android, iOS, Linux, and macOS. Its direction combines an original social network with optional management of third-party services through official, authorized integrations.

## Current repository status

The repository currently contains an initial responsive Next.js landing experience, product vision, architecture notes, phased roadmap, security baseline, Central Account integration contract, data-model specification, identity adapter interface, health endpoint, and a CI workflow. The community feed, Discover experience, profile editor, messaging interface, communities directory, notifications center, creator workspace, and privacy settings include interactive local previews. Social domain TypeScript contracts and an official-provider adapter contract are also present. Authentication, persistent social features, database migrations, and provider integrations remain planned work and are not represented as completed functionality. The selected Supabase target is the Shop with mose account's Barkalmo shop project; Connect data will be isolated in a dedicated schema and will not modify Shop commerce tables.

## Run locally

Requirements: Node.js 22 or later and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Validate the project:

```bash
npm run lint
npm run build
```

## Principles
- Build native social features first.
- Integrate Barkalmo Central Account only through a verified integration contract.
- Connect third-party networks only through official APIs and provider-approved authorization.
- Do not scrape, bypass access controls, or misrepresent provider capabilities.
- Do not introduce paid APIs, subscriptions, credits, or other spending without explicit approval.
- Protect user data and provide clear privacy and account controls.

## Documentation
- [Product vision](docs/PRODUCT_VISION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Delivery roadmap](docs/ROADMAP.md)\n- [Data model](docs/DATA_MODEL.md)\n- [Central Account integration](docs/IDENTITY_INTEGRATION.md)\n- [Official provider integration matrix](docs/PROVIDER_MATRIX.md)\n- [Privacy and moderation](docs/PRIVACY_AND_MODERATION.md)\n- [Delivery status](docs/DELIVERY_STATUS.md)

## Deployment restriction

CI validates code only. No production deployment, Render service creation, or release is authorized until the owner explicitly approves it.
