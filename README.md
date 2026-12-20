# FoodBridge: DevOps Semester Project (CSC-341, Fall 2026)

Food-donation web app (Node.js/Express + MySQL), forked from `laxtline/FoodBridge` (MIT) and extended with a full DevOps pipeline.

**Team:** MAK (orchestration, monitoring), Ahmed Abdullah (containerization), Sidra (CI/CD). Git, GitHub Actions and documentation are shared.
**Category:** C (Kubernetes Deployment). **Tier:** Excellence.

## Architecture
```mermaid
flowchart LR
  Dev[Developer] -->|PR + review| GH[GitHub main]
  GH -->|push| CI[GitHub Actions: test, fresh-host deploy]
  CI -->|self-hosted runner| VM[Demo VM: Docker Compose]
  VM --> App[FoodBridge app] --> DB[(MySQL)]
  App -->|/metrics| Prom[Prometheus] --> Graf[Grafana + alerts]
  GH -.manifests.-> K8s[Minikube: k8s/]
  K8s --> Pods[2x app pods] --> DB2[(MySQL + PVC)]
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
AI assistants (Claude) were used for explanations, drafting and review. All files were checked, tested and can be explained by the team members.

## License
MIT (original project by laxtline).
