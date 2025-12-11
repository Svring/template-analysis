# Docker 到 Sealos 转换映射指南

本文档提供 Docker Compose 配置到 Sealos 模板的详细映射规则。

## 核心概念映射

### Docker Compose Service → Sealos Resources

Docker Compose 中的一个 service 需要转换为多个 Sealos 资源：

```yaml
# Docker Compose
services:
  app:
    image: myapp:latest
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
    environment:
      - DB_HOST=postgres
```

转换为：

```yaml
# Sealos Template
---
# Deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${{ defaults.app_name }}

---
# Service
apiVersion: v1
kind: Service
metadata:
  name: ${{ defaults.app_name }}

---
# Ingress (如果需要公网访问)
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${{ defaults.app_name }}
```

## 镜像映射

### Docker Compose
```yaml
services:
  app:
    image: nginx:latest
    # 或
    build: ./app
```

### Sealos Template
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  annotations:
    originImageName: nginx:latest  # 必须添加
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          image: nginx:latest
          imagePullPolicy: IfNotPresent  # 必须设置
```

## 端口映射

### Docker Compose
```yaml
services:
  app:
    ports:
      - "3000:3000"
      - "8080:80"
```

### Sealos Template

#### 容器端口配置
```yaml
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          ports:
            - containerPort: 3000
            - containerPort: 80
```

#### Service 配置
```yaml
apiVersion: v1
kind: Service
metadata:
  name: ${{ defaults.app_name }}
spec:
  ports:
    - port: 3000
      targetPort: 3000
    - port: 8080
      targetPort: 80
  selector:
    app: ${{ defaults.app_name }}
```

#### Ingress 配置（公网访问）
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${{ defaults.app_name }}
  labels:
    cloud.sealos.io/app-deploy-manager-domain: ${{ defaults.app_host }}
spec:
  rules:
    - host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}
      http:
        paths:
          - pathType: Prefix
            path: /
            backend:
              service:
                name: ${{ defaults.app_name }}
                port:
                  number: 3000
  tls:
    - hosts:
        - ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}
      secretName: ${{ SEALOS_CERT_SECRET_NAME }}
```

## 环境变量映射

### Docker Compose
```yaml
services:
  app:
    environment:
      - NODE_ENV=production
      - API_KEY=secret123
      - DB_HOST=postgres
```

### Sealos Template

#### 普通环境变量
```yaml
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          env:
            - name: NODE_ENV
              value: production
```

#### Secret 中的敏感信息
```yaml
# Secret
apiVersion: v1
kind: Secret
metadata:
  name: ${{ defaults.app_name }}
type: Opaque
stringData:
  API_KEY: ${{ defaults.api_key }}

---
# Deployment
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          env:
            - name: API_KEY
              valueFrom:
                secretKeyRef:
                  name: ${{ defaults.app_name }}
                  key: API_KEY
```

#### 引用数据库连接
```yaml
env:
  - name: DB_HOST
    valueFrom:
      secretKeyRef:
        name: ${{ defaults.app_name }}-pg-conn-credential
        key: host
  - name: DB_PASSWORD
    valueFrom:
      secretKeyRef:
        name: ${{ defaults.app_name }}-pg-conn-credential
        key: password
```

## 卷映射

### Docker Compose Volumes → Sealos VolumeClaimTemplates

⚠️ **重要**：Sealos 不支持 emptyDir，所有存储必须是持久化的。

#### Docker Compose
```yaml
services:
  app:
    volumes:
      - ./data:/app/data
      - ./config:/app/config
```

#### Sealos Template (使用 StatefulSet)
```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: ${{ defaults.app_name }}
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          volumeMounts:
            - name: vn-appvn-data
              mountPath: /app/data
            - name: vn-appvn-config
              mountPath: /app/config
  volumeClaimTemplates:
    - metadata:
        annotations:
          path: /app/data
          value: '1'
        name: vn-appvn-data
      spec:
        accessModes:
          - ReadWriteOnce
        resources:
          requests:
            storage: 5Gi
    - metadata:
        annotations:
          path: /app/config
          value: '1'
        name: vn-appvn-config
      spec:
        accessModes:
          - ReadWriteOnce
        resources:
          requests:
            storage: 1Gi
```

### Docker Compose ConfigMap → Sealos ConfigMap

#### Docker Compose
```yaml
services:
  nginx:
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
```

#### Sealos Template
```yaml
# ConfigMap
apiVersion: v1
kind: ConfigMap
metadata:
  name: ${{ defaults.app_name }}
data:
  vn-etcvn-nginxvn-nginxvn-conf: |
    server {
      listen 80;
      ...
    }

---
# Deployment
apiVersion: apps/v1
kind: Deployment
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          volumeMounts:
            - name: vn-etcvn-nginxvn-nginxvn-conf
              mountPath: /etc/nginx/nginx.conf
              subPath: ./etc/nginx/nginx.conf
      volumes:
        - name: vn-etcvn-nginxvn-nginxvn-conf
          configMap:
            name: ${{ defaults.app_name }}
            items:
              - key: vn-etcvn-nginxvn-nginxvn-conf
                path: ./etc/nginx/nginx.conf
            defaultMode: 420
```

