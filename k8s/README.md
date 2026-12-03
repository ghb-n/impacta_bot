# Kubernetes Manifests for FluxerHost Deployment

These manifests deploy Impacta_Bot to **FluxerHost** (Kubernetes-based hosting).

## Quick Start

### 1. Prepare Secrets (FluxerHost will help with this)
```bash
# FluxerHost provides a secure way to inject secrets
# They will create the secret from your provided values
# DO NOT commit real tokens to git!
```

### 2. Configure ConfigMap
Edit `configmap.yaml` with your server/channel/role IDs:
```yaml
data:
  SERVER_ID: "123456789012345678"
  WELCOME_CHANNEL_ID: "123456789012345678"
  LOG_CHANNEL_ID: "123456789012345678"
  VERIFIED_ROLE_ID: "123456789012345678"
  AUTO_ROLE_ID: "123456789012345678"
```

### 3. Deploy (FluxerHost handles this)
FluxerHost will:
1. Build your Docker image from the Dockerfile
2. Push to their registry
3. Apply manifests to your namespace
4. Configure ingress/monitoring

## Manifests Overview

| File | Purpose |
|------|---------|
| `deployment.yaml` | Bot deployment + PVC for persistent data |
| `service.yaml` | ClusterIP for Prometheus scraping |
| `configmap.yaml` | Non-secret configuration |
| `secret.yaml` | Template for secrets (tokens, IDs) |

## Persistent Storage

The deployment includes a **PVC (PersistentVolumeClaim)** mounted at `/app/data`:
- `reactionroles.json` - Reaction role persistence
- `cases.json` - Moderation case logs
- `reminders.json` - User reminders
- `customCommands.json` - Custom commands
- `bot.log` - Application logs

FluxerHost provides NVMe-backed storage (20+ TB available).

## Monitoring

The deployment includes Prometheus annotations:
```yaml
annotations:
  prometheus.io/scrape: "true"
  prometheus.io/port: "3000"
  prometheus.io/path: "/metrics"
```

FluxerHost can provide Grafana dashboards for:
- Command latency & throughput
- Reaction roles active
- Guild members
- Memory/CPU usage
- WebSocket ping
- Error rates

## Health Checks

Kubernetes liveness/readiness probes hit `/health`:
```json
{
  "status": "ok",
  "uptime": 3600,
  "guilds": 1,
  "targetGuild": { "id": "...", "name": "My Server", "members": 150 },
  "wsPing": 42
}
```

## Resource Limits

Default limits (adjust based on FluxerHost quota):
```yaml
resources:
  requests:
    memory: "256Mi"
    cpu: "100m"
  limits:
    memory: "512Mi"
    cpu: "500m"
```

## Security

- Runs as non-root user (UID 1000)
- Read-only root filesystem (via Dockerfile)
- No privileged capabilities
- Secrets isolated per namespace

## FluxerHost Specifics

FluxerHost provides:
- **Kubernetes namespace** per project
- **Container registry** for your images
- **Prometheus + Grafana** for metrics
- **Automated TLS** via cert-manager
- **NVMe storage** for PVCs
- **High-bandwidth networking**

They handle:
- Image building from your Dockerfile
- Deployment to your namespace
- Secret injection (secure transfer)
- Monitoring setup
- Restart/recovery assistance

## Manual Deployment (if needed)

```bash
# Apply ConfigMap
kubectl apply -f configmap.yaml

# Create secret (FluxerHost does this securely)
kubectl create secret generic impacta-bot-secrets \
  --from-literal=FLUXER_BOT_TOKEN=xxx \
  --from-literal=OWNER_ID=xxx \
  -n your-namespace

# Apply deployment + service + PVC
kubectl apply -f deployment.yaml
kubectl apply -f service.yaml

# Check status
kubectl get pods -l app=impacta-bot -n your-namespace
kubectl logs -l app=impacta-bot -n your-namespace -f
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Pod stuck in Pending | Check PVC binding, resource quotas |
| CrashLoopBackOff | Check logs: `kubectl logs -l app=impacta-bot` |
| Health check failing | Verify `/health` endpoint, check port 3000 |
| No metrics in Prometheus | Check annotations, service port name |

## Support

- FluxerHost: contact@fluxer.host or #fluxerhost on Fluxer Community
- Bot Issues: GitHub Issues on this repo