# Kubernetes deployment (Minikube)

Prerequisites: Docker Desktop running, minikube, kubectl.

```bash
minikube start --driver=docker
minikube image build -t foodbridge:local .

kubectl create namespace foodbridge
kubectl -n foodbridge create secret generic foodbridge-secrets \
  --from-literal=DB_PASSWORD="$(openssl rand -hex 12)" \
  --from-literal=DB_ROOT_PASSWORD="$(openssl rand -hex 12)" \
  --from-literal=JWT_SECRET="$(openssl rand -hex 32)"
kubectl -n foodbridge create configmap db-init \
  --from-file=01.sql=database.sql --from-file=02.sql=database-phase2.sql
kubectl -n foodbridge create configmap app-config \
  --from-literal=DB_HOST=db --from-literal=DB_USER=foodbridge \
  --from-literal=DB_NAME=fooddonate \
  --from-literal=APP_REVISION="$(git rev-parse --short HEAD)"

kubectl apply -f k8s/db.yaml
kubectl apply -f k8s/app.yaml
kubectl -n foodbridge get pods
kubectl -n foodbridge port-forward svc/app 8090:3000
```
Open http://127.0.0.1:8090/api/ready

## Demos
- Self-healing: `kubectl -n foodbridge delete pod -l app=app`
- Scaling: `kubectl -n foodbridge scale deployment/app --replicas=4`
- Rolling update: `kubectl -n foodbridge set env deployment/app APP_REVISION=v2`
- Rollback: `kubectl -n foodbridge rollout undo deployment/app`

Passwords live in a cluster Secret and are not stored in the repo.