## 数据库服务映射

### Docker Compose
```yaml
services:
  postgres:
    image: postgres:14
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data
```

### Sealos Template

使用完整的 Kubeblocks Cluster 配置（参考 `database-templates.md`）：

```yaml
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: ${{ defaults.app_name }}-pg
  labels:
    sealos-db-provider-cr: ${{ defaults.app_name }}-pg
spec:
  clusterDefinitionRef: postgresql
  clusterVersionRef: postgresql-14.8.0
  # ... 完整配置见 database-templates.md
```

## 服务依赖映射

### Docker Compose
```yaml
services:
  app:
    depends_on:
      - postgres
      - redis
    environment:
      - DB_HOST=postgres
      - REDIS_HOST=redis
```

### Sealos Template

#### 服务间通信使用 FQDN
```yaml
env:
  - name: DB_HOST
    value: ${{ defaults.app_name }}-pg-postgresql.${{ SEALOS_NAMESPACE }}.svc.cluster.local
  - name: REDIS_HOST
    value: ${{ defaults.app_name }}-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local
```

#### 或使用 Secret
```yaml
env:
  - name: POSTGRES_PASSWORD
    valueFrom:
      secretKeyRef:
        name: ${{ defaults.app_name }}-pg-conn-credential
        key: password
  - name: DB_URL
    value: postgresql://postgres:$(POSTGRES_PASSWORD)@${{ defaults.app_name }}-pg-postgresql.${{ SEALOS_NAMESPACE }}.svc:5432/mydb
```

## 资源限制映射

### Docker Compose
```yaml
services:
  app:
    deploy:
      resources:
        limits:
          cpus: '1'
          memory: 1G
        reservations:
          cpus: '0.5'
          memory: 512M
```

### Sealos Template
```yaml
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          resources:
            limits:
              cpu: 1000m
              memory: 1024Mi
            requests:
              cpu: 500m
              memory: 512Mi
```

## 健康检查映射

### Docker Compose
```yaml
services:
  app:
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

### Sealos Template
```yaml
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 30
            periodSeconds: 30
            timeoutSeconds: 10
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 10
```

## 命令和参数映射

### Docker Compose
```yaml
services:
  app:
    command: ["npm", "start"]
    # 或
    entrypoint: /app/start.sh
    command: arg1 arg2
```

### Sealos Template
```yaml
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          command: ["npm", "start"]
          # 或
          command: ["/app/start.sh"]
          args: ["arg1", "arg2"]
```

## 网络模式映射

### Docker Compose
```yaml
services:
  app:
    network_mode: host
    # 或
    ports:
      - "3000:3000"
```

### Sealos Template

Sealos 不支持 host 网络模式，全部使用 Service + Ingress：

```yaml
# Service (集群内访问)
apiVersion: v1
kind: Service
metadata:
  name: ${{ defaults.app_name }}
spec:
  ports:
    - port: 3000
  selector:
    app: ${{ defaults.app_name }}

---
# Ingress (公网访问)
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${{ defaults.app_name }}
spec:
  rules:
    - host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}
      http:
        paths:
          - pathType: Prefix
            path: /
            backend:
              service:
                name: ${{ defaults.app_name }}
                port:
                  number: 3000
```

## 对象存储映射

### Docker Compose (使用 Minio)
```yaml
services:
  minio:
    image: minio/minio
    command: server /data
    volumes:
      - minio-data:/data
```

### Sealos Template
```yaml
apiVersion: objectstorage.sealos.io/v1
kind: ObjectStorageBucket
metadata:
  name: ${{ defaults.app_name }}
spec:
  policy: private

---
# 应用中使用对象存储
spec:
  template:
    spec:
      containers:
        - name: ${{ defaults.app_name }}
          env:
            - name: S3_ACCESS_KEY_ID
              valueFrom:
                secretKeyRef:
                  name: object-storage-key
                  key: accessKey
            - name: S3_SECRET_ACCESS_KEY
              valueFrom:
                secretKeyRef:
                  name: object-storage-key
                  key: secretKey
            - name: S3_BUCKET
              valueFrom:
                secretKeyRef:
                  name: object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}
                  key: bucket
```

## 常见模式总结

### 单容器应用
- Docker Service → Deployment + Service + Ingress

### 多容器应用
- 每个 Docker Service → 独立的 Deployment + Service
- 主应用使用 `${{ defaults.app_name }}`
- 其他组件使用 `${{ defaults.app_name }}-<component>`

### 数据库服务
- Docker postgres/mysql/mongo/redis → Kubeblocks Cluster + ServiceAccount + Role + RoleBinding

### 持久化存储
- Docker volumes → StatefulSet + volumeClaimTemplates

### 配置文件
- Docker config files → ConfigMap (使用 vn- 命名规则)

### 敏感信息
- Docker environment variables → Secret
