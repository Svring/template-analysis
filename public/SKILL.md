---
name: docker-to-sealos
description: Convert Docker Compose files or deployment documentation into complete Sealos templates automatically. Use this skill when the user provides Docker Compose YAML content or installation documentation and requests a Sealos template. This skill handles all complexity levels including databases, caching, object storage, ConfigMaps, and persistent volumes. The skill operates fully automatically without requiring user input during conversion.
---

# Docker to Sealos Template Converter

## Overview

This skill converts Docker deployment configurations (Docker Compose files or installation documentation) into complete, production-ready Sealos templates that conform to all Sealos specifications and best practices. The conversion is fully automatic and handles complex scenarios including multi-database applications, persistent storage, configuration files, and object storage.

## Conversion Workflow

### Step 1: Analyze Input

Parse the provided Docker Compose file or documentation to identify:

1. **Application Services**: All non-database services (web servers, APIs, workers, etc.)
2. **Database Services**: PostgreSQL, MySQL, MongoDB, Redis, or other databases
3. **Storage Requirements**: Volumes, bind mounts, and configuration files
4. **Network Configuration**: Ports, service dependencies, and inter-service communication
5. **Environment Variables**: All env vars, especially database connections and secrets
6. **Resource Constraints**: CPU, memory limits if specified
7. **Health Checks**: Liveness and readiness probe configurations

### Step 2: Determine Template Metadata

Automatically infer the following from the input:

**Application Name**:
- Extract from Docker Compose service names or project name
- Convert to lowercase with hyphens (e.g., "nextcloud" not "NextCloud")
- Will be used as the Template CR metadata.name

**Title and Description**:
- Extract from Docker Compose labels, comments, or documentation
- If not available, generate based on identified services
- Keep title concise (2-4 words)
- Make description informative but brief (1-2 sentences)

**Categories**:
- Auto-select from valid Sealos categories based on service type:
  - `ai` - If related to ML, LLM, or AI processing
  - `database` - If primary purpose is database hosting
  - `tool` - General productivity or utility applications
  - `low-code` - No-code/low-code platforms
  - `blog` - Content management systems
  - `storage` - File storage or backup systems
  - `frontend` - Frontend-only applications
  - `backend` - API servers or backend services
  - `dev-ops` - CI/CD, monitoring, or infrastructure tools
  - `monitor` - Monitoring and observability tools
  - `game` - Gaming applications or servers

**Icon and URLs**:
- Extract from documentation if provided
- Leave empty if not available (do not generate fake URLs)

### Step 3: Build Resource Definitions

Follow strict ordering requirements from `references/sealos-specs.md`:

1. **Template CR** (metadata definition)
2. **ObjectStorageBucket** (if object storage is needed)
3. **Database Resources** (for each database, in order):
   - ServiceAccount
   - Role
   - RoleBinding
   - Cluster (actual database)
   - Job (if database initialization is needed)
4. **Application Resources** (for each service, in order):
   - Secret (if sensitive data exists)
   - ConfigMap (if configuration files exist)
   - Deployment or StatefulSet (main application)
   - Service
   - Ingress (if external access is needed)

### Step 4: Apply Conversion Rules

Use detailed mappings from `references/conversion-mappings.md`:

#### Image Configuration
```yaml
metadata:
  annotations:
    originImageName: <original-image>  # Required
    deploy.cloud.sealos.io/minReplicas: '1'
    deploy.cloud.sealos.io/maxReplicas: '1'
spec:
  template:
    spec:
      containers:
        - image: <original-image>
          imagePullPolicy: IfNotPresent  # Always IfNotPresent
```

#### Port Mapping
- Container ports → `spec.template.spec.containers[].ports[].containerPort`
- Service ports → Service resource with proper selector
- External access → Ingress resource with TLS configuration

#### Environment Variables
- Plain values → Direct `env[].value`
- Secrets → Create Secret resource and reference via `valueFrom.secretKeyRef`
- Database connections → Reference Kubeblocks secrets
- Auto-generate random values for API keys/passwords in `defaults` section

#### Storage Conversion

**Important**: Sealos does not support emptyDir. All storage must be persistent.

**For bind mounts and volumes**:
- Use StatefulSet with `volumeClaimTemplates`
- Convert path to vn- name using the pattern:
  - `/var/lib/data` → `vn-varvn-libvn-data`
  - `/etc/nginx/nginx.conf` → `vn-etcvn-nginxvn-nginxvn-conf`
- Use `scripts/path_converter.py` to generate correct vn- names

