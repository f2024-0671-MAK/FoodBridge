# FoodBridge: DevOps Semester Project (CSC-341, Fall 2026)

Food-donation web app (Node.js/Express + MySQL), forked from `laxtline/FoodBridge` (MIT) and extended with a full DevOps pipeline.

**Team:** MAK (orchestration, monitoring), Ahmed Abdullah (containerization), Sidra (CI/CD). Git, GitHub Actions and documentation are shared.
**Category:** C (Kubernetes Deployment). **Tier:** Excellence.

## Architecture
```mermaid
flowchart TB
  %% Styling
  classDef actor fill:#1f2937,stroke:#60a5fa,stroke-width:2px,color:#f9fafb
  classDef cicd fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#eef2ff
  classDef docker fill:#0f2942,stroke:#38bdf8,stroke-width:2px,color:#f0f9ff
  classDef k8s fill:#172554,stroke:#3b82f6,stroke-width:2px,color:#eff6ff
  classDef db fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ecfdf5
  classDef mon fill:#451a03,stroke:#fbbf24,stroke-width:2px,color:#fffbeb

  Dev([Developer]):::actor -->|PR + review| GH[GitHub: main branch]:::cicd

  subgraph CICD ["CI/CD Pipeline (.github/workflows/ci.yml)"]
    direction TB
    CI[GitHub Actions<br/>ci-checks.sh & tests]:::cicd
    Runner[Self-Hosted Runner<br/>deploy.sh + auto-rollback]:::cicd
    CI -->|on merge to main| Runner
  end

  GH -->|push| CI

  subgraph ComposeEnv ["Demo VM: Docker Compose Stack"]
    direction TB
    App["FoodBridge App<br/>(node:20-alpine | :3080 -> :3000)<br/>Health: GET /api/health"]:::docker
    DB[("MySQL 8.4<br/>Health: mysqladmin ping")]:::db
    Vol[("Volume: dbdata<br/>+ initdb.sql seeds")]:::db

    App <-->|SQL| DB
    App -.->|depends_on: healthy| DB
    DB --- Vol
  end

  subgraph K8sEnv ["Kubernetes Cluster (Minikube - k8s/)"]
    direction TB
    K8sSvc[K8s Service]:::k8s
    Pods["App Deployment<br/>(2x app pods)"]:::k8s
    K8sDB[("MySQL + PVC<br/>(k8s/db.yaml)")]:::db

    K8sSvc --> Pods
    Pods <--> K8sDB
  end

  subgraph Observability ["Monitoring & Alerting (monitoring/)"]
    direction LR
    Prom[Prometheus :9090<br/>Alerts: FoodBridgeDown,<br/>FoodBridgeServerErrors]:::mon
    Graf[Grafana :3001<br/>Dashboards]:::mon
    Prom -->|PromQL| Graf
  end

  Runner -->|fresh-host deploy| App
  GH -.->|manifests: k8s/| K8sSvc
  Prom -->|scrapes /metrics| App
  Prom -.->|scrapes /metrics| Pods
```

## Quick start
- Compose (team stack): `bash deploy.sh`, then open http://127.0.0.1:3080
- Monitoring: `cd monitoring && docker compose up -d` (Prometheus :9090, Grafana :3001)
- Kubernetes: see KUBERNETES.md

## Components
| Area | Files | Owner |
|---|---|---|
| Containerization | Dockerfile, .dockerignore, docker-compose.yml | Ahmed |
| CI/CD | .github/workflows/ci.yml, deploy.sh, ci-checks.sh, DEPLOYMENT.md | Sidra |
| Orchestration | k8s/db.yaml, k8s/app.yaml, KUBERNETES.md | MAK |
| Monitoring | monitoring/ (Prometheus, alert rules, Grafana dashboard) | MAK |
| Rollback | ROLLBACK.md, deploy.sh rollback | Sidra / MAK |

## Rollback and monitoring
- Compose: deploy.sh restores the previous version automatically if the health check fails.
- Kubernetes: `kubectl rollout undo deployment/app`.
- Alerts: FoodBridgeDown, FoodBridgeServerErrors (Prometheus).

## AI tools disclosure
AI assistants (Claude, Gemini) were used for explanations, drafting, diagram refinement, and review. All files were checked, tested and can be explained by the team members.

## License
MIT (original project by laxtline).