**For configuration files**:
- Use ConfigMap with vn- naming for keys
- Mount with proper volume and volumeMount configuration
- Follow the exact pattern from `references/sealos-specs.md` sections on ConfigMap

#### Database Conversion

For each database service in Docker Compose:
1. Identify database type (postgres, mysql, mongo, redis)
2. Use complete template from `references/database-templates.md`
3. Create ServiceAccount, Role, RoleBinding, and Cluster resources
4. For PostgreSQL: Add initialization Job if custom database name is needed
5. Update application environment variables to reference database secrets

Connection patterns:
```yaml
# PostgreSQL
- name: POSTGRES_HOST
  valueFrom:
    secretKeyRef:
      name: ${{ defaults.app_name }}-pg-conn-credential
      key: host
- name: POSTGRES_PASSWORD
  valueFrom:
    secretKeyRef:
      name: ${{ defaults.app_name }}-pg-conn-credential
      key: password

# Full connection URL pattern
- name: DATABASE_URL
  value: postgresql://postgres:$(POSTGRES_PASSWORD)@${{ defaults.app_name }}-pg-postgresql.${{ SEALOS_NAMESPACE }}.svc:5432/dbname
```

#### Service Communication

Replace Docker Compose service names with Kubernetes FQDN:
```yaml
# Docker: DB_HOST=postgres
# Sealos:
- name: DB_HOST
  value: ${{ defaults.app_name }}-pg-postgresql.${{ SEALOS_NAMESPACE }}.svc.cluster.local
```

### Step 5: Apply Critical Requirements

**Metadata and Labels**:
- `cloud.sealos.io/app-deploy-manager` must equal `metadata.name`
- Main application must use `${{ defaults.app_name }}`
- Sub-components use `${{ defaults.app_name }}-<component>`
- Container names must match their Deployment/StatefulSet name
- Database resources use `sealos-db-provider-cr` label instead

**Security Configuration**:
```yaml
spec:
  revisionHistoryLimit: 1  # Always 1
  template:
    spec:
      automountServiceAccountToken: false  # Always false
```

**Defaults vs Inputs**:
- `defaults`: Auto-generated values (random strings, ports, hostnames)
  - `app_name`: Must include `${{ random(8) }}` for uniqueness
  - `app_host`: Must include app name prefix + `${{ random(8) }}`
  - Random API keys, passwords: Use `${{ random(32) }}`
- `inputs`: User-provided values (emails, external API keys, feature toggles)
  - Only add if absolutely necessary for application functionality
  - Include proper description and default values

**Environment Variable Ordering**:
- Variables must be defined before they are referenced
- Example: REDIS_PASSWORD must come before REDIS_URL that uses $(REDIS_PASSWORD)

### Step 6: Generate Complete Template

Output a single YAML file with:
1. Clear section comments (e.g., `# Template CR`, `# PostgreSQL Database`)
2. Proper `---` separators between resources
3. All resources in correct order per specification
4. Internationalization (i18n) section with Chinese translations
5. Complete metadata including title, description, categories, icon, urls

### Step 7: Validate Against Specifications

Before presenting the template, verify:
- [ ] Template CR metadata.name is hardcoded lowercase (no variables)
- [ ] Folder name would match metadata.name
- [ ] All resources follow the correct ordering
- [ ] No emptyDir volumes (use volumeClaimTemplates instead)
- [ ] ConfigMap keys use vn- naming convention
- [ ] All app-deploy-manager labels match their resource names
- [ ] Database resources use correct labels (sealos-db-provider-cr)
- [ ] Image pull policy is IfNotPresent
- [ ] automountServiceAccountToken is false
- [ ] revisionHistoryLimit is 1
- [ ] Service FQDN format is correct for inter-service communication
- [ ] Environment variables are in correct order (dependencies before referrers)

## Output Format

Present the complete template with:

1. **Brief summary** of what was converted
2. **File location instructions**: The template should be saved as:
   ```
   template/<app-name>/index.yaml
   ```
3. **Complete YAML template** in a code block
4. **Key decisions** made during conversion (if any ambiguity was resolved)

Example summary:
```
Converted Docker Compose with PostgreSQL + Redis + Next.js app to Sealos template.

File location: template/nextcloud/index.yaml

Resources created:
- Template CR with metadata
- PostgreSQL database cluster with initialization
- Redis cache cluster
- Application Deployment with ConfigMap for nginx config
- Service and Ingress for external access
- ObjectStorageBucket for file storage
```

## Common Patterns

### Single Container Web App
Docker service → Deployment + Service + Ingress

### Multi-Container Application
Each Docker service → Separate Deployment + Service
Main app uses `${{ defaults.app_name }}`, others use `${{ defaults.app_name }}-<name>`

### Database-Backed Application
1. Create Kubeblocks Cluster for database
2. Create ServiceAccount, Role, RoleBinding
3. Add initialization Job if needed (e.g., PostgreSQL custom database)
4. Reference database secrets in application environment variables

### Application with Persistent Storage
Use StatefulSet with volumeClaimTemplates (never emptyDir)

### Application with Configuration Files
Use ConfigMap with vn- naming for keys, mount with volumes

### Application Needing Object Storage
Add ObjectStorageBucket resource, configure S3-compatible environment variables

## Important Reminders

1. **Never ask the user questions** - infer all information from the input
2. **Read specifications carefully** - `references/sealos-specs.md` contains critical non-obvious rules
3. **Use reference templates** - `references/database-templates.md` provides exact configurations
4. **Follow ordering strictly** - incorrect order causes deployment failures
5. **Convert all paths** - use vn- naming for all ConfigMap keys and volume names
6. **No emptyDir** - always use persistent storage
7. **FQDN for services** - use full domain names for inter-service communication
8. **Correct labels** - app-deploy-manager vs sealos-db-provider-cr
9. **Generate realistic metadata** - title, description, categories must be accurate
10. **Security defaults** - automountServiceAccountToken=false, revisionHistoryLimit=1

## Conversion Best Practices

### Analyze Before Converting
- Read the entire Docker Compose file before starting conversion
- Identify all services, volumes, networks, and dependencies
- Note any custom configurations or complex setups

### Be Conservative with Inputs
- Only add to `inputs` if the value truly requires user decision
- Most configuration should be in `defaults` with auto-generated values
- Common inputs: admin email, external API keys, feature flags
- Not inputs: internal passwords, random secrets, port numbers

### Handle Complexity Gracefully
- Multi-database applications: Create all database clusters
- Worker/job services: Use separate Deployments
- Cron jobs: Use Kubernetes CronJob resource
- Init containers: Preserve in Kubernetes format

### Preserve Application Behavior
- Match Docker Compose behavior as closely as possible
- Maintain environment variable names and values
- Keep volume mount paths identical
- Preserve command and args if specified

### Generate Production-Ready Templates
- Include resource limits (cpu, memory)
- Add health checks where applicable
- Configure proper storage sizes (reasonable defaults)
- Use secure defaults (automountServiceAccountToken: false)

## Handling Edge Cases

### No Database Specified
If Docker Compose doesn't specify a database but application clearly needs one (e.g., Django, Rails):
- Do not add a database unless explicitly present in the compose file
- User can add database later if needed

### Multiple Networks
Docker Compose networks are not directly mapped:
- Kubernetes networking is different (all pods can communicate)
- Use FQDN for service communication
- Network isolation not typically needed in Sealos

### Build Context
If Docker Compose uses `build:` instead of `image:`:
- Note in comments that image must be built and pushed first
- Use a placeholder image name based on the service name
- Add comment: `# Build and push image first: docker build -t <image> .`

### Privileged Containers
Sealos does not support privileged containers:
- Remove privileged: true
- Note in comments if this may cause issues
- Suggest alternative approaches if possible

### Host Path Mounts
Docker Compose host paths cannot be mapped to Sealos:
- Convert to ConfigMap if it's a config file
- Convert to volumeClaimTemplates if it's data
- Note in comments if functionality may be lost

## Resources

### references/
This skill includes comprehensive reference documentation:

- **sealos-specs.md**: Complete Sealos template development specifications (CRITICAL - read carefully before converting)
- **example-guide.md**: Comprehensive examples and pattern explanations in Chinese
- **conversion-mappings.md**: Detailed Docker→Sealos mapping rules for all scenarios
- **database-templates.md**: Complete templates for PostgreSQL, MySQL, MongoDB, Redis with all required RBAC resources

### scripts/
Utility scripts for conversion tasks:

- **path_converter.py**: Convert file paths to vn- naming convention
  - Usage: `python scripts/path_converter.py /etc/nginx/nginx.conf`
  - Output: `vn-etcvn-nginxvn-nginxvn-conf`
  - Also supports reverse conversion with `--reverse` flag

## Final Notes

This skill prioritizes correctness and completeness over brevity. Generate fully functional, production-ready Sealos templates that strictly follow all specifications. When in doubt, consult the reference files (especially `references/sealos-specs.md`) for authoritative guidance.

The conversion process should be completely automatic - never ask the user for clarification or additional input. Make reasonable inferences based on standard practices and the provided Docker configuration.
